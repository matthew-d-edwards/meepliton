import type { ThingKind } from '../model'
import { Outline } from '../LeftRail'
import { ArrangePanel } from '../ArrangePanel'
import { TableCanvas } from '../TableCanvas'
import { AddMenu } from './AddMenu'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'

const KINDS: ThingKind[] = ['piece', 'place', 'board', 'space']

/** Board & pieces: the live table, plus the list of pieces, places and boards. (Stub: step 5 gives the table the whole screen.) */
export function BoardSection({ section, def, readOnly, goSection, table, ui, addFiles, showProblems, diagnostics }: SectionProps) {
  return (
    <>
      <SectionHeader section={section}>
        <AddMenu groups={['Pieces', 'Places']} />
        <button type="button" className="dz-quiet" aria-expanded={ui.boardListOpen} aria-controls="dz-things" onClick={() => ui.setBoardListOpen(!ui.boardListOpen)}>Things</button>
      </SectionHeader>
      <div className="dz-board-layout" data-list={ui.boardListOpen ? 'open' : 'closed'}>
        {ui.boardListOpen && (
          <div className="dz-things" id="dz-things"><Outline kinds={KINDS} showGame={false} /></div>
        )}
        <div className="dz-centre">
          {table.arranging
            ? <ArrangePanel def={def} update={table.arrange} readOnly={readOnly} onDone={() => { table.setArranging(false); window.setTimeout(() => document.getElementById('dz-arrange-btn')?.focus(), 80) }} />
            : <TableCanvas preview={table.preview} seat={table.seat} seats={table.seats} setSeat={table.setSeat} onReshuffle={table.reshuffle}
                onFiles={addFiles} onShowProblems={showProblems} problemCount={diagnostics.length} onTry={() => goSection('try')}
                onArrange={() => { table.setArranging(true); window.setTimeout(() => document.getElementById('dz-table-h')?.focus(), 50) }} />}
        </div>
      </div>
    </>
  )
}
