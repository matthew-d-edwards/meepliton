// How things look, on the panel of the thing: the game's colours, typeface and pictures; a kind's shape, back and what its
// face shows; the picture under a place. One picker gives anything a picture, from the game's own pictures.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { PieceSize, ShowAs, ShowAt, ThemeDef } from '../../../engine/types'
import { Nudge } from '../../../games/custom/components/Nudge'
import { assetUrl, refreshAsset } from '../../../games/custom/images'
import { hardToRead } from '../../../games/custom/theme'
import { designerApi } from '../api'
import { HeldSelect } from '../HeldSelect'
import { whenNotBusy, type DefinitionEditor } from '../useDefinitionEditor'
import { boardAt, isBoard, laidOut, placeName, shapeAspect, spaceName } from './model/boards'
import { NumberInput, optionsOf } from './Pick'
import {
  addAsset, assetsOf, coloursFor, FIXED, FONTS, lookOf, matOf, OWNER, PATTERNS, picturesFor, PLACES, PRESETS, removeAsset, renameAsset, resizeAsset, ROW, rowPictures,
  setBoardLook, setDescription, setLook, setPlaceLook, setPictures, setSpacePicture, setSpaceShown, setTheme, spacePictures, spaceShowable, spacesLookOf, shapeOf, SHAPES, showable, showsOf, SIZES, slug, valuesFor, WAYS, type ShapeName, type Shown,
} from './model/looks'
import { kindName, placeSpace, type Def } from './model/objects'

/** A change may be given as what to do to the game as it is when the change is made: after a wait, that is not the game it started from. */
export type Change = Def | ((latest: Def) => Def)
type Add = (latest: Def) => Def
const asIs: Add = d => d
interface Props { def: Def; gameId: string; commit: (label: string, next: Change, coalesce?: boolean) => void; onNote: (words: string) => void }

// ── pictures ─────────────────────────────────────────────────────────────

const TYPES = ['image/png', 'image/jpeg', 'image/webp']
interface Sent { id: string; name: string; width: number; height: number; /** The game's, when the change moved it on. */ revision?: number }

/** How a change the server makes to the game keeps the editor's revision: the editor's `moveOn`. */
export const MoveOn = createContext<DefinitionEditor['moveOn']>(change => change())

async function send(method: 'POST' | 'PUT', path: string, file: File, name?: string): Promise<Sent> {
  const form = new FormData()
  form.append('file', file)
  if (name) form.append('name', name)
  const res = await fetch(`/api/designer/definitions/${path}`, { method, credentials: 'include', body: form })
  const body = await res.json().catch(() => null) as (Sent & { message?: string }) | null
  if (!res.ok || !body) throw new Error(body?.message ?? `That picture could not be added (${res.status})`)
  return body
}

/** Sends files to the game's pictures, each under a name made from its file's. `add` puts them in the game's list. */
export async function upload(def: Def, gameId: string, files: File[], onNote: Props['onNote']): Promise<{ add: Add; names: string[] }> {
  let next = def
  const made: Sent[] = []
  const names: string[] = []
  for (const file of files) {
    if (!TYPES.includes(file.type)) { onNote(`${file.name} is not a PNG, JPEG or WebP picture`); continue }
    try {
      const want = addAsset(next, { name: file.name, id: '' }).name
      const sent = await send('POST', `${gameId}/assets`, file, want)
      next = addAsset(next, { ...sent, name: want }).def
      made.push({ ...sent, name: want })
      names.push(want)
    } catch (e) { onNote((e as Error).message) }
  }
  return { add: latest => made.reduce((d, m) => (assetsOf(d).some(a => a.id === m.id) ? d : addAsset(d, m).def), latest), names }
}


export function Thumb({ def, name }: { def: Def; name: string | undefined }) {
  const asset = assetsOf(def).find(a => a.name === name)
  return asset ? <img className="st-thumb" src={assetUrl(asset.id)} alt="" /> : <span className="st-thumb" data-none="" />
}

