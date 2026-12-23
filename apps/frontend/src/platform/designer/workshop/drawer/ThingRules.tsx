// What a thing is in: two short lists, "Players can…" (moves that use it) and "When…" (rules that react to it). They are a filtered view
// of the game's one list of moves and rules; a line opens in place with the same editor the Rules page uses.
import { useMemo } from 'react'
import { touching } from '../blocks/movesOf'
import { useWorkshop } from '../ctx'
import type { MenuEntry } from '../menus'
import type { Thing } from '../model'
import { BUTTON, runCan, stay } from '../rules/addMove'
import { canDoOf, endsOf, eventsOf } from '../sentence/objectMenu'
import { MoveLine, RuleLine, Update } from './Lines'
import { Plus, Section } from './Section'
import { StartList, objOf } from './StartList'
import './drawer.css'



export function ThingRules({ thing, update }: { thing: Thing; update: Update }) {
  const ws = useWorkshop()
  const { def } = ws
  const { moves, rules } = useMemo(() => touching(def, thing), [def, thing])
  const can = useMemo(() => canDoOf(def, objOf(def, thing)), [def, thing])
  // What the thing raises, and the ways it can end the game: the same entries Game end's "+" lists.
  const events = useMemo(() => { const o = objOf(def, thing); const ev = eventsOf(def, o); return [...ev, ...endsOf(def, o).filter(e => !ev.some(x => x.id === e.id))] }, [def, thing])
  const entry = (id: string, label: string): MenuEntry => ({ id, label, group: 'add' })
  const canPlus: Plus = {
    entries: [...can.map(e => (e.adds ? { ...entry(e.id, e.label), disabled: 'needs a die', fix: 'Add a die' } : { ...entry(e.id, e.label), ...(e.detail ? { detail: e.detail } : {}) })), { ...entry(BUTTON.id, BUTTON.label), detail: BUTTON.detail }],
    run: id => {
      const e = id === BUTTON.id ? BUTTON : can.find(x => x.id === id)
      if (e) runCan(ws, e, ws.stageHint, true)
    },
  }
  const whenPlus: Plus = {
    // A dealer-like place keeps drawing by itself: that is what such a place is for, so it comes first.
    entries: [...events].sort((a, b) => Number(b.id === 'keep') - Number(a.id === 'keep')).map(e => entry(e.id, e.phrase)),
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
