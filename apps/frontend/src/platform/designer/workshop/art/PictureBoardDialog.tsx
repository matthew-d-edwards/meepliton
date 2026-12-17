import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import type { BoardDef, BoardStyleDef, GameDefinition, PictureFit } from '../../../../engine/types'
import { Dialog } from '../../ui'
import { uniqueId } from '../../fields'
import { previewGenerator } from '../../boardGen'
import { GameImage } from '../../../../games/custom/components/GameImage'
import { useWorkshop } from '../ctx'
import * as C from '../commands'
import { PicturePicker } from './PicturePicker'
import { assetByName, boardById, parseImageText, patchBoard, patchStyle, pictureAspect, resolveImage } from './artModel'
import './art.css'

type Tool = 'move' | 'add' | 'link'
type Space = NonNullable<BoardDef['spaces']>[number]
type Link = NonNullable<BoardDef['links']>[number]

const r1 = (n: number): number => Math.round(n * 10) / 10
const clamp = (n: number, lo = 0, hi = 100): number => Math.max(lo, Math.min(hi, n))

/** Words in the rules that name a space (so deleting it is not a surprise). */
function mentions(def: GameDefinition, id: string): number {
  const re = new RegExp(`(^|[^A-Za-z0-9_])${id.replace(/[^A-Za-z0-9_]/g, '')}([^A-Za-z0-9_]|$)`)
  let n = 0
  const walk = (v: unknown): void => {
    if (typeof v === 'string') { if (re.test(v)) n++ } else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  for (const k of ['rules', 'actions', 'phases', 'functions', 'procedures', 'setup', 'view', 'result'] as const) walk(def[k])
  for (const c of def.components) walk(c.rules); for (const c of def.components) walk(c.abilities)
  return n
}

function DraftNumber({ id, label, value, onCommit, step = 0.1, min = 0, max = 100 }: { id: string; label: string; value: number; onCommit: (n: number) => void; step?: number; min?: number; max?: number }) {
  const [draft, setDraft] = useState<string | null>(null)
  const done = (): void => {
    if (draft === null) return
    const n = Number(draft)
    setDraft(null)
    if (Number.isFinite(n) && r1(clamp(n, min, max)) !== value) onCommit(r1(clamp(n, min, max)))
  }
  return (
    <div className="dz-field"><label className="dz-label" htmlFor={id}>{label}</label>
      <input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={draft ?? String(value)}
        onChange={e => setDraft(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); done() } }} /></div>
  )
}