/** One picture of the game's, or none: a button that shows it, and the game's pictures to choose from. */
export function PicturePick({ def, gameId, label, value, onPick, onNote }: Props & { label: string; value: string | undefined; onPick: (name: string | null, add: Add) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!open) return
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', out)
    return () => document.removeEventListener('pointerdown', out)
  }, [open])
  const pick = (name: string | null, add: Add = asIs) => { setOpen(false); onPick(name, add); box.current?.querySelector('button')?.focus() }
  return (
    <span className="st-picture" ref={box} onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); box.current?.querySelector('button')?.focus() } }}>
      <button type="button" className="st-quiet st-row" aria-haspopup="true" aria-expanded={open} aria-label={`${label}: ${value ?? 'no picture'}`} onClick={() => setOpen(o => !o)}>
        <Thumb def={def} name={value} />{value ?? 'No picture'}
      </button>
      {open && (
        <span className="st-pictures" role="group" aria-label={label}>
          <button type="button" className="st-quiet" aria-pressed={value === undefined} onClick={() => pick(null)}>No picture</button>
          {assetsOf(def).map(a => (
            <button key={a.name} type="button" className="st-quiet st-tile" aria-pressed={a.name === value} aria-label={a.name} title={a.name} onClick={() => pick(a.name)}>
              <Thumb def={def} name={a.name} /><span aria-hidden="true">{a.name}</span>
            </button>
          ))}
          <button type="button" className="st-quiet" onClick={() => file.current?.click()}>Upload</button>
          <input ref={file} type="file" hidden accept={TYPES.join(',')} aria-label={`Upload a picture for ${label}`} onChange={async e => {
            const got = await upload(def, gameId, [...(e.target.files ?? [])].slice(0, 1), onNote)
            e.target.value = ''
            if (got.names[0]) pick(got.names[0], got.add)
          }} />
        </span>
      )}
    </span>
  )
}

/** The game's pictures: add (choose, drop or paste, several at once), rename, replace, delete. */
export function Library({ def, gameId, commit, onNote }: Props) {
  const [over, setOver] = useState(false)
  const add = async (files: File[]) => {
    const got = await upload(def, gameId, files, onNote)
    if (got.names.length) { commit('Add pictures', got.add); onNote(`Added ${got.names.join(', ')}`) }
  }
  return (
    <div role="group" aria-label="Pictures" className="st-facts st-library" data-over={over || undefined}
      onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); void add([...e.dataTransfer.files]) }}
      onPaste={e => { const files = [...e.clipboardData.files]; if (files.length) { e.preventDefault(); void add(files) } }}>
      <h3>Pictures</h3>
      <ul className="st-shelf">
        {assetsOf(def).map(a => <Picture key={a.name} def={def} gameId={gameId} name={a.name} commit={commit} onNote={onNote} />)}
      </ul>
      <label className="st-quiet st-row st-drop">Add pictures
        <input type="file" multiple accept={TYPES.join(',')} className="sr-only" onChange={e => { void add([...(e.target.files ?? [])]); e.target.value = '' }} />
      </label>
    </div>
  )
}

function Picture({ def, gameId, name, commit, onNote }: Props & { name: string }) {
  const asset = assetsOf(def).find(a => a.name === name)!
  const [typed, setTyped] = useState(name)
  useEffect(() => setTyped(name), [name])
  const moveOn = useContext(MoveOn)
  // The server is the one judge of "in use". Null when it could not be asked, which is then said.
  const ask = () => whenNotBusy(() => designerApi.pictureUses(def, name), [500, 1000, 2000, 4000])
    .catch((e: unknown) => { onNote(e instanceof Error ? e.message : 'Could not check where the picture is used.'); return null })
  const rename = async () => {
    const next = slug(typed)
    if (next === name) return setTyped(name)
    if (assetsOf(def).some(a => a.name === next)) { onNote(`Another picture is called ${next}`); return setTyped(name) }
    const found = await ask()
    // A rule may put a picture's name together, which no renaming here would follow.
    if (!found || (found.mayBeUsedByRules && !window.confirm('Rules may use this picture. Rename?'))) return setTyped(name)
    commit('Rename picture', d => renameAsset(d, { name, to: next }))
  }
  return (
    <li className="st-row">
      <Thumb def={def} name={name} />
      <input type="text" className="st-name" aria-label={`Name of picture ${name}`} value={typed} onChange={e => setTyped(e.target.value)} onBlur={() => void rename()} onKeyDown={e => { if (e.key === 'Enter') void rename() }} />
      <label className="st-quiet st-row st-drop">Replace
        <input type="file" accept={TYPES.join(',')} className="sr-only" aria-label={`Replace picture ${name}`} onChange={async e => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          try {
            const made = await moveOn(() => send('PUT', `${gameId}/assets/${asset.id}`, file))
            refreshAsset(asset.id)
            commit('Replace picture', d => resizeAsset(d, { name, width: made.width, height: made.height }))
          } catch (err) { onNote((err as Error).message) }
        }} />
      </label>
      <button type="button" className="st-icon st-end" data-del="picture" aria-label={`Delete picture ${name}`} onClick={async () => {
        // A picture something shows is kept until that is changed. Its file is left for Undo; the server drops it when room is needed.
        const found = await ask()
        if (!found) return
        if (found.uses.length) onNote(`${name} is used by: ${found.uses.join(', ')}`)
        else if (!found.mayBeUsedByRules || window.confirm('Rules may use this picture. Delete?')) commit('Delete picture', d => removeAsset(d, { name }))
      }}>×</button>
    </li>
  )
}

