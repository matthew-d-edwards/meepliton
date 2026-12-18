// Score per piece: a value each player has that is worked out from the pieces they hold in a place (each one counts for a number
// on the piece, or for one). A derived value, so it is always right and the Winner tiles can read it like any other value.
import type { Expr, VarDef } from '../../../../../engine/types'
import type { BlockKind, Output } from '../types'
import { numberProps } from './winner'
import { choice, hasZone, mine, opts, pickZone, str } from './kit'

export const points: BlockKind = {
  kind: 'mech.points', group: 'mech', lib: 'score', title: 'Points per piece', icon: '\u2605', tip: 'Each player scores for the pieces they hold in a place',
  start: d => (mine(d).length === 0 ? { reason: 'Add a place for each player first' } : { set: { place: pickZone(mine(d), /won|taken|score|hand/i), prop: '' } }),
  controls: (d, s) => [
    choice('place', 'Pieces in', opts(mine(d)), str(s, 'place')),
    choice('prop', 'Each is worth', [{ value: '', label: '1 point' }, ...numberProps(d).map(p => ({ value: p, label: p }))], str(s, 'prop')),
  ],
  generate(ctx, s): Output | { error: string } {
    const place = str(s, 'place'); const prop = str(s, 'prop')
    if (!hasZone(ctx.def, place, 'player')) return { error: 'Pick a place that exists.' }
    const id = ctx.id('vars', 'points')
    const compute: Expr = prop === '' ? `count(player.${place})` : `sum(player.${place}, c => c.${prop})`
    const v: VarDef = { id, label: 'Points', scope: 'player', compute, show: true }
    return { vars: [v], score: `player.${id}` }
  },
}
