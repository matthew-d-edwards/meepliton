// How things look. A look is a property of the object it is set on: the game (colours, typeface, pictures), a kind of piece
// (shape, size, what its face shows, its back) and a place (a picture under it). The engine's own fields hold it (`style`,
// `assets`, `view.card`); `builder.studio` holds only what a kind's face is made from, which `sync` writes out as `view.card`.
import type { AssetRef, BoardStyleDef, PieceSize, ShowAs, ShowAt, ThemeDef } from '../../../../engine/types'
import { bin, call, get, list, lit, ref, type Expr, type Scalar } from './ast'
import { asWords, boards, isBoard, startPlace } from './boards'
import { columns, isRef, kindName, properties, rowsOf, studioOf, sync, withStudio, type Def, type Prop } from './objects'

// ── the game's pictures ──────────────────────────────────────────────────

export const assetsOf = (def: Def): AssetRef[] => def.assets ?? []
/** A name the engine takes for a picture: 1 to 40 of a-z, 0-9, - and _. */
export const slug = (words: string): string => words.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'picture'

/** A picture added to the game under a name no other has. */
export function addAsset(def: Def, { name, id, width, height }: { name: string; id: string; width?: number; height?: number }): { def: Def; name: string } {
  const taken = new Set(assetsOf(def).map(a => a.name))
  let free = slug(name)
  for (let n = 2; taken.has(free); n++) free = `${slug(name).slice(0, 37)}-${n}`
  return { def: sync({ ...def, assets: [...assetsOf(def), { name: free, id, ...(width && height ? { width, height } : {}) }] }), name: free }
}

type Style = NonNullable<Def['style']>
const kindsOf = (def: Def) => Object.entries(studioOf(def).kinds)

/** Every place a picture is named: the game's own, its boards and places, and the faces and backs of its kinds. */
function eachPicture(def: Def, swap: (name: string, where: string) => string | undefined): Def {
  const s: Style = def.style ?? {}
  const one = (name: string | undefined, where: string) => (name === undefined ? undefined : swap(name, where))
  const drop = <X extends object>(o: X): X => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as X
  const style: Style = drop({
    ...s,
    backgroundImage: one(s.backgroundImage, 'the table'), cover: one(s.cover, 'the cover'), cardBackImage: one(s.cardBackImage, 'the backs'),
    ...(s.boards ? { boards: Object.fromEntries(Object.entries(s.boards).map(([id, b]) => [id, drop({ ...b, image: one(b.image, id) })])) } : {}),
    ...(s.zones ? { zones: Object.fromEntries(Object.entries(s.zones).map(([id, z]) => [id, drop({ ...z, image: one(z.image, id) })]).filter(([, z]) => Object.keys(z as object).length > 0)) } : {}),
  })
  const kinds = Object.fromEntries(kindsOf(def).map(([id, k]) => {
    if (k.spaces?.picture?.pictures) {
      const pictures = Object.fromEntries(Object.entries(k.spaces.picture.pictures).map(([v, n]) => [v, swap(n, k.name)]).filter(([, n]) => n !== undefined)) as Record<string, string>
      return [id, { ...k, spaces: { ...k.spaces, picture: { of: k.spaces.picture.of, ...(Object.keys(pictures).length ? { pictures } : {}) } } }]
    }
    if (!k.look) return [id, k]
    const where = k.name
    const map = (m: Record<string, string> | undefined) => (m ? Object.fromEntries(Object.entries(m).map(([v, n]) => [v, swap(n, where)]).filter(([, n]) => n !== undefined)) as Record<string, string> : undefined)
    const shows = k.look.shows?.map(e => drop({ ...e, picture: one(e.picture, where), symbol: one(e.symbol, where), pictures: map(e.pictures) }))
      .filter(e => !(e.as === 'image' && e.of === FIXED && !e.picture))
    return [id, { ...k, look: drop({ ...k.look, back: one(k.look.back, where), ...(shows ? { shows } : {}) }) }]
  }))
  const { style: _was, ...rest } = def
  const vars = def.vars.map(v => { if (v.icon === undefined) return v; const { icon: _icon, ...bare } = v; const to = swap(v.icon, v.label ?? v.id); return to === undefined ? bare : { ...bare, icon: to } })
  return withStudio({ ...(Object.keys(style).length ? { ...rest, style } : rest), vars }, { kinds })
}