// ── the game ─────────────────────────────────────────────────────────────

const ROLES: [keyof ThemeDef, string][] = [['background', 'Table'], ['surface', 'Panels'], ['text', 'Text'], ['accent', 'Accent'], ['cardFace', 'Pieces'], ['cardBack', 'Backs']]

function Select<V extends string>({ label, value, options, onPick }: { label: string; value: V; options: readonly (readonly [V, string])[]; onPick: (v: V) => void }) {
  return (
    <label className="st-row st-word">{label}
      <HeldSelect aria-label={label} value={value} onPick={v => onPick(v as V)}>
        {optionsOf(options)}
      </HeldSelect>
    </label>
  )
}

export function GameLook(p: Props) {
  const { def, commit } = p
  const theme = def.style?.theme ?? {}
  const hard: Partial<Record<string, number>> = hardToRead(theme)
  const patterns = PATTERNS.map(x => [x, x[0]!.toUpperCase() + x.slice(1)] as const)
  const picture = (label: string, key: 'backgroundImage' | 'cover' | 'cardBackImage') => (
    <span className="st-row st-word">{label}
      <PicturePick {...p} label={label} value={def.style?.[key]} onPick={(name, add) => commit(label, d => setPictures(add(d), { [key]: name }))} />
    </span>
  )
  return (
    <>
      <div role="group" aria-label="Look" className="st-facts">
        <h3>Look</h3>
        <span className="st-row" role="group" aria-label="Theme">
          {PRESETS.map(t => (
            <button key={t.name} type="button" className="st-quiet st-swatch" aria-pressed={ROLES.every(([k]) => theme[k] === t.theme[k as keyof typeof t.theme])}
              style={{ background: t.theme.background, color: t.theme.text, borderColor: t.theme.accent }} onClick={() => commit('Theme', setTheme(def, t.theme))}>{t.name}</button>
          ))}
        </span>
        <span className="st-row">
          {ROLES.map(([key, label]) => (
            <label key={key} className="st-row st-word">{label}
              <input type="color" aria-label={`${label} colour`} value={(theme[key] as string | undefined) ?? '#888888'} onChange={e => commit('Colour', setTheme(def, { [key]: e.target.value }), true)} />
              {/* The table writes black or white instead; said here so the designer can choose. */}
              {hard[key] !== undefined && <span className="st-mark">Hard to read: {hard[key]!.toFixed(1)}:1</span>}
            </label>
          ))}
        </span>
        <span className="st-row">
          <Select label="Typeface" value={theme.font ?? 'sans'} options={FONTS} onPick={font => commit('Typeface', setTheme(def, { font }))} />
          <Select label="Table surface" value={theme.pattern ?? 'plain'} options={patterns} onPick={pattern => commit('Surface', setTheme(def, { pattern }))} />
          <Select label="Back pattern" value={theme.backPattern ?? 'diamonds'} options={patterns} onPick={backPattern => commit('Back pattern', setTheme(def, { backPattern }))} />
        </span>
        {picture('Table picture', 'backgroundImage')}
        {picture('Back of every piece', 'cardBackImage')}
        {picture('Cover', 'cover')}
        <label className="st-row st-word">In the lobby
          <input type="text" className="st-wide" aria-label="One line about the game, for the lobby" maxLength={120} value={def.meta.description ?? ''} onChange={e => commit('Description', setDescription(def, e.target.value), true)} />
        </label>
      </div>
      <Library {...p} />
    </>
  )
}

