import { useState } from 'react'
import type { ThingKind } from '../model'
import { Outline } from '../LeftRail'
import { ArrangePanel } from '../ArrangePanel'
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
export function BoardSection({ section, def, readOnly, table, ui, addFiles, showProblems, diagnostics }: SectionProps) {
  const [zoom, setZoom] = useState<TableZoom>('fit')
  const stacked = useMediaQuery('(max-width: 1100px)')
  const phone = useMediaQuery('(max-width: 699px)')
  const empty = def.components.length === 0 && def.zones.length === 0 && (def.boards ?? []).length === 0

  const startArrange = (): void => { table.setArranging(true); window.setTimeout(() => document.getElementById('dz-table-h')?.focus(), 50) }
  const seatTool = <SeatPicker seats={table.seats} seat={table.seat} setSeat={table.setSeat} />
  const shuffleTool = <button type="button" className="dz-quiet dz-board-tool-wide" onClick={table.reshuffle}>Shuffle again</button>
  const arrangeTool = <button type="button" id="dz-arrange-btn" className="dz-quiet dz-board-tool-wide" disabled={readOnly} onClick={startArrange}>Arrange</button>
  const zoomTool = <ZoomControls zoom={zoom} setZoom={setZoom} />
  const showTools = !table.arranging && !empty
  const thingsToggle = (
    <button type="button" className="dz-quiet" aria-expanded={ui.boardListOpen} aria-controls="dz-things" onClick={() => ui.setBoardListOpen(!ui.boardListOpen)}>
      Things <span aria-hidden="true">{stacked ? (ui.boardListOpen ? '\u25B4' : '\u25BE') : ''}</span>
    </button>
  )

  const canvas = (
    <div className="dz-centre dz-board-canvas">
      {empty ? (
        <div className="dz-board-empty">
          <h3 className="dz-panel-title">Add your first board or pieces</h3>
          <p>Nothing is on the table yet. Add a board, a place for cards, or some pieces and they appear here.</p>
          <AddMenu groups={['Pieces', 'Places']} label="Add" />
        </div>
      ) : table.arranging
        ? <ArrangePanel def={def} update={table.arrange} readOnly={readOnly} onDone={() => { table.setArranging(false); window.setTimeout(() => document.getElementById('dz-arrange-btn')?.focus(), 80) }} />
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
        {showTools && (phone
          ? <ToolsMenu><div className="dz-board-toolcol">{seatTool}{shuffleTool}{arrangeTool}{zoomTool}</div></ToolsMenu>
          : <>{seatTool}{shuffleTool}{arrangeTool}{zoomTool}</>)}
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