/** Where a picture is used, by name of the thing. */
export function pictureUses(def: Def, name: string): string[] {
  const found: string[] = []
  eachPicture(def, (n, where) => { if (n === name) found.push(where); return n })
  const named = (id: string) => (id.startsWith('the ') ? id : boards(def).find(b => b.id === id)?.label ?? def.zones.find(z => z.id === id)?.label ?? id)
  return [...new Set(found.map(named))]
}

export function renameAsset(def: Def, { name, to }: { name: string; to: string }): Def {
  const next = slug(to)
  if (next === name || assetsOf(def).some(a => a.name === next)) return def
  const moved = eachPicture(def, n => (n === name ? next : n))
  return sync({ ...moved, assets: assetsOf(def).map(a => (a.name === name ? { ...a, name: next } : a)) })
}

/** Takes a picture out of the game; refused while something shows it, unless `anyway`, which clears those too. */
export function removeAsset(def: Def, { name, anyway = false }: { name: string; anyway?: boolean }): { def: Def } | { uses: string[] } {
  const uses = pictureUses(def, name)
  if (uses.length && !anyway) return { uses }
  const cleared = eachPicture(def, n => (n === name ? undefined : n))
  const assets = assetsOf(def).filter(a => a.name !== name)
  const { assets: _was, ...rest } = cleared
  return { def: sync(assets.length ? { ...rest, assets } : rest) }
}

/** A replaced picture keeps its name and id; only its size may differ. */
export const resizeAsset = (def: Def, { name, width, height }: { name: string; width: number; height: number }): Def =>
  ({ ...def, assets: assetsOf(def).map(a => (a.name === name ? { ...a, width, height } : a)) })

// ── the game's look ──────────────────────────────────────────────────────

export interface Preset { name: string; theme: Required<Omit<ThemeDef, 'cardText'>> }
const preset = (name: string, background: string, surface: string, text: string, accent: string, cardFace: string, cardBack: string, font: ThemeDef['font'], pattern: ThemeDef['pattern'], backPattern: ThemeDef['backPattern']): Preset =>
  ({ name, theme: { background, surface, text, accent, cardFace, cardBack, font: font!, pattern: pattern!, backPattern: backPattern! } })
/** Ready-made sets of the roles. Each reads at 4.5:1 (text on table and on panels, ink on pieces): `looks.test.ts` checks. */
export const PRESETS: Preset[] = [
  preset('Felt', '#1f5a41', '#17442f', '#f4efe0', '#f0c75e', '#fbf7ec', '#8c2f39', 'serif', 'felt', 'diamonds'),
  preset('Parchment', '#e9dcc0', '#f6eddb', '#3a2a18', '#8a3b1c', '#fffaf0', '#5b3a29', 'classic', 'paper', 'weave'),
  preset('Slate', '#2b3340', '#39424f', '#eef1f5', '#7fd1c7', '#f3f5f7', '#c2553f', 'sans', 'slate', 'stripes'),
  preset('Harbour', '#16425b', '#0f3247', '#eaf4f8', '#ffb454', '#f7fbfd', '#d9513c', 'rounded', 'linen', 'dots'),
  preset('Orchard', '#f3ead7', '#fffaf0', '#33401f', '#b3401f', '#fffdf6', '#4f7a3a', 'slab', 'paper', 'dots'),
  preset('Ember', '#3b1f1a', '#532a22', '#fbeee0', '#ffb347', '#fff4e3', '#1e3d59', 'poster', 'wood', 'diamonds'),
  preset('Meadow', '#cfe3c3', '#eef6e8', '#243320', '#7a2e52', '#ffffff', '#2f6f6a', 'rounded', 'plain', 'weave'),
  preset('Dusk', '#2a2140', '#3a2f57', '#f1ecfb', '#f6a5c0', '#f8f5ff', '#e0683f', 'classic', 'plain', 'stripes'),
  preset('Chalk', '#f4f4f1', '#ffffff', '#22252b', '#1f5fbf', '#ffffff', '#22252b', 'sans', 'plain', 'plain'),
  preset('Clay', '#a5522f', '#8f4426', '#fff5ea', '#ffe08a', '#fff7ee', '#2f4858', 'hand', 'linen', 'weave'),
]
export const FONTS: [NonNullable<ThemeDef['font']>, string][] = [['sans', 'Plain'], ['rounded', 'Rounded'], ['serif', 'Serif'], ['slab', 'Slab'], ['classic', 'Classic'], ['poster', 'Poster'], ['hand', 'Hand'], ['mono', 'Typewriter']]
export const PATTERNS = ['plain', 'felt', 'linen', 'wood', 'paper', 'slate', 'dots', 'stripes', 'diamonds', 'weave'] as const