// ── a kind ───────────────────────────────────────────────────────────────

const WORDS = 'words'
/** What a face can show, as the dropdown lists it: the kind's own properties, then the things that are not properties. */
function sources(def: Def, kind: string): [string, string][] {
  const owned = def.components.find(c => c.id === kind)?.scope === 'player'
  return [...showable(def, kind).map(x => [x.id, x.name] as [string, string]), ...(owned ? [[OWNER, 'Its owner'] as [string, string]] : []), [ROW, 'Its own picture'], [FIXED, 'The same on every one']]
}
/** A new shown thing: the first source the face does not show yet (properties come first), in the first free spot. */
function another(def: Def, kind: string, shows: Shown[]): Shown {
  const all = sources(def, kind)
  const of = (all.find(([id]) => !shows.some(s => s.of === id)) ?? all[0]!)[0]
  const at = (['center', 'bottom', 'top', 'top-right', 'top-left', 'bottom-right', 'bottom-left'] as const).find(a => !shows.some(s => s.at === a)) ?? 'center'
  return { at, as: ways(def, kind, of)[0]!, of }
}
/** The ways a source can be shown. */
function ways(def: Def, kind: string, of: string): ShowAs[] {
  if (of === ROW) return ['image']
  if (of === OWNER) return ['color', 'text', 'badge']
  if (of === FIXED) return ['text', 'image', 'color', 'badge']
  const type = showable(def, kind).find(x => x.id === of)?.type
  return type === 'number' ? ['badge', 'symbols', 'text', 'image', 'color'] : ['text', 'image', 'color', 'badge']
}

/** One press: the face takes its colour from this word, each word its own. */
export function AsColour({ def, kind, prop, commit }: { def: Def; kind: string; prop: { id: string; name: string }; commit: Props['commit'] }) {
  const shows = showsOf(def, kind)
  if (shows.some(s => s.of === prop.id && s.as === 'color')) return null
  return <button type="button" className="st-link" aria-label={`Colour the face by ${prop.name}`}
    onClick={() => commit('Face', setLook(def, { kind, shows: [...shows, { at: 'face', as: 'color', of: prop.id }] }))}>colour by it</button>
}

export function KindLook(p: Props & { kind: string }) {
  const { def, kind, commit } = p
  const look = lookOf(def, kind)
  const shows = showsOf(def, kind)
  const name = kindName(def, kind)
  const set = (next: Shown[]) => commit('Face', setLook(def, { kind, shows: next }), true)
  const change = (i: number, to: ShownChange, add: Add = asIs) => commit('Face', d => {
    const from = add(d)
    return setLook(from, { kind, shows: showsOf(from, kind).map((s, j) => (j === i ? { ...s, ...(typeof to === 'function' ? to(s) : to) } : s)) })
  }, true)
  return (
    <div role="group" aria-label="Look" className="st-facts">
      <h3>Look</h3>
      <span className="st-row">
        <Select label="Shape" value={shapeOf(def, kind)} options={SHAPES} onPick={(shape: ShapeName) => commit('Shape', setLook(def, { kind, shape }))} />
        <Select label="Size" value={look.size ?? 'm'} options={SIZES} onPick={(size: PieceSize) => commit('Size', setLook(def, { kind, size }))} />
        <span className="st-row st-word">Back
          <PicturePick {...p} label={`Back of ${name}`} value={look.back} onPick={(back, add) => commit('Back', d => setLook(add(d), { kind, back }))} />
        </span>
      </span>
      <h4 className="st-sub">Its face shows</h4>
      <ul className="st-behaviours">
        {shows.map((s, i) => (
          <li key={i} className="st-behaviour st-row st-word">
            <HeldSelect aria-label={`Shown ${i + 1}: what`} value={s.of} onPick={of => { const as = ways(def, kind, of)[0]!; change(i, { of, as, ...(of === ROW ? { at: 'face' as ShowAt } : {}) }) }}>
              {optionsOf(sources(def, kind))}
            </HeldSelect>
            as
            <HeldSelect aria-label={`Shown ${i + 1}: how`} value={s.as} onPick={as => change(i, { as: as as ShowAs })}>
              {WAYS.filter(([v]) => ways(def, kind, s.of).includes(v)).map(([v, w]) => <option key={v} value={v}>{s.of === FIXED && v === 'text' ? WORDS : w}</option>)}
            </HeldSelect>
            in the
            <HeldSelect aria-label={`Shown ${i + 1}: where`} value={s.at} onPick={at => change(i, { at: at as ShowAt })}>
              {optionsOf(PLACES.filter(([v]) => v !== 'face' || s.as === 'image' || s.as === 'color'))}
            </HeldSelect>
            <Extra {...p} s={s} n={i + 1} change={(to, add) => change(i, to, add)} />
            <button type="button" className="st-icon st-end" data-del="shown" aria-label={`Delete shown ${i + 1}`} onClick={() => set(shows.filter((_, j) => j !== i))}>×</button>
          </li>
        ))}
      </ul>
      <span className="st-row">
        <button type="button" className="st-quiet" onClick={() => set([...shows, another(def, kind, shows)])}>Show something more</button>
        {look.shows && <button type="button" className="st-quiet" onClick={() => commit('Face', setLook(def, { kind, shows: null }))}>Back to the usual face</button>}
      </span>
    </div>
  )
}

