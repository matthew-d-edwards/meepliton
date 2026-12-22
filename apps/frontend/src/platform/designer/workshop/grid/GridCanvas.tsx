import {
  KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, forwardRef, useCallback, useEffect, useImperativeHandle,
  useLayoutEffect, useMemo, useRef, useState,
} from 'react'
import CustomGame from '../../../../games/custom/components/CustomGame'
import { EditHost, EditHostContext } from '../../../../games/custom/EditHostContext'
import type { CustomView, Diagnostic, GameDefinition, WidgetDef, WidgetRect, WidgetSeat, ZoneVisibility } from '../../../../engine/types'
import { setSeen } from '../drawer/placeModel'
import { useMediaQuery } from '../../ui'
import { useWorkshop } from '../ctx'
import { FirstProblem } from '../FirstProblem'
import { GAME, Thing, pieceTypeOfCard, thingKey } from '../model'
import { seatPlayerId } from '../previewApi'
import type { PreviewState } from '../usePreview'
import type { TableZoom } from '../useStageScale'
import { widgetName } from './box'
import { Dir, Geo, Handle, cellFromStage, neighbour, rectToPx, resizedBy, smallestAt } from './geometry'
import { fallbackGeo } from './geometry'
import * as G from './gridModel'
import type { LayoutName } from './gridModel'
import { ToolButton, ToolSelect, WidgetToolbar } from './WidgetToolbar'
import { WidgetDetails } from './WidgetDetails'
import { WidgetFrame } from './WidgetFrame'
import './grid.css'

const NOOP = (): void => undefined
/** The preview marks each place it draws, so a click on one (inside a player's panel) finds it. */
export const placeAttrs = (selected: string): EditHost['attrs'] => (kind, id) => (kind === 'place' ? { 'data-dz-place': id, ...(selected === id ? { 'data-dz-on': 'true' } : {}) } : kind === 'piece' ? { 'data-dz-piece': id } : kind === 'action' ? { 'data-dz-action': id } : kind === 'value' ? { 'data-dz-value': id } : undefined)
/** The width each layout is drawn at before it is scaled to fit. Desktop is wider than the 700 px breakpoint; phone is a phone. */
const STAGE_W: Record<LayoutName, number> = { wide: 1280, phone: 390 }
/** Empty rows kept below the last widget, so there is somewhere to drop. */
const SPARE_ROWS = 4
const HOLD_MS = 250
/** Fit never shrinks the table below this: where it does not fit, the canvas scrolls and pans, so the labels stay readable. */
const READABLE_SCALE = 0.75

type Op = (d: GameDefinition) => G.GridResult
interface Draft { def: GameDefinition; ops: Op[]; id: string; pushed: string[]; message: string }

function runOps(base: GameDefinition, ops: readonly Op[]): G.GridResult {
  let cur: G.GridResult = { ok: true, def: base, message: '', pushed: [] }
  for (const op of ops) {
    if (!cur.ok) break
    const r = op(cur.def)
    if (!r.ok) return r
    cur = { ...r, pushed: [...new Set([...cur.pushed, ...r.pushed])] }
  }
  return cur
}

export interface GridCanvasApi {
  /** The cell under a client point, or null when the point is not over the canvas. */
  cellAt: (x: number, y: number) => { x: number; y: number } | null
  /** Show where something of this size would land (or clear it with null). */
  showDrop: (size: { w: number; h: number } | null, x: number, y: number) => void
  /** Select a widget and move focus to its frame. */
  focusWidget: (id: string) => void
}

interface Props {
  layout: LayoutName
  zoom: TableZoom
  preview: PreviewState
  seat: number
  selId: string | null
  setSelId: (id: string | null) => void
  onShowProblems: () => void
  diagnostics: Diagnostic[]
  /** Edit on a board: the focused Paint / Set up mode. */
  onEditBoard: (boardId: string) => void
}

const THING_KIND: Record<string, Thing['kind'] | undefined> = { board: 'board', zone: 'place', value: 'value' }

