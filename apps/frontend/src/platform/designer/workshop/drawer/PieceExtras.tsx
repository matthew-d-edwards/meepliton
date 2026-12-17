// What a piece type's old menu offered besides the sheet: where it starts, hidden from others, a changeable value.
import { GameDefinition } from '../../../../engine/types'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import { Group, Pick, Switch } from './controls'
import { hiddenRuleOf, setPieceHidden } from './placeModel'
import { useEdit } from './useEdit'

export function PieceExtras({ def, index: i, openValues }: { def: GameDefinition; index: number; openValues: () => void }) {
  const ws = useWorkshop()
  const edit = useEdit()
  const set = def.components[i]
  const ro = ws.readOnly
  const names = Object.keys(set.state ?? {})
  return (
    <>
      <Group title="Seen">
        <Switch label="Hidden from others" on={hiddenRuleOf(def, set.id) !== null} disabled={ro} title="Only its owner can see it once it moves"
          onChange={on => edit.set(on ? 'Hide it from other players' : 'Show it to other players', d => setPieceHidden(d, set.id, on))} />
      </Group>
      <Group title="Values">
        {!ro && (
          <Pick label="Add" value="" options={[{ value: '', label: 'Choose...' }, ...C.DECLARED_KINDS.map(k => ({ value: k.id, label: k.label }))]}
            onChange={v => { if (v) { openValues(); edit.quiet('Add a value', d => C.addDeclaredValue(d, { kind: 'piece', id: set.id }, v as (typeof C.DECLARED_KINDS)[number]['id'])) } }} />
        )}
        {names.length > 0 && (
          <ul className="dz-dr-chips" aria-label="Its values">
            {names.map(k => <li key={k}><button type="button" className="dz-dr-chip dz-dr-linkchip" onClick={openValues}>{k}</button></li>)}
          </ul>
        )}
      </Group>
    </>
  )
}