type ShownChange = Partial<Shown> | ((latest: Shown) => Partial<Shown>)

/** What a shown thing still needs: the words, the picture or the colour, or one for each value. */
function Extra(p: Props & { kind: string; s: Shown; n: number; change: (to: ShownChange, add?: Add) => void }): ReactNode {
  const { def, kind, s, n, change } = p
  const prop = showable(def, kind).find(x => x.id === s.of)
  if (s.of === FIXED && (s.as === 'text' || s.as === 'badge')) return <input type="text" aria-label={`Shown ${n}: words`} value={s.text ?? ''} onChange={e => change({ text: e.target.value })} />
  if (s.of === FIXED && s.as === 'image') return <PicturePick {...p} label={`Shown ${n}: picture`} value={s.picture} onPick={(picture, add) => change({ picture: picture ?? undefined }, add)} />
  if (s.of === FIXED && s.as === 'color') return <input type="color" aria-label={`Shown ${n}: colour`} value={s.colour ?? '#888888'} onChange={e => change({ colour: e.target.value })} />
  if (s.as === 'symbols') return <span className="st-row st-word">each a <PicturePick {...p} label={`Shown ${n}: symbol`} value={s.symbol} onPick={(symbol, add) => change({ symbol: symbol ?? undefined }, add)} /></span>
  if (s.of === ROW) {
    const rows = rowPictures(def, kind, s)
    return <Each label="row" pairs={rows.map(({ id, name }, i) => [id, `Row ${i + 1}`, <PicturePick key={id} {...p} label={`Picture of row ${i + 1}`} value={name} onPick={(picture, add) => change(s => ({ pictures: { ...s.pictures, [id]: picture ?? '' } }), add)} />])} />
  }
  if (!prop || !valuesFor(def, kind, prop).length) return null
  if (s.as === 'image') return <Each label={prop.name} pairs={picturesFor(def, kind, prop, s).map(([v, name]) => [String(v), String(v), <PicturePick key={String(v)} {...p} label={`Picture for ${v}`} value={name} onPick={(picture, add) => change(s => ({ pictures: { ...s.pictures, [String(v)]: picture ?? '' } }), add)} />])} />
  if (s.as === 'color') return <Each label={prop.name} pairs={coloursFor(def, kind, prop, s).map(([v, colour]) => [String(v), String(v), <input key={String(v)} type="color" aria-label={`Colour for ${v}`} value={colour} onChange={e => change({ colours: { ...s.colours, [String(v)]: e.target.value } })} />])} />
  return null
}

/** One thing for each value: the value, then its picture or colour. */
function Each({ label, pairs }: { label: string; pairs: [string, string, ReactNode][] }) {
  return (
    <ul className="st-each" aria-label={`For each ${label}`}>
      {pairs.map(([key, words, control]) => <li key={key} className="st-row"><span>{words}</span>{control}</li>)}
    </ul>
  )
}

