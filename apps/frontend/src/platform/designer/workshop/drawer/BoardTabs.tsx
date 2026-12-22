// A board's tabs: Paint and Set up (the canvas editors, here beside the table), Details, Look. A space of a board gets Details and Look.
import type { GameDefinition } from '../../../../engine/types'
import { BoardFields } from '../../tabs/PiecesTab'
import { BoardEditor } from '../boardEdit/BoardEditor'
import { fits, setCornersAndSides, withCorners } from '../boardEdit/tools'
import { SetupEditor } from '../boardEdit/SetupEditor'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import { Fold } from './Fold'
import { nameOf, splitSpace } from '../model'
import { DrawerTab, DrawerTabs } from './DrawerTabs'
import { Group, Pick, Switch } from './controls'
import { LookTab } from './LookTab'
import { ValueList } from '../../tabs/ValueList'
import { WhoSees, countsAfterWhose, seenAfterWhose } from './WhoSees'
import { setStart } from './startWith'
import { useEdit } from './useEdit'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

export function BoardTabs({ def, index: i, update }: { def: GameDefinition; index: number; update: Update }) {
  const ws = useWorkshop()
  const boards = def.boards ?? []
  const b = boards[i]
  const quiet = useEdit().quiet
  const gen = b.generate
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
          <WhoSees whose={b.scope ?? 'shared'} seen={b.visibility ?? 'public'} counts={b.counts ?? 'public'} disabled={ws.readOnly}
            onWhose={v => {
              const go = (): void => quiet('Change whose it is', d => C.setBoardWho(d, b.id, v, seenAfterWhose(v, b.visibility ?? 'public'), countsAfterWhose(v, b.counts ?? 'public')))
              if (v === 'player' && (b.scope ?? 'shared') === 'shared') ws.confirmUses({ kind: 'board', id: b.id }, `${nameOf(def, { kind: 'board', id: b.id })} is used as shared`, 'Make it each player\u2019s', go); else go()
            }}
            onSeen={v => quiet('Change who sees it', d => C.setBoardWho(d, b.id, b.scope ?? 'shared', v))}
            onCounts={v => quiet('Change who sees the counts', d => C.setBoardWho(d, b.id, b.scope ?? 'shared', b.visibility ?? 'public', v))} />
          {gen && gen.kind !== 'track' && (
            <Group title="Corners and sides">
              <Switch label="Corners" on={gen.corners === true} disabled={ws.readOnly || (gen.corners !== true && !fits(withCorners(gen, true)))} why="Board too big" title="A point where cells meet, to put pieces on"
                onChange={on => quiet(on ? 'Turn corners on' : 'Turn corners off', d => setCornersAndSides(d, b.id, { corners: on }))} />
              <Switch label="Sides" on={gen.sides === true} disabled={ws.readOnly || gen.corners !== true} why="Needs corners" title={gen.corners === true ? 'An edge between two corners, to put pieces on' : 'Needs corners'}
                onChange={on => quiet(on ? 'Turn sides on' : 'Turn sides off', d => setCornersAndSides(d, b.id, { sides: on }))} />
            </Group>
          )}
          <ValueList path={`boards[${i}].vars`} def={def} owner={{ kind: 'board', id: b.id }} whose={b.scope ?? 'shared'} update={update} />
          <Fold title="Advanced" defaultOpen={false}><BoardFields def={def} index={i} update={update} inDrawer /></Fold>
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
          <Group title="Starts">
            <Pick label="Start with" value={def.components.find(c => c.zone === key)?.id ?? ''} disabled={ws.readOnly || def.components.length === 0} why="No pieces yet"
              options={[{ value: '', label: 'Nothing' }, ...def.components.map(c => ({ value: c.id, label: c.id }))]}
              onChange={v => edit.set('Change what starts here', d => setStart(d, [], key, v ? `all:${v}` : '', 1))} />
          </Group>
        </>
      ),
    },
    { id: 'look', label: 'Look', body: <LookTab tiles={[{ label: 'Place', title: 'Drag it into position on the board picture', req: { kind: 'board', boardId: b.id } }]} /> },
  ]
  return <DrawerTabs kind="space" label={`${s}: tabs`} tabs={tabs} />
}
