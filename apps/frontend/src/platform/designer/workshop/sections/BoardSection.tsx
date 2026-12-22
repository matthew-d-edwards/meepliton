import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BoardEditor } from '../boardEdit/BoardEditor'
import { SetupEditor } from '../boardEdit/SetupEditor'
import { Box } from '../grid/Box'
import { GridCanvas, GridCanvasApi } from '../grid/GridCanvas'
import { LayoutSwitch } from '../grid/LayoutSwitch'
import * as G from '../grid/gridModel'
import type { LayoutName } from '../grid/gridModel'
import type { BoxChip } from '../grid/box'
import { GAME } from '../model'
import { Palette, PaletteIcon } from '../palette/Palette'
import { SINGLE, addItem, ghostSize, itemById } from '../palette/items'
import { MakePrompt } from '../MakePrompt'
import type { MadeAnswer } from '../MakePrompt'
import { ASKING, deckMade, placeMade, withTotals } from '../makeModel'
import type { AddOk } from '../palette/items'
import type { TableZoom } from '../useStageScale'
import { defaultSize } from '../../../../games/custom/widgets/inventory'
import { useMediaQuery } from '../../ui'
import { useWorkshop } from '../ctx'
import { opensDrawer } from '../sectionMap'
import { SeatPicker, ToolsMenu, ZoomControls } from './BoardTools'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'
import './board.css'

type EditTool = 'paint' | 'setup'

const PLUS = 'M12 5v14M5 12h14'

/**
 * Board & pieces: one canvas that is the table as it will be played, with a frame over each widget. The palette adds,
 * a click selects, a drag moves, a toolbar of at most four buttons acts, the details drawer goes deep. Paint and Set up
 * for a board are a focused mode with a Done button.
 */