const put = <X extends object>(was: X | undefined, to: Partial<Record<keyof X, unknown>>): X | undefined => {
  const next = Object.fromEntries(Object.entries({ ...was, ...to }).filter(([, v]) => v !== undefined && v !== null && v !== '')) as X
  return Object.keys(next).length ? next : undefined
}
const withStyle = (def: Def, style: Style | undefined): Def => {
  const { style: _was, ...rest } = def
  return style ? { ...rest, style } : rest
}

/** Sets roles of the theme; an empty or null value clears one. */
export const setTheme = (def: Def, to: { [K in keyof ThemeDef]?: ThemeDef[K] | null }): Def => withStyle(def, put(def.style, { theme: put(def.style?.theme, to) }))
/** The table's picture, the cover and the back every piece without its own shows: names of pictures, or null for none. */
export const setPictures = (def: Def, to: { backgroundImage?: string | null; cover?: string | null; cardBackImage?: string | null }): Def => withStyle(def, put(def.style, to))
/** A board's picture and whether its spaces and lines are drawn over it. */
export const setBoardLook = (def: Def, { id, ...to }: { id: string } & { [K in keyof BoardStyleDef]?: BoardStyleDef[K] | null }): Def =>
  withStyle(def, put(def.style, { boards: put(def.style?.boards, { [id]: put(def.style?.boards?.[id], to) }) }))
/** A place's look: the picture under its pieces, a tray round it, and whether its name is written. */
export const setPlaceLook = (def: Def, { id, ...to }: { id: string; image?: string | null; frame?: boolean | null; title?: boolean | null }): Def =>
  withStyle(def, put(def.style, { zones: put(def.style?.zones, { [id]: put(def.style?.zones?.[id], to) }) }))
/** The picture under a place or a board, whichever it is. */
export const matOf = (def: Def, id: string): string | undefined => (isBoard(def, id) ? def.style?.boards?.[id]?.image : def.style?.zones?.[id]?.image)
export const setDescription = (def: Def, words: string): Def => {
  const { description: _was, ...meta } = def.meta
  return { ...def, meta: words ? { ...meta, description: words } : meta }
}

// ── a kind's look ────────────────────────────────────────────────────────

