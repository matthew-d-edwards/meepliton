// What a piece type's old menu offered besides the sheet: hidden from others, and its values.
import { GameDefinition } from '../../../../engine/types'
import { ValueList } from '../../tabs/ValueList'
import { useWorkshop } from '../ctx'
import { Group, Switch } from './controls'
import { hiddenRuleOf, setPieceHidden } from './placeModel'
import { useEdit } from './useEdit'

export function PieceExtras({ def, index: i, update }: { def: GameDefinition; index: number; update: (fn: (d: GameDefinition) => GameDefinition) => void }) {
  const ws = useWorkshop()
  const edit = useEdit()
  const set = def.components[i]
  const ro = ws.readOnly
  return (
    <>
      <Group title="Seen">
        <Switch label="Hidden from others" on={hiddenRuleOf(def, set.id) !== null} disabled={ro} title="Only its owner can see it once it moves"
          onChange={on => edit.set(on ? 'Hide it from other players' : 'Show it to other players', d => setPieceHidden(d, set.id, on))} />
      </Group>
      <ValueList path={`components[${i}].vars`} def={def} owner={{ kind: 'piece', id: set.id }} update={update} />
    </>
  )
}