// ── a place ──────────────────────────────────────────────────────────────

const SPACE_SHAPES = [['filled', 'Filled'], ['outline', 'Outline'], ['round', 'Round'], ['none', 'None']] as const
const WORDS_AT = [['below', 'below'], ['above', 'above'], ['center', 'in the middle'], ['off', 'not written']] as const
const SHOWN_AS = [['words', 'words'], ['picture', 'a picture'], ['none', 'nothing']] as const

/**
 * A board's picture with its spaces over it. A space drawn by hand is dragged onto its spot, or moved with the arrow keys
 * (Shift for bigger steps); a board the engine lays out is fitted as a whole: where its spaces start and how much of the picture they take.
 */
function Align({ def, id, commit }: Pick<Props, 'def' | 'commit'> & { id: string }) {
  const board = boardAt(def, id)!
  const style = def.style?.boards?.[id]
  const asset = assetsOf(def).find(a => a.name === style?.image)
  const frame = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState<{ space: string; x: number; y: number } | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  if (!asset) return null
  const [ax, ay, aw, ah] = style?.area ?? [0, 0, 100, 100]
  const hand = !board.generate
  const aspect = asset.width && asset.height ? asset.width / asset.height : shapeAspect(board)
  const spots = laidOut(board).map(s => (held?.space === s.id ? { ...s, x: held.x, y: held.y } : s))
  const at = (e: { clientX: number; clientY: number }) => {
    const r = frame.current!.getBoundingClientRect()
    const pin = (n: number) => Math.min(100, Math.max(0, Math.round(n * 10) / 10))
    return { x: pin((((e.clientX - r.left) / r.width) * 100 - ax) / (aw / 100)), y: pin((((e.clientY - r.top) / r.height) * 100 - ay) / (ah / 100)) }
  }
  const chosen = hand ? spots.find(s => s.id === picked) : undefined
  const area = (i: number, n: number) => { const next = [ax, ay, aw, ah] as [number, number, number, number]; next[i] = n; commit('Fit', setBoardLook(def, { id, area: next.join() === '0,0,100,100' ? null : next }), true) }
  return (
    <div className="st-align-wrap">
      <div className="st-align" ref={frame} style={{ aspectRatio: String(aspect) }} role="group" aria-label={`${placeName(def, id)} over its picture`}>
        <img src={assetUrl(asset.id)} alt="" draggable={false} />
        {spots.map(s => {
          const name = spaceName(board, s.id)
          const box = { left: `${ax + (s.x * aw) / 100}%`, top: `${ay + (s.y * ah) / 100}%`, width: `${(s.w * aw) / 100}%`, height: `${(s.h * ah) / 100}%` }
          if (!hand) return <span key={s.id} className="st-align-spot" style={box} aria-hidden="true">{name.replace('space ', '').replace(/row (\d+), column (\d+)/, '$1·$2')}</span>
          return (
            <button type="button" key={s.id} className="st-align-spot" data-held={held?.space === s.id || undefined} style={box}
              aria-label={`${name}, ${Math.round(s.x)} across, ${Math.round(s.y)} down. Drag it, or use the arrow keys`}
              onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setHeld({ space: s.id, x: s.x, y: s.y }) }}
              onPointerMove={e => { if (held?.space === s.id) setHeld({ space: s.id, ...at(e) }) }}
              onPointerUp={() => { if (held?.space === s.id) { if (held.x !== laidOut(board).find(o => o.id === s.id)!.x || held.y !== laidOut(board).find(o => o.id === s.id)!.y) commit('Place space', placeSpace(def, { id, space: s.id, x: held.x, y: held.y })); setHeld(null) } }}
              onPointerCancel={() => setHeld(null)}
              onClick={() => setPicked(s.id)}
              onKeyDown={e => {
                const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key]
                if (!step) return
                e.preventDefault()
                const by = e.shiftKey ? 5 : 1
                commit('Place space', placeSpace(def, { id, space: s.id, x: s.x + step[0] * by, y: s.y + step[1] * by }), true)
              }}>
              {name.replace('space ', '')}
            </button>
          )
        })}
      </div>
      {chosen && <Nudge name={spaceName(board, chosen.id)} onDone={() => setPicked(null)}
        onMove={(dx, dy) => commit('Place space', placeSpace(def, { id, space: chosen.id, x: chosen.x + dx, y: chosen.y + dy }), true)} />}
      {!hand && (
        <span className="st-row st-word" role="group" aria-label="Where the spaces lie on the picture">Spaces start
          <NumberInput label="Spaces start, percent across" min={-100} value={ax} onCommit={n => area(0, Math.min(100, n))} />% across,
          <NumberInput label="Spaces start, percent down" min={-100} value={ay} onCommit={n => area(1, Math.min(100, n))} />% down, and take
          <NumberInput label="Spaces width, percent" min={5} value={aw} onCommit={n => area(2, Math.min(300, n))} />% of the width,
          <NumberInput label="Spaces height, percent" min={5} value={ah} onCommit={n => area(3, Math.min(300, n))} />% of the height
        </span>
      )}
    </div>
  )
}

