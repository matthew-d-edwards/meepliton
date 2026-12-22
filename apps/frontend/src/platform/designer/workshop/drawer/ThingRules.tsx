// What a thing is in: two short lists, "Players can…" (moves that use it) and "When…" (rules that react to it). They are a filtered view
// of the game's one list of moves and rules; a line opens in place with the same editor the Rules page uses.
import { useMemo } from 'react'
import { addBlock } from '../blocks/blockModel'
import { commitBlock } from '../blocks/commitBlock'
import { touching } from '../blocks/movesOf'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import type { MenuEntry } from '../menus'
import type { Thing } from '../model'
import { canDoOf, eventsOf } from '../sentence/objectMenu'
import { MoveLine, RuleLine, Update } from './Lines'
import { Plus, Section } from './Section'
import { StartList, objOf } from './StartList'
import './drawer.css'

/** A command made from a menu entry stays on the table: nothing is selected or jumped to, the new line opens in the list. */
const stay = (cmd: C.Cmd): C.Cmd => d => { const r = cmd(d); return r ? { ...r, select: undefined, focus: undefined } : null }

export function ThingRules({ thing, update }: { thing: Thing; update: Update }) {
  const ws = useWorkshop()
  const { def } = ws
  const { moves, rules } = useMemo(() => touching(def, thing), [def, thing])
  const can = useMemo(() => canDoOf(def, objOf(def, thing)), [def, thing])
  const events = useMemo(() => eventsOf(def, objOf(def, thing)), [def, thing])
  const entry = (id: string, label: string): MenuEntry => ({ id, label, group: 'add' })
  const canPlus: Plus = {
    entries: can.map(e => entry(e.id, e.label)),
    run: id => {
      const e = can.find(x => x.id === id)
      if (e?.verb) { const { kind, set } = e.verb; commitBlock(ws, `Add ${e.label}`, d => addBlock(d, kind, { ...set, ...(ws.stageHint ? { stage: ws.stageHint } : {}) })) }
      else if (e?.step) { const step = e.step; ws.commit(`Add ${e.label}`, stay(d => C.addMoveWith(d, step, ws.stageHint))) }
    },
  }
  const whenPlus: Plus = {
    entries: events.map(e => entry(e.id, e.phrase)),
    run: id => { const e = events.find(x => x.id === id); if (e) ws.commit(e.phrase, stay(e.run)) },
  }
  return (
    <div className="dz-tr">
      <Section title="Players can…" plus={canPlus} keys={moves.map(a => a.id)}
        line={(k, open, toggle) => { const a = moves.find(x => x.id === k); return a ? <MoveLine a={a} open={open} onToggle={toggle} update={update} onJump={() => ws.select({ kind: 'action', id: a.id })} /> : null }} />
      <Section title="When…" plus={whenPlus} keys={rules.map(r => r.id)}
        line={(k, open, toggle) => { const r = rules.find(x => x.id === k); return r ? <RuleLine r={r} open={open} onToggle={toggle} update={update} onJump={() => ws.select({ kind: 'rule', id: r.id })} /> : null }} />
      {(thing.kind === 'place' || thing.kind === 'value' || (thing.kind === 'piece' && objOf(def, thing).kind === 'piece')) && <StartList thing={thing} update={update} />}
    </div>
  )
}
