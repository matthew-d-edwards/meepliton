import { useState } from 'react'
import { BoardEditor } from '../boardEdit/BoardEditor'
import { ShapeMenu } from '../boardEdit/ShapeMenu'
import { ShapeKind, addBoardShape } from '../boardEdit/tools'
import type { BoardDef } from '../../../../engine/types'
import type { ThingKind } from '../model'
import { Outline } from '../LeftRail'
import { PlaceFrame } from '../boardEdit/PlaceFrame'
import { SetupEditor } from '../boardEdit/SetupEditor'
import { TableCanvas, TableZoom } from '../TableCanvas'
import { useMediaQuery } from '../../ui'
import { AddMenu } from './AddMenu'
import { SeatPicker, ToolsMenu, ZoomControls } from './BoardTools'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'
import './board.css'

const KINDS: ThingKind[] = ['piece', 'place', 'board', 'space']

/**
 * Board & pieces: the live table gets the whole screen (fitted to the space, with zoom), the list of pieces, places and
 * boards sits beside it (below it on narrow screens) and can be closed. Details open in the shell's drawer.
 */
export function BoardSection({ section, def, readOnly, selected, commit, table, ui, addFiles, showProblems, diagnostics, announce }: SectionProps) {
  const [zoom, setZoom] = useState<TableZoom>('fit')
  const stacked = useMediaQuery('(max-width: 1100px)')
  const phone = useMediaQuery('(max-width: 699px)')
  const boards = def.boards ?? []
  const empty = def.components.length === 0 && def.zones.length === 0 && boards.length === 0
  type Tool = 'select' | 'paint' | 'layout' | 'setup'
  const [picked, setPicked] = useState<Tool>('select')
  // The layout tool is the shell's "arranging" switch, so the Look section and the command palette can open it too.
  const tool: Tool = table.arranging ? 'layout' : picked
  const pickTool = (t: Tool): void => { table.setArranging(t === 'layout'); if (t !== 'layout') setPicked(t) }
  const [editId, setEditId] = useState<string | null>(null)
  const boardFor = (): BoardDef | undefined => boards.find(b => b.id === editId) ?? (selected.kind === 'board' ? boards.find(b => b.id === selected.id) : undefined) ?? boards[0]
  const editing = tool === 'paint' && boards.length > 0 ? boardFor() ?? null : null
  const settingUp = tool === 'setup' && (def.components.length > 0 || def.zones.length > 0 || boards.length > 0)
  const addBoard = (shape: ShapeKind): void => {
    let made = ''
    const ok = commit(`Add ${shape} board`, d => { const r = addBoardShape(d, shape); made = r.boardId; return r })
    if (ok) { setEditId(made); pickTool('paint') }
  }

  const seatTool = <SeatPicker seats={table.seats} seat={table.seat} setSeat={table.setSeat} />
  const shuffleTool = <button type="button" className="dz-quiet dz-board-tool-wide" onClick={table.reshuffle} title="Shuffle again">Shuffle</button>
  const zoomTool = <ZoomControls zoom={zoom} setZoom={setZoom} />
  const showTools = tool === 'select' && !empty
  const thingsToggle = (
    <button type="button" className="dz-quiet" aria-expanded={ui.boardListOpen} aria-controls="dz-things" onClick={() => ui.setBoardListOpen(!ui.boardListOpen)}>
      Things <span aria-hidden="true">{stacked ? (ui.boardListOpen ? '\u25B4' : '\u25BE') : ''}</span>
    </button>
  )

  const canvas = (
    <div className="dz-centre dz-board-canvas">
      {empty ? (
        <div className="dz-board-empty">
          <p>Nothing on the table</p>
          <div className="dz-be-emptytools"><ShapeMenu onPick={addBoard} disabled={readOnly} /><AddMenu groups={['Pieces', 'Places']} label="Add" /></div>
        </div>
      ) : editing
        ? <BoardEditor board={editing} boards={boards} setBoardId={setEditId} readOnly={readOnly} commit={commit} />
        : tool === 'layout'
        ? <PlaceFrame def={def} update={table.arrange} readOnly={readOnly} />
        : settingUp
        ? <SetupEditor def={def} board={boardFor()} boards={boards} setBoardId={setEditId} readOnly={readOnly} commit={commit} preview={table.preview} seat={table.seat} say={announce} />
        : <TableCanvas preview={table.preview} seat={table.seat} zoom={zoom} onFiles={addFiles} onShowProblems={showProblems} problemCount={diagnostics.length} />}
    </div>
  )
  const list = ui.boardListOpen && (
    <div className="dz-things" id="dz-things"><Outline kinds={KINDS} showGame={false} /></div>
  )

  return (
    <>
      <SectionHeader section={section}>
        {!empty && <AddMenu groups={['Pieces', 'Places']} />}
        {!empty && tool !== 'layout' && <ShapeMenu onPick={addBoard} disabled={readOnly} />}
        {!empty && (
          <div role="group" aria-label="Table tool" className="dz-be-tools">
            <button type="button" className="dz-quiet dz-be-tool" aria-pressed={tool === 'select'} onClick={() => pickTool('select')}>Select</button>
            <button type="button" className="dz-quiet dz-be-tool" aria-pressed={tool === 'paint'} disabled={readOnly || boards.length === 0} onClick={() => pickTool('paint')} title="Paint the spaces of a board">Paint</button>
            <button type="button" className="dz-quiet dz-be-tool" aria-pressed={tool === 'layout'} disabled={readOnly} onClick={() => pickTool('layout')} title="Move and resize the places and boards on the table">Layout</button>
            <button type="button" className="dz-quiet dz-be-tool" aria-pressed={tool === 'setup'} disabled={readOnly || (def.components.length === 0 && boards.length === 0)} onClick={() => pickTool('setup')} title="Put pieces where the game starts">Set up</button>
          </div>
        )}
        {showTools && (phone
          ? <ToolsMenu><div className="dz-board-toolcol">{seatTool}{shuffleTool}{zoomTool}</div></ToolsMenu>
          : <>{seatTool}{shuffleTool}{zoomTool}</>)}
        {!stacked && !empty && thingsToggle}
      </SectionHeader>
      <div className="dz-board-layout" data-list={ui.boardListOpen && !empty ? 'open' : 'closed'} data-stacked={stacked ? 'true' : 'false'}>
        {stacked ? (
          <>
            {canvas}
            {!empty && <div className="dz-things-wrap">{thingsToggle}{list}</div>}
          </>
        ) : (
          <>
            {!empty && list}
            {canvas}
          </>
        )}
      </div>
    </>
  )
}
