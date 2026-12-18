// Draw up to N: an action that tops a hand up to a number.
import type { ActionDef } from '../../../../../engine/types'
import type { BlockKind, Output } from '../types'
import { choice, hasZone, int, labelOf, mine, number, opts, pickZone, shared, str } from './kit'

export const drawUp: BlockKind = {
  kind: 'mech.drawup', group: 'mech', lib: 'cards', title: 'Draw up to', icon: '\u25BD', tip: 'An action that fills a hand up to a number from a pile',
  start: d => {
    if (shared(d).length === 0 || mine(d).length === 0) return { reason: 'Add a hand and a pile first' }
    return { set: { from: pickZone(shared(d), /deck|draw|pile|stock/i), to: pickZone(mine(d), /hand/i), n: 5 } }
  },
  controls: (d, s) => [
    choice('from', 'From', opts(shared(d)), str(s, 'from')),
    choice('to', 'Into', opts(mine(d)), str(s, 'to')),
    number('n', 'Up to', 1, 100, int(s, 'n', 5)),
  ],
  generate(ctx, s): Output | { error: string } {
    const from = str(s, 'from'); const to = str(s, 'to'); const n = Math.max(1, int(s, 'n', 5))
    if (!hasZone(ctx.def, from, 'shared')) return { error: 'Pick a pile that exists.' }
    if (!hasZone(ctx.def, to, 'player')) return { error: 'Pick a hand that exists.' }
    const action: ActionDef = {
      id: ctx.id('actions', 'drawUp'), label: `Draw up to ${n}`, params: [],
      require: [
        { when: `count(me.${to}) < ${n}`, message: `${labelOf(ctx.def.zones ?? [], to)} is full.` },
        { when: `count(${from}) > 0`, message: `${labelOf(ctx.def.zones ?? [], from)} is empty.` },
      ],
      effect: `move(take(reverse(${from}), ${n} - count(me.${to})), me.${to});`,
    }
    return { actions: [action] }
  },
}
