import { CSSProperties, KeyboardEvent, PointerEvent, useEffect, useLayoutEffect, useId, useMemo, useRef, useState } from 'react'
import type { BoardDef, BoardGenerator } from '../../../../engine/types'
import { readableOn, validHex } from '../../../../games/custom/theme'
import { useMediaQuery } from '../../ui'
import { Brush, ERASE_BRUSH, EditSpace, neighbour, paintBoard, rectIds, resized, resolveSpaces, sameGenerator } from './tools'
import './boardEdit.css'

const PALETTE_NAMES = new Set(['red', 'blue', 'green', 'gold', 'dark', 'plain', 'gray'])
const MAX_CELL = 120
const HANDLE_PAD = 20
const DEFAULT_LABEL = /^(row \d+, column \d+|step \d+|space \d+|corner \d+, \d+|side between .*)$/i

/** Fill and ring colours for a space: a palette name is styled in CSS, a hex colour in line. */
function fillOf(color: string | null): { data: string | undefined; vars: Record<string, string> } {
  if (!color) return { data: undefined, vars: {} }
  const hex = validHex(color)
  if (hex) return { data: 'hex', vars: { '--be-fill': hex, '--be-ring': readableOn(hex), '--be-text': readableOn(hex) } }
  return { data: PALETTE_NAMES.has(color) ? color : 'plain', vars: {} }
}

/** Units across the board: what one space is measured in, for sizing the frame and the drag handle. */
function unitsAcross(g: BoardGenerator | undefined): number | null {
  if (!g) return null
  if (g.kind === 'grid') return Math.max(1, g.cols)
  if (g.kind === 'hex') return Math.max(1, g.cols) + 0.5
  return Math.max(1, Math.min(10, g.count))
}

/** A piece drawn on a space while setting up the start. `seat` picks its colour (null: a shared piece). */
export interface CellToken { key: string; text: string; title: string; seat: number | null; ghost?: boolean }

interface Props {
  board: BoardDef
  brush: Brush
  /** 'paint' (the default) paints spaces; 'place' puts pieces on them, so a stroke is only drawn as picked and nothing is painted. */
  mode?: 'paint' | 'place'
  /** Pieces to draw on each space (place mode). */
  tokens?: Map<string, CellToken[]>
  readOnly: boolean
  /** Spaces picked with the keyboard (Shift and arrows, or Ctrl+A). */
  selection: string[]
  setSelection: (ids: string[]) => void
  /** Paint these spaces (one undo step). `with` replaces the chosen brush. */
  onPaint: (ids: string[], brush?: Brush) => void
  onRename: (id: string, label: string) => void
  onResize: (g: BoardGenerator) => void
}

interface Stroke { ids: string[]; anchor: string; rect: boolean }
interface ResizeStart { x: number; y: number; cell: number; gen: BoardGenerator }

/**
 * The board drawn locally from its generator and override entries, so painting and resizing show at once (the server
 * preview catches up when the editing stops). One drag is one stroke and one undo step. Cells are buttons with a roving
 * cursor: arrows move it, Space or Enter paints, Shift and arrows pick a box, Ctrl+A picks all, Delete clears paint, F2 renames.
 */