export function PlaceLook(p: Props & { id: string }) {
  const { def, id, commit } = p
  const board = isBoard(def, id)
  const style = def.style?.boards?.[id]
  const tray = def.style?.zones?.[id]
  const look = board ? setBoardLook : setPlaceLook
  const props = board ? spaceShowable(def, id) : []
  const spaces = spacesLookOf(def, id)
  const shownAs = (prop: string) => (spaces.picture?.of === prop ? 'picture' : spaces.quiet?.includes(prop) ? 'none' : 'words')
  return (
    <div role="group" aria-label="Look" className="st-facts">
      <h3>Look</h3>
      <span className="st-row st-word">Picture under it
        <PicturePick {...p} label="Picture under it" value={matOf(def, id)} onPick={(image, add) => commit('Picture', d => look(add(d), { id, image }))} />
        <label className="st-word"><input type="checkbox" checked={board ? style?.frame !== false : tray?.frame === true} onChange={e => commit('Frame', look(def, { id, frame: e.target.checked === board ? null : e.target.checked }))} /> In a frame</label>
        <label className="st-word"><input type="checkbox" checked={(board ? style?.title : tray?.title) !== false} onChange={e => commit('Name', look(def, { id, title: e.target.checked ? null : false }))} /> Write its name</label>
        {board && matOf(def, id) && <label className="st-word"><input type="checkbox" checked={style?.fit === 'tile'} onChange={e => commit('Picture', setBoardLook(def, { id, fit: e.target.checked ? 'tile' : null }))} /> Repeats</label>}
      </span>
      {board && (
        <span className="st-row">
          <Select label="Its spaces are drawn" value={style?.showGrid === false ? 'none' : style?.shape ?? 'filled'} options={SPACE_SHAPES}
            onPick={shape => commit('Spaces', setBoardLook(def, { id, showGrid: shape === 'none' ? false : null, shape: shape === 'filled' || shape === 'none' ? null : shape }))} />
          <Select label="Their words go" value={style?.showLabels === false ? 'off' : style?.labelAt ?? 'below'} options={WORDS_AT}
            onPick={at => commit('Words', setBoardLook(def, { id, showLabels: at === 'off' ? false : null, labelAt: at === 'off' || at === 'below' ? null : at }))} />
        </span>
      )}
      {props.length > 0 && (
        <>
          <h4 className="st-sub">Its spaces show</h4>
          <ul className="st-behaviours">
            {props.map(prop => (
              <li key={prop.id} className="st-behaviour st-row st-word">{prop.name} as
                <HeldSelect aria-label={`${prop.name} is shown as`} value={shownAs(prop.id)} onPick={as => commit('Spaces show', setSpaceShown(def, { board: id, prop: prop.id, as: as as 'words' | 'picture' | 'none' }))}>
                  {optionsOf(SHOWN_AS)}
                </HeldSelect>
                {spaces.picture?.of === prop.id && (
                  <Each label={prop.name} pairs={spacePictures(def, id).map(([v, name]) => [String(v), String(v), <PicturePick key={String(v)} {...p} label={`Picture for ${v}`} value={name} onPick={(picture, add) => commit('Spaces show', d => setSpacePicture(add(d), { board: id, value: String(v), picture }))} />])} />
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {board && style?.fit !== 'tile' && <Align def={def} id={id} commit={commit} />}
    </div>
  )
}