export function BoardSection({ section, def, readOnly, commit, table, showProblems, diagnostics, announce, select }: SectionProps) {
  // A narrow screen starts on the layout it would play.
  const [layout, setLayout] = useState<LayoutName>(() => (typeof window !== 'undefined' && window.matchMedia('(max-width: 699px)').matches ? 'phone' : 'wide'))
  const [zoom, setZoom] = useState<TableZoom>('fit')
  const [selId, setSelId] = useState<string | null>(null)
  const [railOpen, setRailOpen] = useState(true)
  const [popOpen, setPopOpen] = useState(false)
  const [edit, setEdit] = useState<{ boardId: string; tool: EditTool } | null>(null)
  const canvas = useRef<GridCanvasApi>(null)
  const addBtn = useRef<HTMLButtonElement>(null)
  const rail = useMediaQuery('(min-width: 1101px)')
  const roomy = useMediaQuery('(min-width: 1500px)')
  const ws = useWorkshop()
  // Beside the open details there is less room: the palette keeps its words but drops to one column.
  const slim = !roomy && ws.drawer.open && opensDrawer(ws.selected)
  const phoneWidth = useMediaQuery('(max-width: 699px)')
  const boards = def.boards ?? []
  const onTable = useMemo(() => new Set((def.extends ? [] : G.layoutOf(def, layout)).map(p => p.widget.type).filter(t => SINGLE.includes(t))), [def, layout])
  const custom = G.phoneIsCustom(def)
  const wideCustom = G.wideIsCustom(def)

  // Escape closes the popover or sheet and hands focus back to its button.
  useEffect(() => { if (rail) setPopOpen(false) }, [rail])
  useEffect(() => { if (!popOpen) return; const h = (e: PointerEvent): void => { if (!(e.target as HTMLElement).closest('.dz-pl, .dz-gr-addwrap')) setPopOpen(false) }; document.addEventListener('pointerdown', h); return () => document.removeEventListener('pointerdown', h) }, [popOpen])

  const run = useCallback((label: string, op: (d: typeof def) => G.GridResult): boolean => commit(label, d => {
    const r = op(d)
    if (!r.ok) { announce(r.message); return null }
    return { def: r.def, message: r.message }
  }), [commit, announce])

  const [asking, setAsking] = useState<{ itemId: string; at?: { x: number; y: number } } | null>(null)
  const add = (itemId: string, label: string, at?: { x: number; y: number }, answer?: MadeAnswer): void => {
    if (!answer && ASKING.includes(itemId) && !readOnly) { setAsking({ itemId, ...(at ? { at } : {}) }); return }
    let made: AddOk | null = null
    const build = (d: typeof def): { def: typeof def; message: string; also: string } | null => {
      const r = addItem(d, itemId, { layout, ...(at ? { at } : {}) })
      if (!r.ok) { announce(r.message); return null }
      made = r
      let out = r.def
      const pid = r.select?.id ?? ''
      if (answer?.kind === 'deck' && r.select?.kind === 'piece') out = deckMade(out, pid, answer.a).def
      if (answer?.kind === 'place' && r.select?.kind === 'place') out = placeMade(out, pid, answer.a)
      // Every place the numbered pieces can reach shows its total; say which were added.
      const t = withTotals(out)
      // What was asked changes what the message says (it is read after the answers, not before).
      const zone = answer?.kind === 'place' ? t.def.zones.find(z => z.id === pid) : undefined
      const said = zone ? `Added ${zone.label || zone.id}.` : answer?.kind === 'deck' ? `Added ${answer.a.decks === 1 ? 'a deck' : `${answer.a.decks} decks`} of 52 cards.` : r.message
      return { def: t.def, message: said, also: t.added.length > 0 ? ` \u00B7 Also: ${t.added.join(' \u00B7 ')}` : '' }
    }
    const ok = commit(`Add ${label}`, d => {
      const b = build(d)
      if (!b) return null
      const r = made as AddOk | null
      // The details of a new thing open beside the canvas when there is room; a narrow screen opens them from Edit.
      return { def: b.def, message: b.message + b.also, ...(rail && r?.select ? { select: r.select } : {}) }
    })
    const m = made as AddOk | null
    if (ok && m && m.widgetId) window.setTimeout(() => canvas.current?.focusWidget(m.widgetId), 30)
  }

  // ── Box ──
  const sizeOfChip = (c: BoxChip): { w: number; h: number } => (c.kind === 'thing' ? defaultSize(c.type) : defaultSize('zone'))
  const bringBack = (c: BoxChip, at?: { x: number; y: number }): void => {
    if (c.kind === 'piece') { select({ kind: 'piece', id: c.id }); return }
    let id = ''
    const ok = commit(`Put ${c.label} on the table`, d => {
      let r: G.GridResult
      if (c.kind === 'widget') {
        r = G.setVisible(d, c.id, layout, true)
        if (r.ok && at) { const m = G.move(r.def, c.id, layout, at); if (m.ok) r = m }
        id = c.id
      } else {
        r = G.addWidget(d, { type: c.type, of: c.of }, { layout, ...(at ? { at } : {}) })
        if (r.ok) id = r.id ?? ''
        else if (r.reason === 'already' && r.id) { id = r.id }
      }
      if (!r.ok) { announce(r.message); return null }
      return { def: r.def, message: r.message }
    })
    if (ok && id) window.setTimeout(() => canvas.current?.focusWidget(id), 30)
  }

  const tidy = (): void => { run(`Tidy the ${layout === 'wide' ? 'desktop' : 'phone'} layout`, d => G.tidy(d, layout)) }
  const resetLayout = (): void => { run(layout === 'wide' ? 'Reset the table to automatic' : 'Reset the phone layout', d => (layout === 'wide' ? G.resetWide(d) : G.resetPhone(d))) }

  const doneEditing = (): void => {
    const id = edit?.boardId
    setEdit(null)
    if (id) window.setTimeout(() => { const w = (def.table?.widgets ?? []).find(x => x.type === 'board' && x.of === id); if (w) canvas.current?.focusWidget(w.id) }, 30)
  }

  if (def.extends) {
    return (
      <>
        <SectionHeader section={section} />
        <p className="dz-table-empty" role="status">This expansion is played on the table of the game it extends. Change that game&rsquo;s table there.</p>
      </>
    )
  }

  const editBoard = edit ? boards.find(b => b.id === edit.boardId) : undefined
  const pal = {
    readOnly, onTable,
    onAdd: (id: string) => add(id, itemById(id)?.label ?? id),
    onHover: (item: { id: string } | null, x: number, y: number) => canvas.current?.showDrop(item ? ghostSize(item.id) : null, x, y),
    onDrop: (item: { id: string; label: string }, x: number, y: number, dropped: boolean) => {
      canvas.current?.showDrop(null, 0, 0)
      if (!dropped) return
      const c = canvas.current?.cellAt(x, y)
      if (c) add(item.id, item.label, c)
    },
  }

  const seatTool = <SeatPicker seats={table.seats} seat={table.seat} setSeat={table.setSeat} />
  const shuffleTool = <button type="button" className="dz-quiet dz-board-tool-wide" onClick={table.reshuffle} title="Deal again">Shuffle</button>
  const zoomTool = <ZoomControls zoom={zoom} setZoom={setZoom} />

  if (edit && editBoard) {
    return (
      <>
        <SectionHeader section={section}>
          <div className="dz-gr-switch" role="group" aria-label="Board tool">
            <button type="button" className="dz-quiet dz-gr-seg" aria-pressed={edit.tool === 'paint'} onClick={() => setEdit({ ...edit, tool: 'paint' })}>Paint</button>
            <button type="button" className="dz-quiet dz-gr-seg" aria-pressed={edit.tool === 'setup'} onClick={() => setEdit({ ...edit, tool: 'setup' })}>Set up</button>
          </div>
          <button type="button" className="dz-quiet" onClick={() => select({ kind: 'board', id: editBoard.id })}>Details</button>
          <button type="button" className="btn btn-primary dz-tap dz-gr-done" autoFocus onClick={doneEditing}>Done</button>
        </SectionHeader>
        <div className="dz-board-layout" data-mode="edit">
          <div className="dz-gr-main dz-centre">
            {edit.tool === 'paint'
              ? <BoardEditor board={editBoard} boards={boards} setBoardId={id => setEdit({ ...edit, boardId: id })} readOnly={readOnly} commit={commit} />
              : <SetupEditor def={def} board={editBoard} boards={boards} setBoardId={id => setEdit({ ...edit, boardId: id })} readOnly={readOnly} commit={commit} preview={table.preview} seat={table.seat} say={announce} />}
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <SectionHeader section={section}>
        <div className="dz-popwrap dz-gr-addwrap">
          <button
            ref={addBtn} type="button" className="dz-quiet" disabled={readOnly} aria-expanded={rail ? railOpen : popOpen}
            onClick={() => (rail ? setRailOpen(o => !o) : setPopOpen(o => !o))}
            title="Add to the table"
          >
            <PaletteIcon path={PLUS} /> Add
          </button>
          {!rail && popOpen && !phoneWidth && (
            <Palette variant="pop" {...pal} onClose={() => { setPopOpen(false); addBtn.current?.focus() }} />
          )}
        </div>
        <LayoutSwitch layout={layout} setLayout={l => { setLayout(l); setSelId(null) }} phoneCustom={custom} wideCustom={wideCustom} onReset={resetLayout} readOnly={readOnly} compact={phoneWidth} />
        {phoneWidth ? (
          <ToolsMenu label="Tools">
            <div className="dz-board-toolcol">
              <button type="button" className="dz-quiet dz-board-tool-wide" disabled={readOnly} onClick={tidy} title="Pack the widgets upward">Tidy</button>
              {(layout === 'phone' ? custom : wideCustom) && <button type="button" className="dz-quiet dz-board-tool-wide" disabled={readOnly} onClick={resetLayout} title="Back to automatic">Reset to automatic</button>}
              {zoomTool}{seatTool}{shuffleTool}
            </div>
          </ToolsMenu>
        ) : (
          <>
            <button type="button" className="dz-quiet" disabled={readOnly} onClick={tidy} title="Pack the widgets upward">Tidy</button>
            {zoomTool}
            <ToolsMenu><div className="dz-board-toolcol">{seatTool}{shuffleTool}</div></ToolsMenu>
          </>
        )}
      </SectionHeader>
      <div className="dz-board-layout" data-rail={rail && railOpen ? 'open' : 'closed'}>
        {rail && railOpen && <Palette variant="rail" slim={slim} {...pal} />}
        <div className="dz-gr-main dz-centre">
          <GridCanvas
            ref={canvas} layout={layout} zoom={zoom} preview={table.preview} seat={table.seat} selId={selId} setSelId={setSelId}
            onShowProblems={showProblems} diagnostics={diagnostics}
            onEditBoard={id => { select(GAME); setEdit({ boardId: id, tool: 'paint' }) }}
          />
          <Box
            def={def} layout={layout} readOnly={readOnly} onPick={c => bringBack(c)} onDelete={c => { if (c.kind === 'piece') ws.requestDelete({ kind: 'piece', id: c.id }) }}
            onHover={(c, x, y) => canvas.current?.showDrop(c ? sizeOfChip(c) : null, x, y)}
            onDrop={(c, x, y, dropped) => { canvas.current?.showDrop(null, 0, 0); if (!dropped) return; const cell = canvas.current?.cellAt(x, y); if (cell) bringBack(c, cell) }}
          />
        </div>
      </div>
      {!rail && popOpen && phoneWidth && <Palette variant="sheet" {...pal} onClose={() => { setPopOpen(false); addBtn.current?.focus() }} />}
      {asking && (
        <MakePrompt itemId={asking.itemId} label={itemById(asking.itemId)?.label ?? asking.itemId} onCancel={() => setAsking(null)}
          onDone={a => { const k = asking; setAsking(null); add(k.itemId, itemById(k.itemId)?.label ?? k.itemId, k.at, a) }} />
      )}
    </>
  )
}
