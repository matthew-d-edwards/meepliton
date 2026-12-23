// A total going over its best total: that player is finished for the round. The number is the total's own ("Best total not over"), read
// each time the block is made, so changing it there changes this rule.
import { ruleIdFor } from '../../rules/events'
import { bin, cmd, get, lit, ref } from '../../sentence/ast'
import { readTotal } from '../../total'
import { doneStep } from '../turn'
import type { BlockKind, Output } from '../types'
import { choice, opts, str } from './kit'

export const OVER = 'mech.over'

export const over: BlockKind = {
  kind: OVER, group: 'mech', title: 'Goes over', icon: '\u25B3', tip: 'A player whose total goes over its best total is finished for this round', derived: true,
  start: () => ({ set: {} }),
  controls: (d, s) => [choice('value', 'Total', opts(d.vars.filter(v => v.scope === 'player' && v.compute !== undefined)), str(s, 'value'))],
  generate(ctx, s): Output | { error: string } {
    const v = ctx.def.vars.find(x => x.id === str(s, 'value'))
    if (!v) return { error: 'The total is gone.' }
    const limit = readTotal(ctx.def, v)?.limit
    if (limit === undefined) return { error: 'Give the total a best total first.' }
    return { rules: [{ id: ctx.id('rules', ruleIdFor(ctx.def, { id: 'changes', of: `player.${v.id}` }, `${v.label || v.id} goes over`)), on: 'changed', of: `player.${v.id}`, if: bin('>', ref('new'), limit), do: [doneStep(ref('player')), cmd('log', bin('+', get(ref('player'), 'name'), lit(` goes over ${limit}.`)))] }] }
  },
}