export function BoardEditLayer({ board, brush, mode = 'paint', tokens, readOnly, selection, setSelection, onPaint, onRename, onResize }: Props) {
  const coarse = useMediaQuery('(pointer: coarse)')
  const phone = useMediaQuery('(max-width: 699px)')
  const helpId = useId()
  const stageRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const [avail, setAvail] = useState({ w: 0, h: 0 })
  const [cursor, setCursor] = useState<string | null>(null)
  const [anchor, setAnchor] = useState<string | null>(null)
  const [stroke, setStroke] = useState<Stroke | null>(null)
  const strokeRef = useRef<Stroke | null>(null)
  const [draft, setDraft] = useState<BoardGenerator | null>(null)
  const [frozen, setFrozen] = useState<number | null>(null)
  const resizeStart = useRef<ResizeStart | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null)
  const renameDone = useRef(false)
  const renameOpen = useRef(false)

  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el) return undefined
    const measure = (): void => {
      const cs = getComputedStyle(el)
      const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
      setAvail(a => (a.w === w && a.h === h ? a : { w, h }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // What is drawn: the board as it will be once the resize in progress and the stroke in progress are done.
  const shown = useMemo<BoardDef>(() => {
    let b = board
    if (draft) b = { ...b, generate: draft }
    if (mode === 'paint' && stroke && stroke.ids.length > 0) b = paintBoard(b, stroke.ids, brush)
    return b
  }, [board, draft, stroke, brush, mode])
  const resolved = useMemo(() => resolveSpaces(shown), [shown])
  const { preview, aspect } = resolved
  // Painting reaches the cells (holes too, so they can be painted back); setting up also reaches the corners and sides, but not holes.
  const spaces = useMemo(() => (mode === 'place' ? [...resolved.spaces.filter(s => !s.off), ...resolved.extras] : resolved.spaces), [resolved, mode])
  const byId = useMemo(() => new Map(spaces.map(s => [s.id, s])), [spaces])
  const selected = useMemo(() => new Set(selection), [selection])

  const units = unitsAcross(shown.generate)
  // With corners to set pieces on, a cell is drawn bigger so its corners are not on top of each other; the stage scrolls.
  const minCell = (coarse ? 44 : 28) + (mode === 'place' && resolved.extras.length > 0 ? 28 : 0)
  const fitCell = units && avail.w > 0 && avail.h > 0 ? Math.min(MAX_CELL, Math.max(minCell, Math.min(avail.w / units, (avail.h * aspect) / units))) : 0
  const cell = frozen ?? fitCell
  const frameW = units ? Math.round(cell * units) : Math.round(Math.max(0, Math.min(avail.w, avail.h * aspect)))
  const frameH = Math.round(frameW / aspect)

  const at = cursor !== null && byId.has(cursor) ? cursor : spaces[0]?.id ?? null
  const focusCell = (id: string): void => {
    window.requestAnimationFrame(() => !renameOpen.current && frameRef.current?.querySelector<HTMLElement>(`[data-be-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: false }))
  }
  const move = (id: string): void => { setCursor(id); focusCell(id) }

  // ── Painting with a pointer ────────────────────────────────────────────────
  const cellAt = (x: number, y: number): string | null => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-be-id]')?.dataset.beId ?? null
  function setStrokeBoth(s: Stroke | null): void { strokeRef.current = s; setStroke(s) }
  function onDown(e: PointerEvent<HTMLDivElement>): void {
    if (readOnly || e.button !== 0 || (e.target as HTMLElement).closest('.dz-be-name, .dz-be-handle')) return
    const id = cellAt(e.clientX, e.clientY)
    if (!id) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setSelection([]); setAnchor(null)
    setCursor(id)
    setStrokeBoth({ ids: [id], anchor: id, rect: e.shiftKey })
    frameRef.current?.querySelector<HTMLElement>(`[data-be-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true })
  }
  function onMove(e: PointerEvent<HTMLDivElement>): void {
    const s = strokeRef.current
    if (!s) return
    const id = cellAt(e.clientX, e.clientY)
    if (!id) return
    if (s.rect) {
      const a = byId.get(s.anchor)
      const b = byId.get(id)
      if (a && b) setStrokeBoth({ ...s, ids: rectIds(spaces, a, b) })
    } else if (!s.ids.includes(id)) setStrokeBoth({ ...s, ids: [...s.ids, id] })
  }
  function onUp(): void {
    const s = strokeRef.current
    setStrokeBoth(null)
    if (s && s.ids.length > 0) onPaint(s.ids)
  }
  function onCancel(): void { setStrokeBoth(null) }

  // ── Keyboard ───────────────────────────────────────────────────────────────
  function startRename(id: string): void {
    const s = byId.get(id)
    if (!s || readOnly || mode === 'place') return
    renameDone.current = false
    renameOpen.current = true
    setRenaming({ id, text: s.plainLabel ? '' : s.label })
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>): void {
    if ((e.target as HTMLElement).closest('.dz-be-name')) return
    const here = at ? byId.get(at) : undefined
    const stop = (): void => { e.preventDefault(); e.stopPropagation() }
    const arrow = e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowRight' ? 'right' : e.key === 'ArrowUp' ? 'up' : e.key === 'ArrowDown' ? 'down' : null
    if (arrow && here && !e.altKey && !e.ctrlKey && !e.metaKey) {
      stop()
      const to = neighbour(spaces, here, arrow, aspect)
      if (!to) return
      if (e.shiftKey) {
        const a = byId.get(anchor ?? here.id) ?? here
        setAnchor(a.id)
        setSelection(rectIds(spaces, a, to))
      } else { setAnchor(null); setSelection([]) }
      move(to.id)
    } else if ((e.key === ' ' || e.key === 'Enter') && here) {
      stop()
      if (readOnly) return
      onPaint(selection.length > 0 ? selection : [here.id])
      setSelection([]); setAnchor(null)
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && here) {
      stop()
      if (!readOnly) { onPaint(selection.length > 0 ? selection : [here.id], ERASE_BRUSH); setSelection([]); setAnchor(null) }
    } else if (e.key === 'F2' && here) { stop(); startRename(here.id) }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { stop(); setSelection(spaces.map(s => s.id)) }
    else if (e.key === 'Home' && spaces.length > 0) { stop(); move(spaces[0].id) }
    else if (e.key === 'End' && spaces.length > 0) { stop(); move(spaces[spaces.length - 1].id) }
    else if (e.key === 'Escape' && (selection.length > 0 || anchor !== null)) { stop(); setSelection([]); setAnchor(null) }
  }

  // ── Renaming ───────────────────────────────────────────────────────────────
  function finishRename(save: boolean): void {
    if (renameDone.current || !renaming) return
    renameDone.current = true
    renameOpen.current = false
    const r = renaming
    setRenaming(null)
    if (save) onRename(r.id, r.text)
    focusCell(r.id)
  }

  // ── Resizing with the handle ───────────────────────────────────────────────
  function handleDown(e: PointerEvent<HTMLButtonElement>): void {
    const g = board.generate
    if (readOnly || !g || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    resizeStart.current = { x: e.clientX, y: e.clientY, cell: cell || 40, gen: g }
    setFrozen(cell || 40)
    setDraft(g)
  }
  function handleMove(e: PointerEvent<HTMLButtonElement>): void {
    const s = resizeStart.current
    if (!s) return
    const dx = (e.clientX - s.x) / s.cell
    const dy = (e.clientY - s.y) / s.cell
    const g = s.gen
    let next: BoardGenerator
    if (g.kind === 'track') {
      const perRow0 = g.perRow ?? Math.min(10, Math.max(1, g.count))
      const rows0 = Math.ceil(g.count / perRow0)
      const perRow = Math.max(1, Math.round(perRow0 + dx))
      const rows = Math.max(1, Math.round(rows0 + dy))
      next = resized(g, { count: rows === 1 ? perRow : perRow * rows, perRow })
    } else {
      next = resized(g, { cols: g.cols + Math.round(dx), rows: g.rows + Math.round(dy / (g.kind === 'hex' ? 0.866 : 1)) })
    }
    setDraft(d => (d && sameGenerator(d, next) ? d : next))
  }
  function handleUp(): void {
    const s = resizeStart.current
    resizeStart.current = null
    const d = draft
    setFrozen(null); setDraft(null)
    if (s && d && !sameGenerator(d, s.gen)) onResize(d)
  }

  // A cancelled gesture must not leave a stroke behind when the tool is closed.
  useEffect(() => () => { strokeRef.current = null }, [])

  const tooBig = preview.skipped
  const gen = board.generate
  const total = resolved.spaces.filter(s => !s.off).length
  const frameStyle: CSSProperties = { width: frameW || undefined, height: frameH || undefined }
  const rename = renaming ? byId.get(renaming.id) : undefined
  const inputW = 128
  const inputLeft = rename ? Math.max(0, Math.min(frameW - inputW, (rename.x / 100) * frameW - inputW / 2)) : 0

  return (
    <div className="dz-be-stage" ref={stageRef} style={{ padding: phone ? 'var(--space-2)' : `var(--space-4) ${HANDLE_PAD + 8}px ${HANDLE_PAD + 8}px var(--space-4)` }}>
      {tooBig ? (
        <p className="dz-be-note" role="status">Too many spaces to paint here</p>
      ) : total === 0 ? (
        <p className="dz-be-note" role="status">No spaces</p>
      ) : (
        <div
          ref={frameRef}
          className="dz-be-frame"
          style={frameStyle}
          role="group"
          aria-label={`${board.label || board.id}: ${total} spaces`}
          aria-describedby={helpId}
          data-painting={stroke ? 'true' : undefined}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
          onKeyDown={onKey}
          onDoubleClick={e => { const id = cellAt(e.clientX, e.clientY); if (id) startRename(id) }}
        >
          <span id={helpId} className="sr-only">{`Arrows move, Space ${mode === 'place' ? 'puts the piece here' : 'paints'}, Shift and arrows pick a box, Delete ${mode === 'place' ? 'takes pieces off' : 'clears paint, F2 renames'}`}</span>
          {resolved.extras.some(x => x.type === 'side') && (
            <svg className="dz-be-links dz-be-sides" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {resolved.extras.filter(x => x.type === 'side' && x.ends).map(x => {
                const a = resolved.extras.find(c => c.id === x.ends?.[0])
                const c = resolved.extras.find(k => k.id === x.ends?.[1])
                return a && c ? <line key={x.id} x1={a.x} y1={a.y} x2={c.x} y2={c.y} /> : null
              })}
            </svg>
          )}
          {(shown.links ?? []).length > 0 && (
            <svg className="dz-be-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {(shown.links ?? []).map((l, i) => {
                const a = byId.get(l.from)
                const c = byId.get(l.to)
                return a && c ? <line key={l.id ?? `${l.from}-${l.to}-${i}`} x1={a.x} y1={a.y} x2={c.x} y2={c.y} /> : null
              })}
            </svg>
          )}
          {spaces.map(s => <Cell key={s.id} s={s} cursor={s.id === at} picked={selected.has(s.id) || (stroke?.ids.includes(s.id) ?? false)} tokens={tokens?.get(s.id)} />)}
          {mode !== 'place' && resolved.extras.filter(x => x.type === 'corner').map(x => <span key={x.id} className="dz-be-dot-corner" style={{ left: `${x.x}%`, top: `${x.y}%` }} aria-hidden="true" />)}
          {rename && renaming && (
            <input
              className="dz-be-name" style={{ left: inputLeft, top: `calc(${rename.y}% - 18px)`, width: inputW }}
              aria-label={`Name for ${rename.label}`} value={renaming.text} maxLength={40} autoFocus
              placeholder={rename.plainLabel ? rename.label : ''}
              onChange={e => setRenaming({ id: renaming.id, text: e.target.value })}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); finishRename(true) }
                else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finishRename(false) }
                else e.stopPropagation()
              }}
              onBlur={() => finishRename(true)}
              onPointerDown={e => e.stopPropagation()}
            />
          )}
          {!readOnly && gen && !phone && mode === 'paint' && (
            <button type="button" className="dz-be-handle" tabIndex={-1} aria-hidden="true" onPointerDown={handleDown} onPointerMove={handleMove} onPointerUp={handleUp} onPointerCancel={handleUp} />
          )}
        </div>
      )}
    </div>
  )
}

