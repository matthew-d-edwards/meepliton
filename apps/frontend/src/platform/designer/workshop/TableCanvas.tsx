import { KeyboardEvent, MouseEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import CustomGame from '../../../games/custom/components/CustomGame'
import { EditHost, EditHostContext, EditKind } from '../../../games/custom/EditHostContext'
import type { CustomView } from '../../../engine/types'
import { DropData, planDrop } from './dnd'
import { menuTriggerProps, useWorkshop } from './ctx'
import { Thing, ThingKind, nameOf, pieceTypeOfCard, sameThing, thingKey } from './model'
import { seatPlayerId } from './previewApi'
import type { PreviewState } from './usePreview'
import { useMediaQuery } from '../ui'

const NOOP = (): void => undefined
const KINDS: ThingKind[] = ['place', 'board', 'space', 'piece', 'game', 'value', 'stage', 'action', 'rule', 'routine', 'calc', 'option', 'prompt']

function thingFromEl(el: Element | null): Thing | null {
  const host = el?.closest<HTMLElement>('[data-dz-tk]')
  if (!host) return null
  const kind = host.dataset.dzTk as ThingKind
  const id = host.dataset.dzTi ?? ''
  return KINDS.includes(kind) ? { kind, id } : null
}

function DropRect({ thing, rect }: { thing: Thing; rect: { left: number; top: number; width: number; height: number } }) {
  const ws = useWorkshop()
  const data: DropData = { type: 'thing', thing }
  const { setNodeRef, isOver } = useDroppable({ id: `drop:canvas:${thingKey(thing)}`, data })
  const valid = ws.dragging ? planDrop(ws.def, ws.dragging.data, data) !== null : false
  return (
    <div ref={setNodeRef} className={`dz-droprect ${valid ? 'dz-drop-valid' : 'dz-drop-invalid'}${isOver ? ' dz-drop-over' : ''}`} style={rect} aria-hidden="true">
      <span className="dz-droprect-label">{valid ? 'Drop here: ' : ''}{nameOf(ws.def, thing)}</span>
    </div>
  )
}

function DropLayer({ container }: { container: HTMLElement | null }) {
  const ws = useWorkshop()
  const root = useDroppable({ id: 'drop:canvas', data: { type: 'root', area: 'canvas' } satisfies DropData })
  const [rects, setRects] = useState<{ thing: Thing; rect: { left: number; top: number; width: number; height: number } }[]>([])
  useLayoutEffect(() => {
    if (!container || !ws.dragging) { setRects([]); return }
    const c = container.getBoundingClientRect()
    const seen = new Set<string>()
    const out: typeof rects = []
    container.querySelectorAll<HTMLElement>('[data-dz-tk="place"],[data-dz-tk="board"],[data-dz-tk="space"]').forEach(el => {
      const t = thingFromEl(el)
      if (!t) return
      const key = thingKey(t)
      const r = el.getBoundingClientRect()
      if (r.width < 4 || r.height < 4 || seen.has(`${key}:${Math.round(r.left)}:${Math.round(r.top)}`)) return
      seen.add(`${key}:${Math.round(r.left)}:${Math.round(r.top)}`)
      out.push({ thing: t, rect: { left: r.left - c.left + container.scrollLeft, top: r.top - c.top + container.scrollTop, width: r.width, height: r.height } })
    })
    setRects(out)
  }, [container, ws.dragging])
  if (!ws.dragging) return null
  return (
    <div className="dz-droplayer" aria-hidden="true">
      <div ref={root.setNodeRef} className={`dz-droprect dz-drop-root${root.isOver ? ' dz-drop-over' : ''}`} style={{ left: 0, top: 0, right: 0, bottom: 0 }}>
        <span className="dz-droprect-label">The table</span>
      </div>
      {rects.map((r, i) => <DropRect key={`${thingKey(r.thing)}:${i}`} thing={r.thing} rect={r.rect} />)}
    </div>
  )
}

/** How big the table is drawn: 'fit' fills the space (the whole table visible), a number is a zoom (scrolls inside the canvas). */
export type TableZoom = 'fit' | number
export const TABLE_ZOOMS: TableZoom[] = ['fit', 1, 1.25, 1.5, 2]
/** The renderer's own root is at most 1400px wide, so a wider stage would only add empty space. */
const MAX_STAGE_W = 1440
const MIN_FIT = 0.35

interface Props {
  preview: PreviewState
  seat: number
  zoom: TableZoom
  onFiles: (files: File[], target: Thing | null) => void
  onShowProblems: () => void
  problemCount: number
}

/**
 * The live table, drawn by the game's own renderer. The renderer lays itself out for a width, so it is given a "stage" of a
 * chosen width and the stage is scaled (a CSS transform) to fit the space. In 'fit' mode the scale is set by the height
 * (so the whole table shows), and the stage gets as much width as the scale leaves room for. A number zooms in and the
 * canvas scrolls inside itself. On a phone-width screen the renderer uses its one-column layout, so it is drawn at full
 * width and scrolls.
 */
export function TableCanvas({ preview, seat, zoom, onFiles, onShowProblems, problemCount }: Props) {
  const ws = useWorkshop()
  const boxRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const [fileOver, setFileOver] = useState<Thing | 'table' | null>(null)
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 })
  const [stageH, setStageH] = useState(0)
  const [stageW, setStageW] = useState(0)
  const tries = useRef(0)
  const phoneView = useMediaQuery('(max-width: 699px)')
  const players = preview.good?.players ?? 2
  const raw = preview.good?.views[String(seat)] ?? preview.good?.views['0'] ?? null
  const view: CustomView | null = useMemo(() => (raw ? { ...raw, legalActions: [], activePlayerIds: [] } : null), [raw])

  const host: EditHost = useMemo(() => ({
    attrs: (kind: EditKind, id: string) => {
      let t: Thing | null
      if (kind === 'piece') { const ty = pieceTypeOfCard(ws.def, id, players); t = ty ? { kind: 'piece', id: ty } : null }
      else t = { kind, id }
      if (!t) return undefined
      const probs = ws.problems.get(thingKey(t)) ?? []
      const errs = probs.filter(p => p.severity === 'error').length
      return {
        'data-dz-tk': t.kind, 'data-dz-ti': t.id,
        'data-dz-selected': sameThing(ws.selected, t) ? 'true' : undefined,
        'data-dz-badge': probs.length > 0 ? `${errs > 0 ? '\u25B2 Problem' : '\u25B3 Warning'}${probs.length > 1 ? ` ${probs.length}` : ''}` : undefined,
        tabIndex: kind === 'place' || kind === 'board' ? 0 : undefined,
        'aria-description': kind === 'place' || kind === 'board' ? `${nameOf(ws.def, t)}: press Enter to select, Menu key for actions` : undefined,
      }
    },
  }), [ws.def, ws.selected, ws.problems, players])

  useEffect(() => setBox(boxRef.current), [])

  // Measure the canvas and the stage.
  useLayoutEffect(() => {
    const el = boxRef.current
    const st = stageRef.current
    if (!el || !st) return undefined
    const measure = (): void => {
      setBoxSize(prev => (prev.w === el.clientWidth && prev.h === el.clientHeight ? prev : { w: el.clientWidth, h: el.clientHeight }))
      setStageH(st.offsetHeight)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(el); ro.observe(st)
    return () => ro.disconnect()
  }, [view])
  useEffect(() => { tries.current = 0 }, [boxSize.w, boxSize.h, zoom, phoneView])

  const fitting = zoom === 'fit' && !phoneView
  const z = typeof zoom === 'number' ? zoom : 1
  const avail = Math.max(0, boxSize.h - 2)
  const fitScale = stageH > 0 && avail > 0 ? Math.min(1, Math.max(MIN_FIT, avail / stageH)) : 1
  // The width the renderer lays itself out for.
  const wantW = boxSize.w <= 0 ? 0 : fitting ? Math.max(boxSize.w, Math.min(MAX_STAGE_W, Math.ceil(boxSize.w / fitScale))) : Math.round(boxSize.w / z)
  useEffect(() => {
    if (wantW <= 0) return
    if (!fitting) { setStageW(wantW); return }
    if (Math.abs(wantW - stageW) > 12 && tries.current < 5) { tries.current += 1; setStageW(wantW) }
  }, [wantW, fitting, stageW])
  const layoutW = stageW > 0 ? stageW : boxSize.w
  const scale = fitting ? Math.min(fitScale, layoutW > 0 ? boxSize.w / layoutW : 1) : z

  function onClick(e: MouseEvent<HTMLDivElement>): void {
    const t = thingFromEl(e.target as Element)
    ws.select(t ?? { kind: 'game', id: '' })
  }
  function onContext(e: MouseEvent<HTMLDivElement>): void {
    const t = thingFromEl(e.target as Element)
    if (!t) return
    e.preventDefault()
    ws.select(t)
    ws.openMenu(t, { x: e.clientX, y: e.clientY }, e.target as HTMLElement)
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>): void {
    const t = thingFromEl(e.target as Element)
    if (!t) return
    if (e.key === 'Enter' && (e.target as HTMLElement).dataset.dzTk) { e.preventDefault(); ws.select(t) }
    else menuTriggerProps(ws, t).onKeyDown(e)
  }
  function onDragOver(e: React.DragEvent<HTMLDivElement>): void {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return
    e.preventDefault()
    const t = thingFromEl(e.target as Element)
    setFileOver(t && (t.kind === 'piece' || t.kind === 'board') ? t : 'table')
  }
  function onDrop(e: React.DragEvent<HTMLDivElement>): void {
    if (e.dataTransfer.files.length === 0) return
    e.preventDefault()
    const t = thingFromEl(e.target as Element)
    setFileOver(null)
    onFiles(Array.from(e.dataTransfer.files), t)
  }

  return (
    <section className="dz-table dz-canvas" aria-label="The table">
      {preview.loading && <span className="dz-loading-chip dz-canvas-chip" role="status">Updating{'\u2026'}</span>}

      {(preview.stale || (preview.message && preview.good)) && (
        <div className="dz-stale" role="status">
          <span aria-hidden="true">{'\u25B2'} </span>
          <strong>Showing the last working version.</strong>{' '}
          {preview.stale ? `Your game has ${problemCount} problem${problemCount === 1 ? '' : 's'} to fix before the table can update.` : preview.message}{' '}
          {preview.stale && <button type="button" className="dz-link-btn" onClick={onShowProblems}>See problems</button>}
        </div>
      )}

      <div
        ref={boxRef}
        className={`dz-table-box${fileOver ? ' dz-file-over' : ''}`}
        data-fit={fitting ? 'true' : 'false'}
        onClick={onClick} onContextMenu={onContext} onKeyDown={onKey}
        onDragOver={onDragOver} onDragLeave={() => setFileOver(null)} onDrop={onDrop}
        data-dz-tk="game" data-dz-ti=""
      >
        {fileOver && <p className="dz-file-hint" role="status">Drop the picture to use it for {fileOver === 'table' ? 'the table background' : nameOf(ws.def, fileOver)}</p>}
        <div className="dz-stage-size" style={{ width: Math.floor(layoutW * scale), height: stageH > 0 ? Math.ceil(stageH * scale) : undefined }}>
          <div ref={stageRef} className="dz-stage-scale" style={{ width: layoutW || undefined, transform: scale === 1 ? undefined : `scale(${scale})` }}>
            {view ? (
              <EditHostContext.Provider value={host}>
                <CustomGame state={view} players={[]} myPlayerId={seatPlayerId(Math.min(seat, Math.max(0, players - 1)))} roomId="workshop-preview" dispatch={NOOP} embedded />
              </EditHostContext.Provider>
            ) : preview.message ? (
              <p className="dz-table-empty" role="alert">{preview.message}</p>
            ) : (
              <p className="dz-table-empty" role="status" aria-busy="true">Setting out the table{'\u2026'}</p>
            )}
          </div>
        </div>
        <DropLayer container={box} />
      </div>
    </section>
  )
}
