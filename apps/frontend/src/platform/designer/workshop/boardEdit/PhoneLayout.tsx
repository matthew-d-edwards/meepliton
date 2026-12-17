import type { GameDefinition } from '../../../../engine/types'
import * as A from '../arrangeModel'
import { thingsOf } from '../arrangeModel'

interface Props {
  def: GameDefinition
  apply: (edit: A.Edit, label: string) => boolean
  readOnly: boolean
}

function Order({ label, names, nameOf, onMove, readOnly }: { label: string; names: string[]; nameOf: (n: string) => string; onMove: (n: string, d: number) => void; readOnly: boolean }) {
  return (
    <ol className="dz-pf-order" aria-label={label}>
      {names.map((n, i) => (
        <li key={n}>
          <span>{nameOf(n)}</span>
          {!readOnly && (
            <span className="dz-pf-btns">
              <button type="button" className="dz-quiet dz-pf-step" disabled={i === 0} aria-label={`Move ${nameOf(n)} up`} data-pf-move={`${n}:up`} onClick={() => onMove(n, -1)}>{'\u25B2'}</button>
              <button type="button" className="dz-quiet dz-pf-step" disabled={i === names.length - 1} aria-label={`Move ${nameOf(n)} down`} data-pf-move={`${n}:down`} onClick={() => onMove(n, 1)}>{'\u25BC'}</button>
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}

/** Phone layout: the order things stack in on a phone, the order inside each player's panel, and which values show there. */
export function PhoneLayout({ def, apply, readOnly }: Props) {
  const things = thingsOf(def)
  const nameOf = (id: string): string => (things.find(t => t.id === id)?.label ?? def.vars.find(v => v.id === id)?.label ?? def.zones.find(z => z.id === id)?.label ?? id).replace(/ \(.*\)$/, '')
  const phone = A.phoneOrderOf(def)
  const panel = A.playerPanelOf(def)
  const playerVars = def.vars.filter(v => v.scope === 'player')
  const refocus = (key: string): void => { window.setTimeout(() => document.querySelector<HTMLElement>(`[data-pf-move="${CSS.escape(key)}"]`)?.focus(), 30) }
  return (
    <div className="dz-pf-phone" role="group" aria-label="Phone layout">
      <h3 className="dz-pf-h">Order on a phone</h3>
      <Order label="Order on a phone" names={phone} nameOf={nameOf} readOnly={readOnly}
        onMove={(n, d) => { apply(A.movePhone(def, n, d), 'Phone order'); refocus(`${n}:${d < 0 ? 'up' : 'down'}`) }} />
      {panel.length > 1 && (
        <>
          <h3 className="dz-pf-h">In each player{'\u2019'}s panel</h3>
          <Order label="In each player's panel" names={panel} nameOf={nameOf} readOnly={readOnly}
            onMove={(n, d) => { apply(A.movePanel(def, n, d), 'Panel order'); refocus(`${n}:${d < 0 ? 'up' : 'down'}`) }} />
        </>
      )}
      {playerVars.length > 0 && (
        <fieldset className="dz-pf-vals" disabled={readOnly}>
          <legend className="dz-pf-h">Values shown</legend>
          {playerVars.map(v => (
            <label key={v.id} className="dz-pf-check"><input type="checkbox" checked={v.display !== 'none'} onChange={e => apply(A.hideValue(def, v.id, !e.target.checked), `Show ${v.id}`)} /><span>{v.label || v.id}</span></label>
          ))}
        </fieldset>
      )}
    </div>
  )
}