function Cell({ s, cursor, picked, tokens }: { s: EditSpace; cursor: boolean; picked: boolean; tokens?: CellToken[] }) {
  const f = fillOf(s.color)
  const off = s.off || s.outline === 'none'
  const style = (s.type === 'cell' ? { left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%`, ...f.vars } : { left: `${s.x}%`, top: `${s.y}%` }) as CSSProperties
  const parts = [s.label, s.kind ? s.kind : '', s.color && !s.kind ? s.color : '', off ? 'off' : '', ...(tokens ?? []).map(t => t.title), picked ? 'selected' : ''].filter(Boolean)
  return (
    <button
      type="button" className="dz-be-cell" style={style} tabIndex={cursor ? 0 : -1}
      data-be-id={s.id} data-outline={s.type === 'cell' ? s.outline : 'point'} data-type={s.type === 'cell' ? undefined : s.type} data-off={s.off ? 'true' : undefined} data-c={f.data} data-cursor={cursor ? 'true' : undefined} data-picked={picked ? 'true' : undefined}
      aria-label={parts.join(', ')}
    >
      <span className="dz-be-shape" aria-hidden="true" />
      {s.type === 'cell' && !s.plainLabel && !DEFAULT_LABEL.test(s.label) && <span className="dz-be-label" aria-hidden="true">{s.label}</span>}
      {tokens && tokens.length > 0 && (
        <span className="dz-be-tokens" aria-hidden="true">
          {tokens.slice(0, 3).map(t => <span key={t.key} className="dz-be-token" data-seat={t.seat ?? 'x'} data-ghost={t.ghost ? 'true' : undefined}>{t.text}</span>)}
          {tokens.length > 3 && <span className="dz-be-token dz-be-more" data-seat="x">+{tokens.length - 2}</span>}
        </span>
      )}
    </button>
  )
}
