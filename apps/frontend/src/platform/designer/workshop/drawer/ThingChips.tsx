// The things a move or rule works with, as chips. A chip selects the thing on Board & pieces, with this line open in its panel.
import { useContext, useState } from 'react'
import { thingsIn } from '../blocks/movesOf'
import { WorkshopContext } from '../ctx'
import { nameOf } from '../model'
import type { ActionDef, RuleDef } from '../../../../engine/types'
import './drawer.css'

const SHOWN = 4

export function ThingChips({ of, line }: { of: ActionDef | RuleDef; line?: string }) {
  const ws = useContext(WorkshopContext)
  const [all, setAll] = useState(false)
  const things = ws ? thingsIn(ws.def, of) : []
  if (!ws || things.length === 0) return null
  const shown = all ? things : things.slice(0, SHOWN)
  return (
    <ul className="dz-dr-chips dz-tc" aria-label="Works with">
      {shown.map(t => (
        <li key={`${t.kind}:${t.id}`}>
          <button type="button" className="dz-dr-chip dz-dr-linkchip" onClick={() => { if (line) ws.line.setOpen(line); ws.select(t) }}>{nameOf(ws.def, t)}</button>
        </li>
      ))}
      {things.length > shown.length && <li><button type="button" className="dz-dr-chip dz-dr-linkchip" aria-label={`${things.length - shown.length} more`} onClick={() => setAll(true)}>+{things.length - shown.length}</button></li>}
    </ul>
  )
}
