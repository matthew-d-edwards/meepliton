// "Show each player's total of points in [Hand ▾]": the one offer of a total, wherever a designer looks for it (a number column of a piece
// sheet, the Values part of the table). It makes the same value "Show a total of" on a place makes, through total.ts.
import { useId } from 'react'
import type { GameDefinition } from '../../../../engine/types'
import { useWorkshop } from '../ctx'
import * as C from '../commands'
import { findTotal, numberProps } from '../total'

export function TotalOffer({ def, prop, onMade }: { def: GameDefinition; /** The number column to add up; none lets the designer choose. */ prop?: string; onMade?: () => void }) {
  const ws = useWorkshop()
  const id = useId()
  const props = numberProps(def)
  const places = def.zones.filter(z => z.id)
  if (ws.readOnly || places.length === 0 || (prop === undefined && props.length === 0)) return null
  const mine = (prop === undefined ? props : [prop]).flatMap(p => places.filter(z => findTotal(def, { place: z.id, prop: p })).map(z => `${p} in ${z.label || z.id}`))
  const make = (p: string, place: string): void => { if (ws.commit('Add a total', d => C.addTotal(d, place, p))) onMade?.() }
  return (
    <div className="dz-total-offer" role="group" aria-label="Show a total">
      <label htmlFor={`${id}-p`}>{prop === undefined ? 'Show a total of' : <>Show each player{'\u2019'}s total of <b>{prop}</b> in</>}</label>
      {prop === undefined && (
        <select id={`${id}-p`} defaultValue="" aria-label="What to add up" onChange={e => { const place = (e.currentTarget.nextElementSibling as HTMLSelectElement | null); if (place?.value) make(e.currentTarget.value, place.value) }}>
          {props.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
      )}
      <select id={prop === undefined ? undefined : `${id}-p`} value="" aria-label="Place" onChange={e => { const p = prop ?? (e.currentTarget.previousElementSibling as HTMLSelectElement | null)?.value ?? props[0]; if (e.target.value && p) make(p, e.target.value) }}>
        <option value="">Choose...</option>
        {places.map(z => <option key={z.id} value={z.id}>{z.label || z.id}{z.scope === 'player' ? ' (each player)' : ''}</option>)}
      </select>
      {mine.length > 0 && <span className="dz-total-have">{'\u2713'} {mine.join(', ')}</span>}
    </div>
  )
}
