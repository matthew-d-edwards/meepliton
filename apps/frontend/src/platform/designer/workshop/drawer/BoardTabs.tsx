// A board's tabs: Paint and Set up (the canvas editors, here beside the table), Details, Look. A space of a board gets Details and Look.
import type { GameDefinition } from '../../../../engine/types'
import { BoardFields } from '../../tabs/PiecesTab'
import { BoardEditor } from '../boardEdit/BoardEditor'
import { fits, setCornersAndSides, withCorners } from '../boardEdit/tools'
import { SetupEditor } from '../boardEdit/SetupEditor'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import { Fold } from './Fold'
import { splitSpace } from '../model'
import { DrawerTab, DrawerTabs } from './DrawerTabs'
import { Group, Pick, Switch } from './controls'
import { LookTab } from './LookTab'
import { ValuesBlock } from './PlaceDetails'
import { WhenRow } from './WhenRow'
import { WhoSees, seenAfterWhose } from './WhoSees'
import { useEdit } from './useEdit'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

export function BoardTabs({ def, index: i, update }: { def: GameDefinition; index: number; update: Update }) {
  const ws = useWorkshop()
  const boards = def.boards ?? []
  const b = boards[i]
  const quiet = useEdit().quiet
  const gen = b.generate
  const edit = (fn: (x: typeof b) => typeof b): void => update(d => ({ ...d, boards: (d.boards ?? []).map((x, k) => (k === i ? fn(x) : x)) }))
  const tabs: DrawerTab[] = [
    {
      id: 'paint', label: 'Paint', body: (
        <div className="dz-dr-paint">
          <BoardEditor board={b} boards={boards} setBoardId={id => ws.select({ kind: 'board', id })} readOnly={ws.readOnly} commit={ws.commit} />
        </div>
      ),
    },
    {
      id: 'setup', label: 'Set up', body: (
        <div className="dz-dr-paint">
          <SetupEditor def={def} board={b} boards={boards} setBoardId={id => ws.select({ kind: 'board', id })} readOnly={ws.readOnly} commit={ws.commit} preview={ws.preview} seat={ws.seat} say={ws.announce} />
        </div>
      ),
    },
    {
      id: 'details', label: 'Details', body: (
        <>
          <WhenRow thing={{ kind: 'board', id: b.id }} withChanges />
          <WhoSees whose={b.scope ?? 'shared'} seen={b.visibility ?? 'public'} disabled={ws.readOnly}
            onWhose={v => quiet('Change whose it is', d => C.setBoardWho(d, b.id, v, seenAfterWhose(v, b.visibility ?? 'public')))}
            onSeen={v => quiet('Change who sees it', d => C.setBoardWho(d, b.id, b.scope ?? 'shared', v))} />
          {gen && gen.kind !== 'track' && (
            <Group title="Corners and sides">
              <Switch label="Corners" on={gen.corners === true} disabled={ws.readOnly || (gen.corners !== true && !fits(withCorners(gen, true)))} title="A point where cells meet, to put pieces on"
                onChange={on => quiet(on ? 'Turn corners on' : 'Turn corners off', d => setCornersAndSides(d, b.id, { corners: on }))} />
              <Switch label="Sides" on={gen.sides === true} disabled={ws.readOnly || gen.corners !== true} title={gen.corners === true ? 'An edge between two corners, to put pieces on' : 'Needs corners'}
                onChange={on => quiet(on ? 'Turn sides on' : 'Turn sides off', d => setCornersAndSides(d, b.id, { sides: on }))} />
            </Group>
          )}
          <ValuesBlock def={def} kind="board" id={b.id} state={b.state}
            onState={r => edit(x => { const n = { ...x }; if (Object.keys(r).length === 0) delete n.state; else n.state = r; return n })} />
          <ValuesBlock def={def} kind="board" id={b.id} state={b.linkState} field="linkState"
            onState={r => edit(x => { const n = { ...x }; if (Object.keys(r).length === 0) delete n.linkState; else n.linkState = r; return n })} />
          <Fold title="Advanced" defaultOpen={false}><BoardFields def={def} index={i} update={update} /></Fold>
        </>
      ),
    },
    { id: 'look', label: 'Look', body: <LookTab tiles={[{ label: 'Picture', title: 'A picture behind the board, with spaces you place by hand', req: { kind: 'board', boardId: b.id } }]} /> },
  ]
  return <DrawerTabs kind="board" label={`${b.label || b.id}: tabs`} tabs={tabs} />
}

export function SpaceTabs({ def, boardIndex: bi, spaceId }: { def: GameDefinition; boardIndex: number; spaceId: string }) {
  const ws = useWorkshop()
  const edit = useEdit()
  const b = (def.boards ?? [])[bi]
  const [, s] = splitSpace(spaceId)
  const key = `${b.id}@${s}`
  const tabs: DrawerTab[] = [
    {
      id: 'details', label: 'Details', body: (
        <>
          <WhenRow thing={{ kind: 'space', id: spaceId }} />
          <Group title="Starts">
            <Pick label="Start with" value="" disabled={ws.readOnly || def.components.length === 0}
              options={[{ value: '', label: 'Choose...' }, ...def.components.map(c => ({ value: c.id, label: c.id }))]}
              onChange={v => { if (v) edit.quiet('Set it up with a piece', d => C.startHere(d, v, key)) }} />
          </Group>
        </>
      ),
    },
    { id: 'look', label: 'Look', body: <LookTab tiles={[{ label: 'Place', title: 'Drag it into position on the board picture', req: { kind: 'board', boardId: b.id } }]} /> },
  ]
  return <DrawerTabs kind="space" label={`${s}: tabs`} tabs={tabs} />
}