export type ShapeName = 'card' | 'wide' | 'tile' | 'token' | 'block' | 'pawn' | 'die'
export const SHAPES: [ShapeName, string][] = [['card', 'Card'], ['wide', 'Wide card'], ['tile', 'Tile'], ['token', 'Token'], ['block', 'Block'], ['pawn', 'Pawn'], ['die', 'Die']]
/** The engine's word for each shape (format reference 12.3, 40.2); a card is the engine's default. */
const ENGINE_SHAPE: Record<ShapeName, string | null> = { card: null, wide: 'wide', tile: 'square', token: 'token', block: 'block', pawn: 'pawn', die: 'die' }
export const SIZES: [PieceSize, string][] = [['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['xl', 'Huge']]
export const PLACES: [ShowAt, string][] = [['top', 'top band'], ['center', 'middle'], ['bottom', 'bottom band'], ['top-left', 'top left'], ['top-right', 'top right'], ['bottom-left', 'bottom left'], ['bottom-right', 'bottom right'], ['face', 'whole face']]
export const WAYS: [ShowAs, string][] = [['text', 'words'], ['badge', 'a badge'], ['symbols', 'that many symbols'], ['color', 'a colour'], ['image', 'a picture']]

/** Not a property: the same for every piece of the kind (`text`, `picture`, `colour`), or its owner (name, seat colour). */
export const FIXED = '='
export const OWNER = '@owner'
/** Not a property either: which row of the kind's table a piece is, for a picture of its own (1 for the first). */
export const ROW = '#'
/** One thing a face shows: where, how, and which property it comes from. */
export interface Shown {
  at: ShowAt; as: ShowAs; of: string
  text?: string; picture?: string; colour?: string
  /** The picture, or the colour, for each value of the property. */
  pictures?: Record<string, string>; colours?: Record<string, string>
  /** The picture each symbol is drawn as. */
  symbol?: string
}
export interface KindLook { shape?: ShapeName; size?: PieceSize; shows?: Shown[]; back?: string }

export const lookOf = (def: Def, kind: string): KindLook => studioOf(def).kinds[kind]?.look ?? {}
const owned = (def: Def, kind: string): boolean => def.components.find(c => c.id === kind)?.scope === 'player'
const onBoard = (def: Def, kind: string): boolean => { const set = def.components.find(c => c.id === kind); return !!set && isBoard(def, startPlace(set)) }
/** The shape a kind has until one is chosen: a token for a player's own piece that starts on a board, else a card. */
export const shapeOf = (def: Def, kind: string): ShapeName => lookOf(def, kind).shape ?? (owned(def, kind) && onBoard(def, kind) ? 'token' : 'card')

/** The properties a face can show: not ones that hold a player, a piece or a place, nor a worked-out one that is not shown. */
export const showable = (def: Def, kind: string): Prop[] =>
  properties(def, { on: 'piece', id: kind }).filter(p => !isRef(p.type) && !(p.worked !== undefined && !p.show))

/**
 * What a face shows until its designer says: the name on the top band, the first two numbers as badges in the top corners
 * with their names under them, everything else as words in the middle, and its owner's colour where each player has their own.
 * A kind with nothing but one number shows it large.
 */
export function usual(def: Def, kind: string): Shown[] {
  const title = columns(def, kind).find(c => c.type === 'text')
  const rest = showable(def, kind).filter(p => p.id !== title?.id)
  const numbers = rest.filter(p => p.type === 'number')
  const out: Shown[] = []
  if (owned(def, kind)) out.push({ at: 'face', as: 'color', of: OWNER })
  if (title) out.push({ at: 'top', as: 'text', of: title.id })
  if (!title && rest.length === 1 && numbers.length === 1) return [...out, { at: 'center', as: 'badge', of: numbers[0]!.id }]
  const corners: ShowAt[] = title ? ['bottom-left', 'bottom-right'] : ['top-left', 'top-right']
  numbers.slice(0, 2).forEach((p, i) => out.push({ at: corners[i]!, as: 'badge', of: p.id }, { at: corners[i]!, as: 'text', of: FIXED, text: p.name }))
  for (const p of rest) if (!numbers.slice(0, 2).includes(p)) out.push({ at: 'center', as: 'text', of: p.id })
  return out
}
export const showsOf = (def: Def, kind: string): Shown[] => lookOf(def, kind).shows ?? usual(def, kind)

/** Changes a kind's look; a key set to null goes back to the usual. */
export function setLook(def: Def, { kind, ...to }: { kind: string } & { [K in keyof KindLook]?: KindLook[K] | null }): Def {
  const k = studioOf(def).kinds[kind]
  if (!k) return def
  const look = put(k.look, to)
  const { look: _was, ...bare } = k
  return sync(withStudio(def, { kinds: { ...studioOf(def).kinds, [kind]: look ? { ...bare, look } : bare } }))
}

// ── values, and what each stands for ─────────────────────────────────────

/** The values a property can have, as far as the game says: a list's words, yes and no, the numbers typed in or allowed. */
export function valuesFor(def: Def, kind: string, p: Prop): Scalar[] {
  if (p.type === 'list') return [...(p.values ?? [])]
  if (p.type === 'yesno') return [true, false]
  const typed = p.fixed ? [...new Set(rowsOf(def, kind).map(r => r[p.id]).filter(v => v !== undefined && v !== null && v !== ''))] as Scalar[] : []
  if (p.type === 'number') {
    if (typed.length) return typed.map(Number).sort((a, b) => a - b)
    const [lo, hi] = [p.min ?? Number(p.start ?? 0), p.max ?? 6]
    return hi - lo < 24 ? Array.from({ length: Math.max(0, hi - lo) + 1 }, (_, i) => lo + i) : []
  }
  return typed
}

/** A value that is itself the name of a colour is drawn in it. */
const NAMED: Record<string, string> = {
  red: '#c23b33', blue: '#2f6fc2', green: '#2f7d41', yellow: '#e3b62f', gold: '#d9a520', orange: '#d9762b', purple: '#7a4fa3', pink: '#d9739a', brown: '#7a5230',
  black: '#26272c', white: '#f5f3ee', grey: '#8a8f98', gray: '#8a8f98', teal: '#2b8f8f', silver: '#b9bec6',
}
const SPREAD = ['#c23b33', '#2f6fc2', '#2f7d41', '#e3b62f', '#7a4fa3', '#d9762b', '#2b8f8f', '#8a8f98', '#d9739a', '#7a5230']
const keyOfValue = (v: Scalar): string => String(v)
/** The colour each value is drawn in: the designer's, else the colour it names, else one of a spread. */
export function coloursFor(def: Def, kind: string, p: Prop, e: Pick<Shown, 'colours'>): [Scalar, string][] {
  let n = 0
  return valuesFor(def, kind, p).map(v => [v, e.colours?.[keyOfValue(v)] ?? NAMED[keyOfValue(v).toLowerCase()] ?? SPREAD[n++ % SPREAD.length]!])
}
/** The picture each value is drawn as: the designer's, else one named after the value (alone, or after the kind's name). */
export function picturesFor(def: Def, kind: string, p: Prop, e: Pick<Shown, 'pictures'>): [Scalar, string | undefined][] {
  const names = new Set(assetsOf(def).map(a => a.name))
  return valuesFor(def, kind, p).map(v => {
    const chosen = e.pictures?.[keyOfValue(v)]
    if (chosen !== undefined) return [v, names.has(chosen) ? chosen : undefined]
    const own = slug(keyOfValue(v))
    return [v, [`${slug(kindName(def, kind))}-${own}`, own].find(n => names.has(n))]
  })
}

/** The picture of each row: the designer's, else one named after the kind and the row's number ("tile-3"). */
export function rowPictures(def: Def, kind: string, e: Pick<Shown, 'pictures'>): [Scalar, string | undefined][] {
  const names = new Set(assetsOf(def).map(a => a.name))
  const rows = def.components.find(c => c.id === kind)?.items?.length ?? 0
  return Array.from({ length: rows }, (_, i) => {
    const name = e.pictures?.[String(i + 1)] ?? `${slug(kindName(def, kind))}-${i + 1}`
    return [i + 1, names.has(name) ? name : undefined]
  })
}

/** `at([out…], indexOf([value…], card.prop))`: what a value stands for, or nothing when it stands for none. */
function lookup(value: Expr, pairs: [Scalar, string | undefined][]): Expr | null {
  const has = pairs.filter((x): x is [Scalar, string] => x[1] !== undefined)
  if (!has.length) return null
  return call('at', list(...has.map(([, out]) => lit(out))), call('indexOf', list(...has.map(([v]) => lit(v))), value))
}

/** One thing shown, as the engine evaluates it for a piece of this kind; null when it could never show anything. */
function written(def: Def, kind: string, e: Shown): { value: Expr; image?: Expr } | null {
  const names = new Set(assetsOf(def).map(a => a.name))
  const card = ref('card')
  if (e.of === OWNER) {
    if (!owned(def, kind)) return null
    return e.as === 'color' ? { value: call('seatColor', get(card, 'owner')) } : e.as === 'text' || e.as === 'badge' ? { value: get(get(card, 'owner'), 'name') } : null
  }
  if (e.of === FIXED) {
    if (e.as === 'image') return e.picture && names.has(e.picture) ? { value: lit(e.picture) } : null
    if (e.as === 'color') return e.colour ? { value: lit(e.colour) } : null
    if (e.as === 'symbols') return { value: Math.max(1, Math.trunc(Number(e.text)) || 1), ...(e.symbol && names.has(e.symbol) ? { image: lit(e.symbol) } : {}) }
    return { value: lit(e.text ?? kindName(def, kind)) }
  }
  if (e.of === ROW) {
    const found = e.as === 'image' ? lookup(bin('+', get(card, 'index'), 1), rowPictures(def, kind, e)) : null
    return found === null ? null : { value: found }
  }
  const p = showable(def, kind).find(x => x.id === e.of)
  if (!p) return null
  const value = get(card, p.id)
  if (e.as === 'color') { const found = lookup(value, coloursFor(def, kind, p, e)); return found === null ? null : { value: found } }
  if (e.as === 'image') { const found = lookup(value, picturesFor(def, kind, p, e)); return found === null ? null : { value: found } }
  if (e.as === 'symbols') return p.type === 'number' ? { value, ...(e.symbol && names.has(e.symbol) ? { image: lit(e.symbol) } : {}) } : null
  if (e.as === 'badge') return { value: p.type === 'yesno' ? { op: 'cond', if: bin('==', value, true), then: lit('✓'), else: lit('') } : value }
  return { value: p.type === 'number' ? value : asWords(p, value) }
}

type CardLook = NonNullable<NonNullable<Def['view']>['card']>
/** The engine's `view.card` keys that say how every kind looks: shape, size, back and what each face shows. */
export function writtenLooks(def: Def): Pick<CardLook, 'shape' | 'size' | 'back' | 'shows'> {
  const kinds = def.components.map(c => c.id)
  if (!kinds.length) return {}
  const chain = (of: (kind: string) => Expr): Expr =>
    kinds.slice(0, -1).reduceRight<Expr>((rest, k) => ({ op: 'cond', if: bin('==', get(ref('card'), 'kind'), lit(k)), then: of(k), else: rest }), of(kinds[kinds.length - 1]!))
  const shapes = kinds.map(k => ENGINE_SHAPE[shapeOf(def, k)])
  const sizes = kinds.map(k => lookOf(def, k).size ?? (showable(def, k).length > 2 && shapeOf(def, k) === 'card' ? 'l' : 'm'))
  const names = new Set(assetsOf(def).map(a => a.name))
  const backs = kinds.map(k => { const b = lookOf(def, k).back; return b && names.has(b) ? b : null })
  // Kinds share the engine's one list: an entry of it is the n-th thing shown at a place in a way, for whichever kinds have one.
  const merged = new Map<string, { at: ShowAt; as: ShowAs; by: Map<string, { value: Expr; image?: Expr }> }>()
  for (const k of kinds) {
    const seen = new Map<string, number>()
    for (const e of showsOf(def, k)) {
      const w = written(def, k, e)
      if (!w) continue
      const n = seen.get(`${e.at}|${e.as}`) ?? 0
      seen.set(`${e.at}|${e.as}`, n + 1)
      const key = `${e.at}|${e.as}|${n}`
      if (!merged.has(key)) merged.set(key, { at: e.at, as: e.as, by: new Map() })
      merged.get(key)!.by.set(k, w)
    }
  }
  const shows = [...merged.values()].map(m => {
    const images = kinds.some(k => m.by.get(k)?.image !== undefined)
    return { at: m.at, as: m.as, value: chain(k => m.by.get(k)?.value ?? null), ...(images ? { image: chain(k => m.by.get(k)?.image ?? null) } : {}) }
  })
  return {
    ...(shapes.some(s => s !== null) ? { shape: chain(k => lit(shapes[kinds.indexOf(k)] ?? 'card')) } : {}),
    ...(sizes.some(s => s !== 'm') ? { size: chain(k => lit(sizes[kinds.indexOf(k)]!)) } : {}),
    ...(backs.some(b => b !== null) ? { back: chain(k => lit(backs[kinds.indexOf(k)]!)) } : {}),
    ...(shows.length ? { shows } : {}),
  }
}

// ── a board's spaces ─────────────────────────────────────────────────────

/** How a board's spaces show what they have: `quiet` properties are not written on the board, and one may pick each space's picture. */
export interface SpacesLook { quiet?: string[]; picture?: { of: string; pictures?: Record<string, string> } }
export const spacesLookOf = (def: Def, board: string): SpacesLook => studioOf(def).kinds[board]?.spaces ?? {}
/** The properties of a board's spaces that can be written, pictured or left off the board. */
export const spaceShowable = (def: Def, board: string): Prop[] => properties(def, { on: 'place', id: board }).filter(p => !p.link && !['piece', 'place', 'player'].includes(p.type) && (p.worked === undefined || p.show))
/** How one property of a board's spaces is shown: written (the usual), as each space's picture, or not at all. */
export function setSpaceShown(def: Def, { board, prop, as }: { board: string; prop: string; as: 'words' | 'picture' | 'none' }): Def {
  const k = studioOf(def).kinds[board]
  if (!k) return def
  const was = k.spaces ?? {}
  const quiet = [...new Set([...(was.quiet ?? []).filter(q => q !== prop), ...(as === 'words' ? [] : [prop])])]
  const picture = as === 'picture' ? (was.picture?.of === prop ? was.picture : { of: prop }) : was.picture?.of === prop ? undefined : was.picture
  const spaces = put<SpacesLook>(undefined, { quiet: quiet.length ? quiet : undefined, picture })
  const { spaces: _was, ...bare } = k
  return sync(withStudio(def, { kinds: { ...studioOf(def).kinds, [board]: spaces ? { ...bare, spaces } : bare } }))
}
/** The picture a value of the pictured property stands for; null goes back to the one named after the value. */
export function setSpacePicture(def: Def, { board, value, picture }: { board: string; value: string; picture: string | null }): Def {
  const k = studioOf(def).kinds[board]
  if (!k?.spaces?.picture) return def
  const { [value]: _was, ...rest } = k.spaces.picture.pictures ?? {}
  const pictures = picture === null ? rest : { ...rest, [value]: picture }
  return sync(withStudio(def, { kinds: { ...studioOf(def).kinds, [board]: { ...k, spaces: { ...k.spaces, picture: { of: k.spaces.picture.of, ...(Object.keys(pictures).length ? { pictures } : {}) } } } } }))
}
/** The picture each value of the pictured property is drawn as. */
export function spacePictures(def: Def, board: string): [Scalar, string | undefined][] {
  const look = spacesLookOf(def, board).picture
  const p = look && spaceShowable(def, board).find(x => x.id === look.of)
  return p ? picturesFor(def, board, p, look) : []
}
/** What `sync` writes for a board's spaces. */
export function writtenSpaces(def: Def, board: string): { quiet: ReadonlySet<string>; image?: Expr } {
  const look = spacesLookOf(def, board)
  const image = look.picture ? lookup(get(ref('space'), look.picture.of), spacePictures(def, board)) : null
  return { quiet: new Set(look.quiet ?? []), ...(image ? { image } : {}) }
}
