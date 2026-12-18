// Bid a number: an action where a player names a whole number up to a limit, kept as a value of theirs.
import type { ActionDef, VarDef } from '../../../../../engine/types'
import type { BlockKind, Output } from '../types'
import { bool, int, number, yesno } from './kit'

export const bid: BlockKind = {
  kind: 'mech.bid', group: 'mech', lib: 'score', title: 'Bid', icon: '\u2116', tip: 'Each player names a number, kept as a value',
  start: () => ({ set: { max: 10, secret: false } }),
  controls: (_d, s) => [number('max', 'Highest', 1, 1000, int(s, 'max', 10)), yesno('secret', 'Hidden from others', bool(s, 'secret', false))],
  generate(ctx, s): Output | { error: string } {
    const max = Math.max(1, int(s, 'max', 10))
    const id = ctx.id('vars', 'bid')
    const v: VarDef = { id, label: 'Bid', scope: 'player', initial: null, show: true, ...(bool(s, 'secret', false) ? { visibility: 'owner' as const } : {}) }
    // A number input has no `from`; the engine reads `kind`, `min` and `max` (format 15.1).
    const action = {
      id: ctx.id('actions', 'bid'), label: 'Bid', params: [{ name: 'amount', label: 'Your bid', kind: 'number', min: '0', max: String(max) }], require: [],
      effect: `me.${id} = amount;\nlog(me.name + " bids.");`,
    } as unknown as ActionDef
    return { vars: [v], actions: [action] }
  },
}
