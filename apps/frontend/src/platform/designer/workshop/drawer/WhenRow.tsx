// The "When" row: tiles that each make the rule the old menu item made, then the rules the thing already has so they are found again from it.
import { useWorkshop } from '../ctx'
import { Thing, nameOf } from '../model'
import { Group, Pick, Tile, Tiles } from './controls'
import { stateKeys, whenChanges, whenTiles, rulesOf } from './whenModel'
import { useEdit } from './useEdit'

export function WhenRow({ thing, withChanges = false }: { thing: Thing; withChanges?: boolean }) {
  const ws = useWorkshop()
  const edit = useEdit()
  const tiles = whenTiles(ws.def, thing, ws.stageHint)
  const keys = withChanges ? stateKeys(ws.def, thing) : []
  const rules = rulesOf(ws.def, thing)
  return (
    <Group title="When">
      {!ws.readOnly && (
        <Tiles label="When">
          {tiles.map(t => <Tile key={t.id} label={t.label} title={t.title} onClick={() => edit.run(t.title, t.run)} />)}
          {withChanges && keys.length <= 1 && <Tile label="Changes" title="When one of its values changes" onClick={() => edit.run('When a value changes', d => whenChanges(d, thing, keys[0]))} />}
        </Tiles>
      )}
      {!ws.readOnly && withChanges && keys.length > 1 && (
        <Pick label="Changes" value="" options={[{ value: '', label: 'Choose...' }, ...keys.map(k => ({ value: k, label: k }))]}
          onChange={k => { if (k) edit.run('When a value changes', d => whenChanges(d, thing, k)) }} />
      )}
      {rules.length > 0 && (
        <ul className="dz-dr-chips" aria-label="Its rules">
          {rules.map(r => (
            <li key={r.id}><button type="button" className="dz-dr-chip dz-dr-linkchip" onClick={() => ws.select({ kind: 'rule', id: r.id })}>{nameOf(ws.def, { kind: 'rule', id: r.id })}</button></li>
          ))}
        </ul>
      )}
    </Group>
  )
}
