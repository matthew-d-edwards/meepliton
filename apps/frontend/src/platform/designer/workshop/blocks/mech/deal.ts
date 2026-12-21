// Deal: shuffle a pile and give every player the same number, when the game starts.
// Writes two start statements (tagged by the model); nothing else.
import type { Stmt } from '../../../../../engine/types'
import { cmd, get, ref } from '../../sentence/ast'
import { dealFromTop } from '../../sentence/patterns'
import type { BlockKind, Output } from '../types'
import { bool, choice, hasZone, int, mine, number, opts, pickZone, shared, str, yesno } from './kit'

export const deal: BlockKind = {
  kind: 'mech.deal', group: 'mech', lib: 'cards', title: 'Deal', icon: '\u25A6', tip: 'Give every player the same number of pieces from a pile when the game starts',
  start: d => {
    if (shared(d).length === 0 || mine(d).length === 0) return { reason: 'Add a hand and a pile first' }
    return { set: { from: pickZone(shared(d), /deck|draw|pile|stock/i), to: pickZone(mine(d), /hand/i), n: 5, shuffle: true } }
  },
  controls: (d, s) => [
    choice('from', 'From', opts(shared(d)), str(s, 'from')),
    choice('to', 'To each', opts(mine(d)), str(s, 'to')),
    number('n', 'How many', 1, 100, int(s, 'n', 5)),
    yesno('shuffle', 'Shuffle first', bool(s, 'shuffle', true)),
  ],
  generate(ctx, s): Output | { error: string } {
    const from = str(s, 'from'); const to = str(s, 'to'); const n = Math.max(1, int(s, 'n', 5))
    if (!hasZone(ctx.def, from, 'shared')) return { error: 'Pick a pile that exists.' }
    if (!hasZone(ctx.def, to, 'player')) return { error: 'Pick a hand that exists.' }
    const setup: Stmt[] = []
    if (bool(s, 'shuffle', true)) setup.push(cmd('shuffle', ref(from)))
    setup.push({ op: 'foreach', var: 'p', in: ref('players'), do: [dealFromTop(ref(from), get(ref('p'), to), n)] })
    return { setup }
  },
}