/** Put a board on a picture and place its spaces by clicking and dragging. */
export function PictureBoardDialog({ boardId, onClose }: { boardId?: string; onClose: () => void }) {
  const ws = useWorkshop()
  const def = ws.def
  const boards = def.boards ?? []
  const [bid, setBid] = useState(boardId && boards.some(b => b.id === boardId) ? boardId : boards[0]?.id ?? '')
  const board = boardById(def, bid)
  const [tool, setTool] = useState<Tool>('move')
  const [sel, setSel] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const [linkDrag, setLinkDrag] = useState<{ from: string; x: number; y: number } | null>(null)
  // Pointer events can arrive faster than React re-renders, so what a drag knows lives in refs and the state only draws it.
  const dragRef = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number; x: number; y: number } | null>(null)
  const linkRef = useRef<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const [linkTo, setLinkTo] = useState('')

  const style = def.style?.boards?.[bid]
  const imageText = style?.image
  const asset = assetByName(def, parseImageText(imageText)?.name ?? '')
  const aspect = (parseImageText(imageText)?.cell === undefined ? pictureAspect(asset) : null) ?? board?.aspect ?? 1.5
  const pic = resolveImage(def, imageText)
  const spaces: Space[] = board?.spaces ?? []
  const links: Link[] = board?.links ?? []
  const selected = spaces.find(s => s.id === sel) ?? null
  const generated = useMemo(() => (board?.generate ? previewGenerator(board.generate) : null), [board])
  const spaceMentions = selected ? mentions(def, selected.id) : 0

  if (!board) {
    return (
      <Dialog title="Put a board on a picture" onClose={onClose}>
        <p>There is no board yet. Add one, then put it on a picture.</p>
        <div className="dz-actions">
          <button type="button" className="btn btn-primary dz-tap" disabled={ws.readOnly} onClick={() => { ws.commit('Add a map', d => C.addPlace(d, 'map')); onClose(); window.setTimeout(() => ws.openArt({ kind: 'board' }), 50) }}>Add a board</button>
          <button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Close</button>
        </div>
      </Dialog>
    )
  }

  const edit = (label: string, fn: (b: BoardDef) => BoardDef, message?: string): void => {
    ws.commit(label, d => ({ def: patchBoard(d, bid, fn), message: message ?? label }))
  }
  const setStyle = (patch: Partial<BoardStyleDef>, message: string): void => {
    ws.commit(message, d => ({ def: patchStyle(d, s => ({ ...s, boards: { ...(s.boards ?? {}), [bid]: { ...(s.boards?.[bid] ?? {}), ...patch } } })), message }))
  }
  const defaultSize = (): { w: number; h: number } => ({ w: 7, h: r1(7 * aspect) })

  function setPicture(text: string | undefined): void {
    const a = assetByName(def, parseImageText(text)?.name ?? '')
    const asp = a && parseImageText(text)?.cell === undefined ? pictureAspect(a) : null
    ws.commit(text ? `Board ${bid} on picture ${text}` : `Board ${bid} without a picture`, d => {
      let next = patchStyle(d, s => ({ ...s, boards: { ...(s.boards ?? {}), [bid]: { ...(s.boards?.[bid] ?? {}), image: text, ...(text ? { showGrid: false } : {}) } } }))
      if (asp) next = patchBoard(next, bid, b => ({ ...b, aspect: Math.round(asp * 10000) / 10000 }))
      return { def: next, message: text ? `${bid} now sits on the picture ${text}. Place its spaces on the picture.` : `${bid} no longer has a picture.` }
    })
  }

  function handPlace(): void {
    if (!generated) return
    ws.commit(`Place the spaces of ${bid} by hand`, d => ({
      def: patchBoard(d, bid, b => {
        const { generate: _g, ...rest } = b
        return {
          ...rest, aspect: b.aspect ?? generated.aspect, drawLinks: b.drawLinks ?? true,
          spaces: generated.spaces.map(s => ({ id: s.id, label: s.label, x: r1(s.x), y: r1(s.y), w: r1(Math.min(s.w, defaultSize().w)), h: r1(Math.min(s.h, defaultSize().h)), outline: s.outline, ...(Object.keys(s.props).length ? { props: s.props } : {}) })),
          links: generated.links.map(l => ({ id: l.id, from: l.from, to: l.to, kind: l.kind, ...(l.oneWay ? { oneWay: true } : {}) })),
        }
      }),
      message: `${bid} is now hand placed: the same ${generated.spaces.length} spaces with the same names, and you can move each one.`,
    }))
  }

  function at(e: { clientX: number; clientY: number }): { x: number; y: number } {
    const r = stage.current?.getBoundingClientRect()
    if (!r || r.width === 0) return { x: 50, y: 50 }
    return { x: r1(clamp(((e.clientX - r.left) / r.width) * 100)), y: r1(clamp(((e.clientY - r.top) / r.height) * 100)) }
  }
  function addSpaceAt(x: number, y: number): void {
    const id = uniqueId('s', spaces.map(s => s.id))
    const sz = defaultSize()
    edit(`Add space ${id}`, b => ({ ...b, spaces: [...(b.spaces ?? []), { id, label: `Place ${(b.spaces ?? []).length + 1}`, x, y, ...sz, outline: 'round' }] }), `Added space ${id}. Drag it into place, or use the arrow keys.`)
    setSel(id)
    window.setTimeout(() => document.getElementById(`dz-pb-sp-${id}`)?.focus(), 80)
  }
  function moveSpace(id: string, x: number, y: number): void {
    edit(`Move space ${id}`, b => ({ ...b, spaces: (b.spaces ?? []).map(s => (s.id === id ? { ...s, x, y } : s)) }), `Moved ${id} to ${x}, ${y}.`)
  }
  function addLink(from: string, to: string): void {
    if (from === to) return
    if (links.some(l => (l.from === from && l.to === to) || (l.from === to && l.to === from))) { ws.announce(`${from} and ${to} are already linked.`); return }
    edit(`Link ${from} to ${to}`, b => ({ ...b, drawLinks: true, links: [...(b.links ?? []), { from, to }] }), `Linked ${from} to ${to}.`)
  }
  function deleteSpace(id: string): void {
    edit(`Delete space ${id}`, b => ({ ...b, spaces: (b.spaces ?? []).filter(s => s.id !== id), links: (b.links ?? []).filter(l => l.from !== id && l.to !== id) }), `Deleted space ${id} and its links.`)
    setSel(null); setConfirmDel(false)
  }

  function spaceDown(e: PointerEvent<HTMLButtonElement>, s: Space): void {
    if (ws.readOnly) return
    setSel(s.id); setConfirmDel(false)
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = at(e)
    if (tool === 'link') { linkRef.current = s.id; setLinkDrag({ from: s.id, ...p }) }
    else if (tool === 'move') { dragRef.current = { id: s.id, sx: p.x, sy: p.y, ox: s.x, oy: s.y, x: s.x, y: s.y }; setDrag({ id: s.id, x: s.x, y: s.y }) }
  }
  function spaceMove(e: PointerEvent<HTMLButtonElement>): void {
    const d = dragRef.current
    if (d) {
      const p = at(e)
      // The space keeps the offset between where it was grabbed and where its centre is.
      const nx = r1(clamp(d.ox + (p.x - d.sx))), ny = r1(clamp(d.oy + (p.y - d.sy)))
      dragRef.current = { ...d, x: nx, y: ny }
      setDrag({ id: d.id, x: nx, y: ny })
    } else if (linkRef.current) setLinkDrag({ from: linkRef.current, ...at(e) })
  }
  function spaceUp(e: PointerEvent<HTMLButtonElement>, s: Space): void {
    const d = dragRef.current
    if (d && d.id === s.id) {
      dragRef.current = null
      setDrag(null)
      if (d.x !== d.ox || d.y !== d.oy) moveSpace(s.id, d.x, d.y)
    } else if (linkRef.current) {
      const from = linkRef.current
      linkRef.current = null
      const target = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-pb-space]')?.dataset.pbSpace
      setLinkDrag(null)
      if (target && target !== from) addLink(from, target)
    }
  }
  function spaceKey(e: KeyboardEvent<HTMLButtonElement>, s: Space): void {
    const step = e.shiftKey ? 5 : 1
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const m = d[e.key]
    if (m && !ws.readOnly) { e.preventDefault(); moveSpace(s.id, r1(clamp(s.x + m[0])), r1(clamp(s.y + m[1]))) }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && !ws.readOnly) { e.preventDefault(); setConfirmDel(true) }
  }

  const shownSpaces = spaces.map(s => (drag && drag.id === s.id ? { ...s, x: drag.x, y: drag.y } : s))
  const byId = new Map(shownSpaces.map(s => [s.id, s] as const))
  const spaceName = (id: string): string => spaces.find(s => s.id === id)?.label || id

  return (
    <Dialog title="Put a board on a picture" onClose={onClose} wide initialFocusSelector="#dz-pb-pic">
      <div className="dz-pb-top">
        {boards.length > 1 && (
          <div className="dz-field"><label className="dz-label" htmlFor="dz-pb-board">Board</label>
            <select id="dz-pb-board" value={bid} onChange={e => { setBid(e.target.value); setSel(null) }}>{boards.map(b => <option key={b.id} value={b.id}>{b.label || b.id}</option>)}</select></div>
        )}
        <PicturePicker def={def} id="dz-pb-pic" label="Picture for the board" value={imageText} onChange={setPicture} readOnly={ws.readOnly}
          onOpenLibrary={() => { onClose(); ws.openArt({ kind: 'library' }) }} />
        <fieldset className="dz-su-modes"><legend className="dz-label">How the picture fits</legend>
          {(['contain', 'cover'] as PictureFit[]).map(f => (
            <label key={f} className="dz-check"><input type="radio" name="dz-pb-fit" checked={(style?.fit ?? 'contain') === f} disabled={ws.readOnly} onChange={() => setStyle({ fit: f === 'contain' ? undefined : f }, `${bid}: picture ${f === 'contain' ? 'shown whole' : 'fills the board'}.`)} /> {f === 'contain' ? 'Show all of it' : 'Fill the board (edges may be cut)'}</label>
          ))}
        </fieldset>
      </div>

      {generated && (
        <div className="dz-pb-convert" role="note">
          <p><strong>{board.label || bid} is a {board.generate?.kind} made for you</strong> ({generated.spaceCount} spaces). To put spaces where you want them on the picture, turn it into hand-placed spaces. Every space keeps its name, so your rules keep working.</p>
          <button type="button" className="btn btn-primary dz-tap" disabled={ws.readOnly || generated.skipped} onClick={handPlace}>Place the spaces by hand</button>
          {generated.skipped && <p className="dz-hint">This board is too large to convert.</p>}
        </div>
      )}

      {!generated && (
        <>
          <fieldset className="dz-pb-tools"><legend className="dz-label">Tool</legend>
            {([['move', 'Move spaces'], ['add', 'Add spaces by clicking the picture'], ['link', 'Draw links by dragging from one space to another']] as [Tool, string][]).map(([t, l]) => (
              <label key={t} className="dz-check"><input type="radio" name="dz-pb-tool" checked={tool === t} disabled={ws.readOnly} onChange={() => setTool(t)} /> {l}</label>
            ))}
          </fieldset>
          <p className="dz-hint" id="dz-pb-help">Drag a space to move it. With a space focused, the arrow keys move it by 1 (Shift: 5). Delete removes it. The list below does everything the picture does, without a mouse.</p>

          <div className="dz-pb-stagewrap">
            <div ref={stage} className={`dz-pb-stage dz-pb-tool-${tool}`} style={{ aspectRatio: String(aspect) }} role="group" aria-label={`${board.label || bid}: the picture with ${spaces.length} spaces`} aria-describedby="dz-pb-help"
              onClick={e => { if (tool === 'add' && !ws.readOnly && (e.target as HTMLElement).closest('[data-pb-space]') === null) { const p = at(e); addSpaceAt(p.x, p.y) } }}>
              {pic ? <GameImage className="dz-pb-img" image={pic} alt="" decorative fit="fill" eager /> : <p className="dz-pb-nopic">Choose a picture above. Until then, spaces sit on a blank board.</p>}
              <svg className="dz-pb-lines" viewBox={`0 0 ${aspect * 100} 100`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
                {links.map((l, i) => {
                  const a = byId.get(l.from), b = byId.get(l.to)
                  return a && b ? <g key={`${l.from}-${l.to}-${i}`}><line className="dz-pb-line-case" x1={a.x * aspect} y1={a.y} x2={b.x * aspect} y2={b.y} /><line className="dz-pb-line" x1={a.x * aspect} y1={a.y} x2={b.x * aspect} y2={b.y} /></g> : null
                })}
                {linkDrag && byId.get(linkDrag.from) && <line className="dz-pb-line dz-pb-line-live" x1={(byId.get(linkDrag.from)?.x ?? 0) * aspect} y1={byId.get(linkDrag.from)?.y ?? 0} x2={linkDrag.x * aspect} y2={linkDrag.y} />}
              </svg>
              {shownSpaces.map(s => (
                <button key={s.id} id={`dz-pb-sp-${s.id}`} type="button" data-pb-space={s.id} className={`dz-pb-space${sel === s.id ? ' dz-pb-sel' : ''}`}
                  style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w ?? 7}%`, height: `${s.h ?? 7}%` }}
                  aria-label={`${s.label || s.id}, at ${s.x} across and ${s.y} down`} aria-pressed={sel === s.id}
                  onClick={e => { e.stopPropagation(); setSel(s.id); setConfirmDel(false) }}
                  onPointerDown={e => spaceDown(e, s)} onPointerMove={spaceMove} onPointerUp={e => spaceUp(e, s)} onKeyDown={e => spaceKey(e, s)}>
                  <span className="dz-pb-tag" aria-hidden="true">{s.label || s.id}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="dz-actions">
            <button type="button" className="btn btn-secondary dz-tap" disabled={ws.readOnly} onClick={() => addSpaceAt(50, 50)}>Add a space in the middle</button>
          </div>

          {selected && (
            <section className="dz-pb-sel-panel" aria-label={`Space ${selected.id}`}>
              <h3 className="dz-art-sub">Space {selected.label || selected.id} <span className="dz-hint">(id {selected.id})</span></h3>
              <div className="dz-pb-fields">
                <LabelField key={selected.id} value={selected.label ?? ''} disabled={ws.readOnly} onCommit={v => edit(`Name space ${selected.id}`, b => ({ ...b, spaces: (b.spaces ?? []).map(s => (s.id === selected.id ? { ...s, label: v } : s)) }), `Space ${selected.id} is called ${v}.`)} />
                <DraftNumber id="dz-pb-x" label="Across (%)" value={selected.x} onCommit={n => moveSpace(selected.id, n, selected.y)} />
                <DraftNumber id="dz-pb-y" label="Down (%)" value={selected.y} onCommit={n => moveSpace(selected.id, selected.x, n)} />
                <DraftNumber id="dz-pb-w" label="Width (%)" value={selected.w ?? 7} min={1} max={60} onCommit={n => edit(`Resize space ${selected.id}`, b => ({ ...b, spaces: (b.spaces ?? []).map(s => (s.id === selected.id ? { ...s, w: n, h: r1(n * aspect) } : s)) }), `Resized ${selected.id}.`)} />
              </div>
              <div className="dz-pb-linkrow">
                <div className="dz-field"><label className="dz-label" htmlFor="dz-pb-linkto">Link {selected.label || selected.id} to</label>
                  <select id="dz-pb-linkto" value={linkTo} onChange={e => setLinkTo(e.target.value)}><option value="">Choose a space</option>{spaces.filter(s => s.id !== selected.id).map(s => <option key={s.id} value={s.id}>{s.label || s.id}</option>)}</select></div>
                <button type="button" className="btn btn-secondary dz-tap" disabled={!linkTo || ws.readOnly} onClick={() => { addLink(selected.id, linkTo); setLinkTo('') }}>Add the link</button>
              </div>
              {links.filter(l => l.from === selected.id || l.to === selected.id).length > 0 && (
                <ul className="dz-pb-links" aria-label={`Links of ${selected.label || selected.id}`}>
                  {links.filter(l => l.from === selected.id || l.to === selected.id).map((l, i) => (
                    <li key={`${l.from}-${l.to}-${i}`}>{spaceName(l.from)} to {spaceName(l.to)}
                      <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={ws.readOnly} onClick={() => edit(`Remove link ${l.from} to ${l.to}`, b => ({ ...b, links: (b.links ?? []).filter(x => !(x.from === l.from && x.to === l.to)) }), `Removed the link between ${l.from} and ${l.to}.`)}>Remove link<span className="sr-only"> {spaceName(l.from)} to {spaceName(l.to)}</span></button></li>
                  ))}
                </ul>
              )}
              {confirmDel
                ? <div className="dz-diag dz-diag-warning" role="alert"><span aria-hidden="true">{'\u25B2'} </span>Delete space {selected.label || selected.id} and its links?{spaceMentions > 0 ? ` Your rules mention it in ${spaceMentions} place${spaceMentions === 1 ? '' : 's'}.` : ''}
                    <span className="dz-actions"><button type="button" className="btn btn-danger btn-sm dz-tap" onClick={() => deleteSpace(selected.id)}>Delete the space</button><button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setConfirmDel(false)}>Keep it</button></span></div>
                : <button type="button" className="btn btn-danger btn-sm dz-tap" disabled={ws.readOnly} onClick={() => setConfirmDel(true)}>Delete this space</button>}
            </section>
          )}

          <section aria-label="All the spaces">
            <h3 className="dz-art-sub">All spaces ({spaces.length})</h3>
            {spaces.length === 0 ? <p className="dz-hint">No spaces yet. Choose "Add spaces by clicking the picture" and click, or use the button above.</p> : (
              <ul className="dz-pb-list">{spaces.map(s => (
                <li key={s.id}><button type="button" className={`btn btn-secondary btn-sm dz-tap${sel === s.id ? ' dz-on' : ''}`} aria-pressed={sel === s.id} onClick={() => { setSel(s.id); setConfirmDel(false); document.getElementById(`dz-pb-sp-${s.id}`)?.focus() }}>{s.label || s.id}</button></li>
              ))}</ul>
            )}
          </section>
        </>
      )}

      <fieldset className="dz-su-modes"><legend className="dz-label">What shows on the picture</legend>
        <div className="dz-pb-show">
          <div className="dz-field"><label className="dz-label" htmlFor="dz-pb-showspaces">Spaces</label>
            <select id="dz-pb-showspaces" value={style?.showSpaces ?? 'always'} disabled={ws.readOnly} onChange={e => setStyle({ showSpaces: e.target.value === 'always' ? undefined : (e.target.value as 'hover' | 'never') }, `${bid}: spaces ${e.target.value === 'always' ? 'always show' : e.target.value === 'hover' ? 'show when pointed at or when they can be chosen' : 'are hidden until they can be chosen'}.`)}>
              <option value="always">Always shown</option><option value="hover">Only when pointed at or chosen</option><option value="never">Never drawn (still clickable)</option></select></div>
          <div className="dz-field"><label className="dz-label" htmlFor="dz-pb-showlinks">Links</label>
            <select id="dz-pb-showlinks" value={style?.showLinks === false ? 'never' : 'always'} disabled={ws.readOnly} onChange={e => setStyle({ showLinks: e.target.value === 'never' ? false : undefined }, `${bid}: links ${e.target.value === 'never' ? 'hidden' : 'shown'}.`)}>
              <option value="always">Always shown</option><option value="never">Never shown</option></select></div>
          <div className="dz-field"><label className="dz-label" htmlFor="dz-pb-showlabels">Names</label>
            <select id="dz-pb-showlabels" value={style?.showLabels === false ? 'never' : 'always'} disabled={ws.readOnly} onChange={e => setStyle({ showLabels: e.target.value === 'never' ? false : undefined }, `${bid}: names ${e.target.value === 'never' ? 'hidden' : 'shown'}.`)}>
              <option value="always">Always shown</option><option value="never">Never shown</option></select></div>
        </div>
      </fieldset>
      <div className="dz-actions"><button type="button" className="btn btn-primary dz-tap" onClick={onClose}>Done</button></div>
    </Dialog>
  )
}

function LabelField({ value, onCommit, disabled }: { value: string; onCommit: (v: string) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null)
  const done = (): void => { if (draft !== null && draft !== value) onCommit(draft); setDraft(null) }
  return (
    <div className="dz-field"><label className="dz-label" htmlFor="dz-pb-label">Name shown on the board</label>
      <input id="dz-pb-label" value={draft ?? value} disabled={disabled} autoComplete="off" onChange={e => setDraft(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); done() } }} /></div>
  )
}
