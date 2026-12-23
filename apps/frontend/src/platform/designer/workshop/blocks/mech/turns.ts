// Take turns: after the chosen actions the next player goes (clockwise or back), optionally skipping players with nothing left.
// Writes one rule that fires after an action, and a Pass button when asked. It never edits an action the designer wrote.
import type { ActionDef, GameDefinition, RuleDef } from '../../../../../engine/types'
import type { Question } from '../../recipes'
import type { BlockKind, Output } from '../types'
import { bool, choice, mine, opts, str, strs, text, yesno } from './kit'

/** An action that already moves the turn on (its own `current = ...`, a `next(...)`, or a goto) is left alone, so nobody goes twice. */
export const movesTurn = (a: ActionDef): boolean => /current\s*=|next\(|prev\(|"fn":"(next|prev)"|"name":"current"/.test(typeof a.effect === 'string' ? a.effect : JSON.stringify(a.effect))
/** What the Pass button this block makes does; an action that does only this is that button, and is not offered as something to pass after. */
const PASS_EFFECT = 'log(me.name + " passes.");'
const eligible = (d: GameDefinition): ActionDef[] => (d.actions ?? []).filter(a => !movesTurn(a) && a.effect !== PASS_EFFECT)

export const turns: BlockKind = {
  kind: 'mech.turns', group: 'mech', lib: 'turns', title: 'Take turns', icon: '\u21BB', tip: 'After an action the next player goes',
  start: d => ({ set: { actions: eligible(d).map(a => a.id), dir: 'next', skip: '', pass: eligible(d).length === 0 } }),
  controls: (d, s): Question[] => {
    const q: Question[] = []
    const list = eligible(d)
    if (list.length > 0) q.push({ id: 'actions', label: 'After', kind: 'multi', options: opts(list), default: strs(s, 'actions') })
    q.push(choice('dir', 'Order', [{ value: 'next', label: 'Clockwise' }, { value: 'prev', label: 'Back' }], str(s, 'dir', 'next')))
    q.push(choice('skip', 'Skip players with nothing in', [{ value: '', label: 'No one' }, ...opts(mine(d))], str(s, 'skip')))
    q.push(yesno('pass', 'Pass button', bool(s, 'pass', false)))
    return q
  },
  generate(ctx, s): Output | { error: string } {
    const known = new Set((ctx.def.actions ?? []).map(a => a.id))
    const chosen = strs(s, 'actions').filter(a => known.has(a))
    const out: Output = {}
    if (bool(s, 'pass', false)) {
      const id = ctx.id('actions', 'pass')
      out.actions = [{ id, label: 'Pass', params: [], require: [], effect: PASS_EFFECT }]
      chosen.push(id)
    }
    if (chosen.length === 0) return { error: 'Pick an action that ends a turn, or add a Pass button.' }
    const step = str(s, 'dir', 'next') === 'prev' ? 'prev' : 'next'
    const skip = str(s, 'skip')
    const zoneOk = skip === '' || (ctx.def.zones ?? []).some(z => z.id === skip && z.scope === 'player')
    if (!zoneOk) return { error: 'Pick a place that exists.' }
    const go = skip === ''
      ? `current = ${step}(me);`
      : `var who = ${step}(me);\nforeach (i in range(1, count(players))) {\n  if (count(who.${skip}) == 0) {\n    who = ${step}(who);\n  }\n}\ncurrent = who;`
    const rule: RuleDef = { id: ctx.id('rules', 'nextTurn'), on: 'acted', if: `contains([${chosen.map(text).join(', ')}], action)`, do: go }
    out.rules = [rule]
    return out
  },
}