/** The thing a widget stands for, when the game still has it. */
function thingOf(def: GameDefinition, w: WidgetDef): Thing | null {
  if (w.of === undefined) return null
  if (w.type === 'board') return (def.boards ?? []).some(b => b.id === w.of) ? { kind: 'board', id: w.of } : null
  if (w.type === 'zone') return def.zones.some(z => z.id === w.of) ? { kind: 'place', id: w.of } : null
  if (w.type === 'value') return def.vars.some(v => v.id === w.of) ? { kind: 'value', id: w.of } : null
  if (w.type === 'button') return def.actions.some(a => a.id === w.of) ? { kind: 'action', id: w.of } : null
  return null
}
const isMissing = (def: GameDefinition, w: WidgetDef): boolean =>
  (w.type === 'board' || w.type === 'zone' || w.type === 'value') ? thingOf(def, w) === null
    : w.type === 'button' ? !(w.of === '$undo' || w.of === '$endTurn' || thingOf(def, w) !== null)
    : false

/**
 * The table as it will be played, with a frame over each widget. Click selects; drag moves; handles resize; both snap to
 * cells and show where the neighbours are pushed. The keyboard does the same (Enter grabs, arrows move, Shift arrows
 * resize, Enter drops, Escape cancels). The selected widget gets a small toolbar: Edit, Count, Off, Delete.
 */
