// Secret pick, then reveal: everyone chooses a piece from their hand without the others seeing; when the last one is in,
// all are turned over into a shared place together. A pick can be changed until then. Only the hand and the place are chosen;
// the picks live in values the block makes (`picked` while hidden, `revealed` after, so rules can compare them).
import type { ActionDef, VarDef } from '../../../../../engine/types'
import type { BlockKind, Output } from '../types'
import { choice, hasZone, labelOf, mine, opts, pickZone, shared, str, text } from './kit'
import { PASS_TURN } from '../turn'

export const reveal: BlockKind = {
  kind: 'mech.reveal', group: 'mech', lib: 'turns', title: 'Secret pick', icon: '\u25C8', tip: 'Everyone picks a piece in secret; all are revealed together',
  start: d => {
    if (shared(d).length === 0 || mine(d).length === 0) return { reason: 'Add a hand and a pile first' }
    return { set: { from: pickZone(mine(d), /hand/i), to: pickZone(shared(d), /table|reveal|play|centre|center|discard/i, pickZone(shared(d), /deck|draw|stock/i)) } }
  },
  controls: (d, s) => [choice('from', 'Pick from', opts(mine(d)), str(s, 'from')), choice('to', 'Reveal to', opts(shared(d)), str(s, 'to'))],
  generate(ctx, s): Output | { error: string } {
    const from = str(s, 'from'); const to = str(s, 'to')
    if (!hasZone(ctx.def, from, 'player')) return { error: 'Pick a hand that exists.' }
    if (!hasZone(ctx.def, to, 'shared')) return { error: 'Pick a place that exists.' }
    const picked = ctx.id('vars', 'picked')
    const shown = ctx.id('vars', 'revealed')
    const vars: VarDef[] = [
      { id: picked, label: 'Picked', scope: 'player', type: 'piece', initial: null, visibility: 'owner', show: false },
      { id: shown, label: 'Revealed', scope: 'player', type: 'piece', initial: null, show: false },
    ]
    const action: ActionDef = {
      id: ctx.id('actions', 'pick'), label: 'Pick', params: [{ name: 'card', label: 'Piece', from: `me.${from}` }], require: [],
      effect: [
        `me.${picked} = card;`,
        `if (count(filter(players, p => p.${picked} != null)) == count(players)) {`,
        '  foreach (p in players) {',
        `    p.${shown} = p.${picked};`,
        `    move(p.${picked}, ${to});`,
        `    p.${picked} = null;`,
        '  }',
        `  log(${text(`Everyone reveals their pick in ${labelOf(ctx.def.zones ?? [], to)}.`)});`,
        '} else {',
        '  log(me.name + " has picked.");',
        '}',
        PASS_TURN,
      ].join('\n'),
    }
    return { vars, actions: [action] }
  },
}
