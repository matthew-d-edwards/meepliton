// "Winner" tiles. Each one writes small functions: the first is `who wins` (a list of players, called by the end rules),
// then a score for one player. When the game has no score of its own the same score becomes `result.score`.
import type { GameDefinition } from '../../../../../engine/types'
import { isNumberValue } from '../../../../../engine/values'
import type { Question } from '../../recipes'
import type { BlockKind, GenCtx, Output, Settings } from '../types'
import { optionsOf, playerPlaces, playerValues } from './end'

const str = (s: Settings, k: string): string => String(s[k] ?? '')

/** Piece properties with a number in them, across every piece type. */
export function numberProps(d: GameDefinition): string[] {
  const out = new Set<string>()
  const scan = (o: Record<string, unknown> | undefined): void => { for (const [k, v] of Object.entries(o ?? {})) if (typeof v === 'number' || (Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'number'))) out.add(k) }
  for (const c of d.components) {
    scan(c.props)
    scan(c.product as Record<string, unknown> | undefined)
    for (const it of c.items ?? []) scan(it.props as Record<string, unknown> | undefined)
    for (const v of c.vars ?? []) if (isNumberValue(v)) out.add(v.id)
  }
  return [...out]
}

/** Winners are those whose score is the highest (or lowest), then, if asked, those among them with the best tie-break. */
function winnersBody(score: string, best: 'maxOf' | 'minOf', tie: string | null): string {
  const top = `filter(players, p => ${score}(p) == ${best}(map(players, q => ${score}(q))))`
  if (!tie) return top
  return `filter(${top}, p => ${tie}(p) == maxOf(map(${top}, q => ${tie}(q))))`
}

function build(ctx: GenCtx, score: string, best: 'maxOf' | 'minOf', scoreBody: string, tieBody: string | null): Output {
  const who = ctx.id('functions', 'gameWinners')
  const scoreId = ctx.id('functions', score)
  const tieId = tieBody ? ctx.id('functions', 'tieBreak') : null
  return {
    // The first function is the one the end rules call.
    functions: [
      { id: who, params: [], body: winnersBody(scoreId, best, tieId) },
      { id: scoreId, params: ['p'], body: scoreBody },
      ...(tieId && tieBody ? [{ id: tieId, params: ['p'], body: tieBody }] : []),
    ],
    score: `${scoreId}(player)`,
  }
}

const valueQ = (d: GameDefinition, s: Settings, label: string): Question => ({ id: 'value', label, kind: 'choice', options: optionsOf(playerValues(d)), default: str(s, 'value') })
const startValue = (d: GameDefinition): { set: Settings } | { reason: string } => {
  const v = playerValues(d)
  return v.length === 0 ? { reason: 'Add a value for each player first' } : { set: { value: (v.find(x => /score|point/i.test(x.id)) ?? v[0]).id, tie: '' } }
}
const hasValue = (d: GameDefinition, id: string): boolean => d.vars.some(v => v.id === id && v.scope === 'player')

export const winMost: BlockKind = {
  kind: 'win.most', group: 'winner', title: 'Most', icon: '\u25B2', tip: 'The player with the highest value wins',
  start: startValue,
  controls: (d, s): Question[] => [
    valueQ(d, s, 'Most'),
    { id: 'tie', label: 'Tie: most', kind: 'choice', options: [{ value: '', label: 'Share the win' }, ...optionsOf(playerValues(d))], default: str(s, 'tie') },
  ],
  generate(ctx, s): Output | { error: string } {
    const v = str(s, 'value'); const t = str(s, 'tie')
    if (!hasValue(ctx.def, v)) return { error: 'Pick a value that exists.' }
    if (t && !hasValue(ctx.def, t)) return { error: 'Pick a tie value that exists.' }
    return build(ctx, 'playerScore', 'maxOf', `p.${v}`, t ? `p.${t}` : null)
  },
}

export const winFewest: BlockKind = {
  kind: 'win.fewest', group: 'winner', title: 'Fewest', icon: '\u25BC', tip: 'The player with the lowest value wins',
  start: startValue,
  controls: (d, s): Question[] => [
    valueQ(d, s, 'Fewest'),
    { id: 'tie', label: 'Tie: most', kind: 'choice', options: [{ value: '', label: 'Share the win' }, ...optionsOf(playerValues(d))], default: str(s, 'tie') },
  ],
  generate(ctx, s): Output | { error: string } {
    const v = str(s, 'value'); const t = str(s, 'tie')
    if (!hasValue(ctx.def, v)) return { error: 'Pick a value that exists.' }
    if (t && !hasValue(ctx.def, t)) return { error: 'Pick a tie value that exists.' }
    return build(ctx, 'playerScore', 'minOf', `p.${v}`, t ? `p.${t}` : null)
  },
}

export const winPoints: BlockKind = {
  kind: 'win.points', group: 'winner', title: 'Points per piece', icon: '\u2605', tip: 'Add up a number on each piece a player has in a place; the highest total wins',
  start: d => {
    const places = playerPlaces(d); const props = numberProps(d)
    if (places.length === 0) return { reason: 'Add a place for each player first' }
    if (props.length === 0) return { reason: 'Give a piece a number property first' }
    return { set: { place: places[0].id, prop: props.find(p => /point|score|value/i.test(p)) ?? props[0] } }
  },
  controls: (d, s): Question[] => [
    { id: 'place', label: 'Pieces in', kind: 'choice', options: optionsOf(playerPlaces(d)), default: str(s, 'place') },
    { id: 'prop', label: 'Points from', kind: 'choice', options: numberProps(d).map(p => ({ value: p, label: p })), default: str(s, 'prop') },
  ],
  generate(ctx, s): Output | { error: string } {
    const z = str(s, 'place'); const prop = str(s, 'prop')
    if (!(ctx.def.zones ?? []).some(x => x.id === z && x.scope === 'player')) return { error: 'Pick a place that exists.' }
    if (!prop) return { error: 'Pick a property.' }
    return build(ctx, 'playerScore', 'maxOf', `sum(p.${z}, c => c.${prop})`, null)
  },
}

export const WINNER_KINDS: BlockKind[] = [winMost, winFewest, winPoints]