export const GridCanvas = forwardRef<GridCanvasApi, Props>(function GridCanvas({ layout, zoom, preview, seat, selId, setSelId, onShowProblems, diagnostics, onEditBoard }, ref) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const docked = useMediaQuery('(min-width: 1101px)')
  const pinned = useMediaQuery('(max-width: 699px)')
  const boxRef = useRef<HTMLDivElement>(null)
  const sizeRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [boxW, setBoxW] = useState(0)
  const [geo, setGeo] = useState<Geo | null>(null)
  const [contentH, setContentH] = useState(0)
  const [sight, setSight] = useState({ top: 0, bottom: 800, left: 0, right: 1200 })
  const [draft, setDraft] = useState<Draft | null>(null)
  const [gesture, setGesture] = useState(false)
  const [grabbed, setGrabbed] = useState<string | null>(null)
  const [dropGhost, setDropGhost] = useState<WidgetRect | null>(null)
  const [details, setDetails] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  const [fileOver, setFileOver] = useState(false)

  const shownDef = draft?.def ?? def
  const placed = useMemo(() => { try { return G.layoutOf(shownDef, layout) } catch { return [] } }, [shownDef, layout])
  const stageW = STAGE_W[layout]
  const fit = boxW > 0 ? Math.min(1, boxW / stageW) : 1
  const scale = zoom === 'fit' ? Math.max(fit, READABLE_SCALE) : zoom

  // The view the played table draws: the live preview of the first chosen seat, with nothing playable.
  const players = preview.good?.players ?? 2
  const raw = preview.good?.views[String(seat)] ?? preview.good?.views['0'] ?? null
  const view: CustomView | null = useMemo(() => (raw ? { ...raw, legalActions: [], activePlayerIds: [] } : null), [raw])

  // ── Measuring: how wide the box is, and where the grid sits inside the drawn table ──
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return undefined
    const measure = (): void => setBoxW(Math.max(0, el.clientWidth - 8))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return undefined
    const see = (): void => setSight(cur => (cur.top === el.scrollTop && cur.bottom === el.scrollTop + el.clientHeight && cur.left === el.scrollLeft && cur.right === el.scrollLeft + el.clientWidth ? cur : { top: el.scrollTop, bottom: el.scrollTop + el.clientHeight, left: el.scrollLeft, right: el.scrollLeft + el.clientWidth }))
    see()
    el.addEventListener('scroll', see, { passive: true })
    const ro = new ResizeObserver(see)
    ro.observe(el)
    return () => { el.removeEventListener('scroll', see); ro.disconnect() }
  }, [])
  const geoKey = useRef('')
  const measureGeo = useCallback((): void => {
    const st = stageRef.current
    const grid = st?.querySelector<HTMLElement>('[data-layout]')
    if (!st || !grid) return
    const cols = layout === 'wide' ? 24 : 8
    const cw = grid.clientWidth / cols
    if (cw <= 0) return
    const rows = parseFloat(getComputedStyle(grid).gridAutoRows)
    const sr = st.getBoundingClientRect()
    const gr = grid.getBoundingClientRect()
    const next: Geo = { ox: (gr.left - sr.left) / scale, oy: (gr.top - sr.top) / scale, cw, rh: Number.isFinite(rows) && rows > 0 ? rows : cw, cols }
    const key = [next.ox, next.oy, next.cw, next.rh].map(n => Math.round(n * 10)).join(',')
    if (key !== geoKey.current) { geoKey.current = key; setGeo(next) }
    setContentH(h => (h === st.offsetHeight ? h : st.offsetHeight))
  }, [layout, scale])
  useLayoutEffect(() => {
    measureGeo()
    const st = stageRef.current
    if (!st) return undefined
    const ro = new ResizeObserver(measureGeo)
    ro.observe(st)
    const grid = st.querySelector('[data-layout]')
    if (grid) ro.observe(grid)
    return () => ro.disconnect()
  }, [measureGeo, view])

  // A game whose table could not be drawn still shows its frames, laid out on the same grid the table would use.
  const blank = !view && !!preview.message
  const useGeo: Geo | null = blank ? fallbackGeo(layout, stageW) : geo
  const bottomRow = placed.reduce((m, p) => Math.max(m, p.rect.y + p.rect.h - 1), 0)
  const stageH = useGeo ? Math.max(blank ? 0 : contentH, useGeo.oy + (bottomRow + SPARE_ROWS) * useGeo.rh + 12) : contentH
  const sizeW = stageW * scale
  const sizeH = stageH * scale

  // Everything the handlers need, read at the moment they run.
  const latest = useRef({ def, layout, geo: useGeo, scale, placed })
  latest.current = { def, layout, geo: useGeo, scale, placed }
  const draftRef = useRef<Draft | null>(null)
  draftRef.current = draft

  const cellAtClient = useCallback((cx: number, cy: number): { x: number; y: number } | null => {
    const { geo: g, layout: l, scale: s } = latest.current
    const el = sizeRef.current
    if (!g || !el) return null
    const r = el.getBoundingClientRect()
    return cellFromStage(g, l, (cx - r.left) / s, (cy - r.top) / s)
  }, [])

  useImperativeHandle(ref, () => ({
    cellAt: (x, y) => {
      const b = boxRef.current?.getBoundingClientRect()
      if (!b || x < b.left || x > b.right || y < b.top || y > b.bottom) return null
      return cellAtClient(x, y)
    },
    showDrop: (size, x, y) => {
      if (!size) { setDropGhost(null); return }
      const b = boxRef.current?.getBoundingClientRect()
      const c = b && x >= b.left && x <= b.right && y >= b.top && y <= b.bottom ? cellAtClient(x, y) : null
      if (!c) { setDropGhost(null); return }
      const cols = latest.current.layout === 'wide' ? 24 : 8
      setDropGhost({ x: Math.min(c.x, cols - size.w + 1), y: c.y, w: size.w, h: size.h })
    },
    focusWidget: id => { setSelId(id); window.setTimeout(() => boxRef.current?.querySelector<HTMLElement>(`[data-wid="${CSS.escape(id)}"]`)?.focus(), 0) },
  }), [cellAtClient, setSelId])

  // ── Selection ──
  const widgetById = (id: string | null): WidgetDef | undefined => (id ? placed.find(p => p.widget.id === id)?.widget : undefined)
  const selected = widgetById(selId)
  useEffect(() => { if (selId && !widgetById(selId) && !draft) setSelId(null) })
  // A thing chosen elsewhere (the command palette, the drawer) selects its widget here.
  useEffect(() => {
    const t = ws.selected
    if (t.kind !== 'board' && t.kind !== 'place' && t.kind !== 'value') return
    const hit = latest.current.placed.find(p => { const th = thingOf(latest.current.def, p.widget); return th !== null && th.kind === t.kind && th.id === t.id })
    if (hit && hit.widget.id !== selId) setSelId(hit.widget.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.selected])

  const editHost = useMemo<EditHost>(() => ({ attrs: placeAttrs(ws.selected.kind === 'place' ? ws.selected.id : '') }), [ws.selected])
  const boxOf = (el: HTMLElement): { left: number; right: number; top: number; bottom: number } => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom } }
  /** The frame a press lands on is the topmost; a smaller frame under the pointer (a pile drawn over a bigger box) is the one meant. */
  const smallestFrameAt = (e: ReactPointerEvent<HTMLElement>): string | null =>
    smallestAt(Array.from(e.currentTarget.parentElement?.querySelectorAll<HTMLElement>(':scope > .dz-gr-frame') ?? [], f => ({ id: f.dataset.wid ?? '', ...boxOf(f) })), e.clientX, e.clientY)
  /** What the preview marked (a place, a piece) that is drawn under the pointer inside a widget: the smallest one when they nest. */
  const markedAt = (sel: string, key: 'dzPlace' | 'dzPiece', cx: number, cy: number): string | null =>
    smallestAt(Array.from(stageRef.current?.querySelectorAll<HTMLElement>(sel) ?? [], el => ({ id: el.dataset[key] ?? '', ...boxOf(el) })), cx, cy)
  /** A player's own place sits inside the You panel; a card or token sits inside its place's box. */
  const placeAt = (cx: number, cy: number): string | null => markedAt('[data-dz-place]', 'dzPlace', cx, cy)

  /** A place was just chosen inside a widget: the widget's own focus must not select the widget over it. */
  const chosePlace = useRef(false)
  const select = (w: WidgetDef): void => {
    setSelId(w.id)
    const t = thingOf(def, w)
    // With the details docked beside the canvas they follow the click; on a narrow screen they open from Edit only.
    if (docked && ws.drawer.open) { if (t) ws.select(t); else if (ws.selected.kind !== 'game') ws.select(GAME) }
  }

  useEffect(() => { setDetails(null) }, [selId, layout])
  const say = (msg: string): void => { setSaid(''); window.setTimeout(() => setSaid(msg), 30) }

  // ── Commit what is being dragged, as one undo step ──
  const commitDraft = (label: string): boolean => {
    const d = draftRef.current
    setDraft(null)
    if (!d || d.ops.length === 0) return false
    return ws.commit(label, cur => {
      const r = runOps(cur, d.ops)
      return r.ok ? { def: r.def, message: r.message } : null
    })
  }
  const nameOfWidget = (w: WidgetDef): string => widgetName(shownDef, w)

  // ── Pointer: move and resize ──
  const begin = (e: ReactPointerEvent<HTMLElement>, w: WidgetDef, rect: WidgetRect, mode: 'move' | Handle): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // A place of a player's own, drawn inside the You (or a player's) panel, is chosen by clicking it; the panel by its edge.
    const inside = w.type === 'me' || w.type === 'players' ? placeAt(e.clientX, e.clientY) : null
    if (inside) { setSelId(null); ws.select({ kind: 'place', id: inside }); chosePlace.current = true; window.setTimeout(() => { chosePlace.current = false }, 300); return }
    select(w)
    // A piece (a card, a token) clicked on the table is chosen: its own panel opens, and the box it sits in is still the one that moves.
    const card = markedAt('[data-dz-piece]', 'dzPiece', e.clientX, e.clientY)
    const kind = card ? pieceTypeOfCard(def, card, preview.good?.players ?? def.meta.minPlayers) : null
    if (kind) { ws.select({ kind: 'piece', id: kind }); chosePlace.current = true; window.setTimeout(() => { chosePlace.current = false }, 300) }
    if (readOnly) return
    const L = latest.current
    const p0 = cellAtClient(e.clientX, e.clientY)
    if (!p0) return
    const off = { x: p0.x - rect.x, y: p0.y - rect.y }
    const touch = e.pointerType === 'touch'
    const x0 = e.clientX
    const y0 = e.clientY
    let active = false
    let timer = 0
    const blockScroll = (ev: TouchEvent): void => { if (ev.cancelable) ev.preventDefault() }
    const activate = (): void => {
      active = true
      setGesture(true)
      if (touch) window.addEventListener('touchmove', blockScroll, { passive: false })
    }
    const stop = (): void => {
      window.clearTimeout(timer)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('touchmove', blockScroll)
      setGesture(false)
    }
    function move(ev: PointerEvent): void {
      if (!active) {
        const dist = Math.hypot(ev.clientX - x0, ev.clientY - y0)
        if (touch) { if (dist > 10) stop(); return }
        if (dist < 4) return
        activate()
      }
      const p = cellAtClient(ev.clientX, ev.clientY)
      if (!p) return
      const op: Op = mode === 'move'
        ? d => G.move(d, w.id, L.layout, { x: p.x - off.x, y: p.y - off.y })
        : d => G.resize(d, w.id, L.layout, resizedBy(mode, rect, p))
      const r = op(L.def)
      if (r.ok) setDraft({ def: r.def, ops: [op], id: w.id, pushed: r.pushed, message: r.message })
      else if (r.reason === 'unchanged') setDraft(null)
      else say(r.message)
    }
    function up(): void {
      const was = active
      stop()
      if (was && !commitDraft(`${mode === 'move' ? 'Move' : 'Resize'} ${nameOfWidget(w)}`)) setDraft(null)
    }
    function cancel(): void { stop(); setDraft(null) }
    function key(ev: KeyboardEvent): void { if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); cancel(); say('Cancelled. Nothing changed.') } }
    if (touch) timer = window.setTimeout(activate, HOLD_MS)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key, true)
  }

  // ── Keyboard ──
  const focusFrame = (id: string): void => { window.setTimeout(() => boxRef.current?.querySelector<HTMLElement>(`[data-wid="${CSS.escape(id)}"]`)?.focus(), 0) }
  const pendingFocus = useRef<number | null>(null)
  useEffect(() => {
    if (pendingFocus.current === null) return
    const items = [...placed].sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x)
    const target = items[Math.min(pendingFocus.current, items.length - 1)]
    pendingFocus.current = null
    if (target) { setSelId(target.widget.id); focusFrame(target.widget.id) } else boxRef.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placed])

  const ARROWS: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>, w: WidgetDef): void => {
    if ((e.target as HTMLElement) !== e.currentTarget) return
    const dir = ARROWS[e.key]
    if (grabbed === w.id) {
      const base = draftRef.current?.def ?? def
      if (dir) {
        e.preventDefault(); e.stopPropagation()
        const op: Op = e.shiftKey
          ? d => G.nudgeSize(d, w.id, layout, dir === 'right' ? 1 : dir === 'left' ? -1 : 0, dir === 'down' ? 1 : dir === 'up' ? -1 : 0)
          : d => G.nudge(d, w.id, layout, dir, e.ctrlKey || e.metaKey ? 4 : 1)
        const r = op(base)
        if (!r.ok) { say(r.message); return }
        const ops = [...(draftRef.current?.ops ?? []), op]
        setDraft({ def: r.def, ops, id: w.id, pushed: r.pushed, message: r.message })
        say(r.message)
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault(); e.stopPropagation()
        setGrabbed(null)
        const d = draftRef.current
        if (!d || d.ops.length === 0) say('Dropped. Nothing changed.')
        else commitDraft(`Move ${nameOfWidget(w)}`)
      } else if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation()
        setGrabbed(null); setDraft(null); say('Cancelled. Nothing changed.')
      } else if (e.key === 'Tab') { setGrabbed(null); setDraft(null) }
      return
    }
    if (dir) {
      e.preventDefault(); e.stopPropagation()
      const next = neighbour(placed.map(p => ({ id: p.widget.id, rect: p.rect })), w.id, dir)
      if (next) { const nw = widgetById(next); if (nw) { select(nw); focusFrame(next) } }
      return
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); e.stopPropagation()
      if (readOnly) { say('This game is view only.'); return }
      setGrabbed(w.id)
      setDraft({ def, ops: [], id: w.id, pushed: [], message: '' })
      say(`Picked up ${nameOfWidget(w)}. Arrow keys move it, Shift with arrows resizes, Enter drops it, Escape cancels.`)
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault(); e.stopPropagation()
      if (!readOnly) remove(w)
    }
  }

  // ── Toolbar actions ──
  const run = (label: string, op: Op): boolean => ws.commit(label, d => { const r = op(d); return r.ok ? { def: r.def, message: r.message } : null })
  const remove = (w: WidgetDef): void => {
    const t = thingOf(def, w)
    const at = [...placed].sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x).findIndex(p => p.widget.id === w.id)
    pendingFocus.current = Math.max(0, at)
    const kind = THING_KIND[w.type]
    if (t && kind) ws.requestDelete(t, { fromTable: true })
    else run(`Delete ${nameOfWidget(w)}`, d => G.deleteWidget(d, w.id))
    setSelId(null)
  }
  const edit = (w: WidgetDef): void => {
    if (w.type === 'board' && w.of) { onEditBoard(w.of); return }
    const t = thingOf(def, w)
    if (t) { ws.select(t); return }
    setDetails(w.id)
  }
  const countOf = (w: WidgetDef): boolean => (w.type === 'board' ? (def.boards ?? []).find(b => b.id === w.of)?.display : def.zones.find(z => z.id === w.of)?.display) === 'count'
  const sharedThing = (w: WidgetDef): boolean => (w.type === 'board' && thingOf(def, w) !== null && !(def.boards ?? []).some(b => b.id === w.of && b.scope === 'player')) || (w.type === 'zone' && def.zones.some(z => z.id === w.of && z.scope === 'shared'))

  const buttonsFor = (w: WidgetDef): ToolButton[] => {
    const name = nameOfWidget(w)
    if (isMissing(def, w)) return [{ id: 'delete', label: 'Delete', title: `Delete ${name}`, danger: true, disabled: readOnly, run: () => remove(w) }]
    const out: ToolButton[] = [{ id: 'edit', label: 'Edit', title: w.type === 'board' ? 'Paint the board and set up pieces' : 'Edit', run: () => edit(w) }]
    if (sharedThing(w)) {
      out.push({ id: 'count', label: 'Count', title: 'Show only how many are here', pressed: countOf(w), disabled: readOnly, run: () => run(`Count for ${name}`, d => G.setCount(d, w.id, !countOf(w))) })
    }
    const offOk = layout === 'phone' || thingOf(def, w) !== null
    if (offOk) {
      out.push({
        id: 'off', label: layout === 'phone' ? 'Hide' : 'Off', disabled: readOnly,
        title: layout === 'phone' ? 'Hide it on the phone layout' : 'Take it off the table (it goes to the Box)',
        run: () => {
          const at = [...placed].sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x).findIndex(p => p.widget.id === w.id)
          pendingFocus.current = Math.max(0, at)
          setSelId(null)
          run(`${layout === 'phone' ? 'Hide' : 'Take off'} ${name}`, d => G.takeOff(d, w.id, layout))
        },
      })
    }
    out.push({ id: 'delete', label: 'Delete', title: `Delete ${name}`, danger: true, disabled: readOnly, run: () => remove(w) })
    return out
  }

  // ── Pictures dropped from the desktop ──
  const onFileOver = (e: React.DragEvent<HTMLDivElement>): void => {
    if (readOnly || !Array.from(e.dataTransfer.types).includes('Files')) return
    e.preventDefault(); setFileOver(true)
  }
  const onFileDrop = (e: React.DragEvent<HTMLDivElement>): void => {
    if (e.dataTransfer.files.length === 0) return
    e.preventDefault(); setFileOver(false)
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-wid]')?.dataset.wid
    const w = id ? placed.find(p => p.widget.id === id)?.widget : undefined
    const t = w ? thingOf(def, w) : null
    ws.dropFiles(Array.from(e.dataTransfer.files), t && t.kind === 'board' ? t : null)
  }

  // ── Drawing ──
  const showGrid = gesture || grabbed !== null || dropGhost !== null
  const frameOf = (r: WidgetRect) => (useGeo ? rectToPx(useGeo, scale, r) : { left: 0, top: 0, width: 0, height: 0 })
  /** The details popover sits under the widget (or over its top when it fills the view), kept inside the canvas. */
  const popStyle = (r: WidgetRect): React.CSSProperties => {
    const px = frameOf(r)
    const left = Math.max(0, Math.min(px.left, Math.max(0, sizeW - 320)))
    const under = px.top + px.height + 24
    return under + 260 <= sizeH ? { left, top: under } : { left, top: Math.max(0, Math.min(px.top + 8, sizeH - 260)) }
  }
  const selectsOf = (w: WidgetDef): ToolSelect[] => {
    const out: ToolSelect[] = []
    const per = (w.type === 'zone' && def.zones.some(z => z.id === w.of && z.scope === 'player')) || (w.type === 'board' && (def.boards ?? []).some(b => b.id === w.of && b.scope === 'player')) || (w.type === 'value' && def.vars.some(v => v.id === w.of && v.scope === 'player'))
    if (per) out.push({ word: 'Whose', title: 'whose to show', value: w.seat ?? 'me', options: [['me', 'Mine'], ['others', 'Others'], ['all', 'All']], disabled: readOnly, set: seat => { run(`Show ${seat === 'me' ? 'mine' : seat === 'others' ? 'the others\u2019' : 'everyone\u2019s'} ${nameOfWidget(w)}`, d => G.setProps(d, w.id, { seat: seat as WidgetSeat })) } })
    const zone = w.type === 'zone' ? def.zones.find(z => z.id === w.of) : undefined
    if (zone) {
      const seen = zone.visibility ?? 'public'
      out.push({
        word: 'Seen by', title: 'who sees its pieces', value: seen, disabled: readOnly,
        options: [['public', 'All'], ...(zone.scope === 'player' || seen === 'owner' ? [['owner', 'Owner'] as [string, string]] : []), ['top', 'Top only'], ['hidden', 'None']],
        set: v => { ws.commit(`${nameOfWidget(w)} is seen by ${v === 'public' ? 'all' : v === 'owner' ? 'its owner' : v === 'top' ? 'the top piece only' : 'nobody'}`, d => ({ def: setSeen(d, zone.id, v as ZoneVisibility), message: '' })) },
      })
    }
    return out
  }
  const stageStyle = { width: stageW, transform: `scale(${scale})` } as React.CSSProperties
  const order = [...placed].sort((a, b) => (a.widget.layer === 'back' ? 0 : a.widget.layer === 'front' ? 2 : 1) - (b.widget.layer === 'back' ? 0 : b.widget.layer === 'front' ? 2 : 1) || a.rect.y - b.rect.y || a.rect.x - b.rect.x)
  const tabStopId = selected ? selected.id : [...placed].sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x)[0]?.widget.id
  const problemOf = (w: WidgetDef): string | null => {
    const t = thingOf(def, w)
    const list = t ? ws.problems.get(thingKey(t)) ?? [] : []
    if (list.length === 0) return null
    return list.some(p => p.severity === 'error') ? 'Problem' : 'Warning'
  }
  const detailsWidget = details ? widgetById(details) : undefined
  const toolbar = selected && !gesture && grabbed === null ? (
    <WidgetToolbar
      name={nameOfWidget(selected)} buttons={buttonsFor(selected)} selects={selectsOf(selected)} pinned={pinned}
      frame={frameOf(placed.find(p => p.widget.id === selected.id)?.rect ?? { x: 1, y: 1, w: 1, h: 1 })}
      canvas={{ width: sizeW, height: sizeH }} view={sight}
      onEscape={() => focusFrame(selected.id)}
    />
  ) : null

  return (
    <section className="dz-gr-canvas" aria-label="The table">
      {preview.loading && <span className="dz-loading-chip dz-gr-chip-updating" role="status">Updating{'\u2026'}</span>}
      {!blank && (preview.stale || (preview.message && preview.good)) && (
        <div className="dz-stale" role="status">
          <span aria-hidden="true">{'\u25B2'} </span>
          <strong>{preview.offline ? 'No connection \u2014 retrying' : 'Showing the last working version.'}</strong>{' '}
          {preview.offline ? null : preview.stale ? <FirstProblem def={def} diags={diagnostics} commit={ws.commit} readOnly={readOnly} onOpen={onShowProblems} /> : preview.message}
        </div>
      )}
      {blank && (
        <div className="dz-stale" role="alert">
          <span aria-hidden="true">{'\u25B2'} </span>
          <strong>{preview.offline ? 'No connection \u2014 retrying' : 'Not playable yet.'}</strong>{' '}
          {!preview.offline && <FirstProblem def={def} diags={diagnostics} commit={ws.commit} readOnly={readOnly} onOpen={onShowProblems} />}
        </div>
      )}
      <p className="sr-only" role="status" aria-live="polite">{said}</p>
      <p className="sr-only" id="dz-gr-keys">{readOnly ? 'Arrow keys go to the next widget.' : 'Arrow keys go to the next widget. Enter picks it up to move or resize. Delete removes it.'}</p>
      <div
        ref={boxRef} className="dz-gr-scroller" data-files={fileOver ? 'true' : undefined} tabIndex={-1}
        onDragOver={onFileOver} onDragLeave={() => setFileOver(false)} onDrop={onFileDrop}
        onPointerDown={e => { if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('dz-gr-over')) { setSelId(null); setDetails(null); if (docked && ws.drawer.open && ws.selected.kind !== 'game') ws.select(GAME) } }}
      >
        {view || blank ? (
          <div ref={sizeRef} className="dz-gr-size" style={{ width: sizeW, height: sizeH }} data-layout={layout} data-blank={blank ? 'true' : undefined}>
            {view && (
              <div ref={stageRef} className="dz-gr-stage" style={stageStyle} data-dimmed={gesture || grabbed ? 'true' : undefined}
                {...({ inert: '' } as Record<string, string>)} aria-hidden="true">
                <EditHostContext.Provider value={editHost}>
                  <CustomGame state={view} players={[]} myPlayerId={seatPlayerId(Math.min(seat, Math.max(0, players - 1)))} roomId="workshop-preview" dispatch={NOOP} embedded />
                </EditHostContext.Provider>
              </div>
            )}
            {useGeo && (
              <div className="dz-gr-over" data-grid={showGrid ? 'true' : undefined} style={showGrid ? {
                backgroundSize: `${useGeo.cw * scale}px ${useGeo.rh * scale}px`,
                backgroundPosition: `${useGeo.ox * scale}px ${useGeo.oy * scale}px`,
              } : undefined}>
                {order.map(p => {
                  const w = p.widget
                  const nm = nameOfWidget(w)
                  const isSel = selId === w.id
                  const isMoving = draft?.id === w.id
                  return (
                    <WidgetFrame
                      key={w.id} id={w.id} type={w.type} name={nm} box={frameOf(p.rect)} blank={blank}
                      label={`${nm}, column ${p.rect.x}, row ${p.rect.y}, ${p.rect.w} by ${p.rect.h}${isMissing(def, w) ? ', missing' : ''}${(() => { const pr = problemOf(w); return pr ? `, ${pr.toLowerCase()}` : '' })()}`}
                      describedBy="dz-gr-keys"
                      selected={isSel} grabbed={grabbed === w.id} moving={isMoving && gesture} pushed={!!draft?.pushed.includes(w.id)}
                      missing={isMissing(def, w)} layer={w.layer} tabStop={tabStopId === w.id} problem={problemOf(w)}
                      focusKey={(() => { const t = thingOf(def, w); return t ? thingKey(t) : undefined })()}
                      onPointerDown={e => { const q = smallestFrameAt(e); const hit = q ? order.find(o => o.widget.id === q) : undefined; begin(e, hit?.widget ?? w, hit?.rect ?? p.rect, 'move') }}
                      onHandleDown={(e, h) => begin(e, w, p.rect, h)}
                      onKeyDown={e => onKey(e, w)}
                      onFocus={() => { if (selId !== w.id && !chosePlace.current) select(w) }}
                      onBlur={() => { if (grabbed === w.id) { setGrabbed(null); setDraft(null) } }}
                      onDoubleClick={() => { if (!readOnly && !isMissing(def, w)) edit(w) }}
                    />
                  )
                })}
                {dropGhost && <div className="dz-gr-drop" style={frameOf(dropGhost)}><span>Here</span></div>}
                {!pinned && toolbar}
                {detailsWidget && !gesture && (
                  <WidgetDetails
                    def={def} widget={detailsWidget} name={nameOfWidget(detailsWidget)} readOnly={readOnly}
                    style={popStyle(placed.find(p => p.widget.id === detailsWidget.id)?.rect ?? { x: 1, y: 1, w: 1, h: 1 })}
                    apply={(props, label) => { run(label, d => G.setProps(d, detailsWidget.id, props)) }}
                    onClose={() => { setDetails(null); focusFrame(detailsWidget.id) }}
                  />
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="dz-table-empty" role="status" aria-busy="true">Setting out the table{'\u2026'}</p>
        )}
      </div>
      {pinned && toolbar}
    </section>
  )
})
