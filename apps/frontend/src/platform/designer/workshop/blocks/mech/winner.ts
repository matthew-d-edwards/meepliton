// "Winner" tiles. Each one writes small functions: the first is `who wins` (a list of players, called by the end rules),
// then a score for one player. When the game has no score of its own the same score becomes `result.score`.
import type { GameDefinition, VarDef } from '../../../../../engine/types'
import type { Question } from '../types'
import type { BlockKind, GenCtx, Output, Settings } from '../types'
import { findTotal, numberProps, pieces, preferredNumber, readTotal, totalVar, type Total } from '../../total'
import { playerValues } from './end'
import { validBlocks } from '../blockRead'
import { mine, opts, str } from './kit'

/** Winners are those whose score is the highest (or lowest). A tie is shared, ends in a draw (nobody wins), or goes to whoever has the most of another value. */
function winnersBody(score: string, best: 'max' | 'min', tie: string): string {
  const top = `filter(players, p => ${score}(p) == ${best}(map(players, q => ${score}(q))))`
  if (tie === '') return top
  if (tie === DRAW) return `count(${top}) == 1 ? ${top} : filter(players, p => false)`
  return `filter(${top}, p => ${tie}(p) == max(map(${top}, q => ${tie}(q))))`
}

function build(ctx: GenCtx, score: string, best: 'max' | 'min', scoreBody: string, tieBody: string): Output {
  const who = ctx.id('functions', 'gameWinners')
  const scoreId = ctx.id('functions', score)
  const tieId = tieBody !== '' && tieBody !== DRAW ? ctx.id('functions', 'tieBreak') : tieBody
  return {
    // The first function is the one the end rules call.
    functions: [
      { id: who, params: [], body: winnersBody(scoreId, best, tieId) },
      { id: scoreId, params: ['p'], body: scoreBody },
      ...(tieBody !== '' && tieBody !== DRAW ? [{ id: tieId, params: ['p'], body: `p.${tieBody}` }] : []),
    ],
    score: `${scoreId}(player)`,
  }
}

const DRAW = 'draw'
/** What happens when players tie, said on the card: they share the win, nobody wins, or the higher of another value does. */
const tieQ = (d: GameDefinition, s: Settings): Question => ({
  id: 'tie', label: 'If tied', kind: 'choice', default: str(s, 'tie'),
  options: [{ value: '', label: 'Share the win' }, { value: DRAW, label: 'Draw: nobody wins' }, ...opts(playerValues(d)).map(o => ({ value: o.value, label: `Most ${o.label} wins` }))],
})
const tieOk = (d: GameDefinition, t: string): boolean => t === '' || t === DRAW || hasValue(d, t)

const valueQ = (d: GameDefinition, s: Settings, label: string): Question => ({ id: 'value', label, kind: 'choice', options: opts(playerValues(d)), default: str(s, 'value') })

/** "Most" and "Fewest" can also count what is in a player's place, without a value made by hand: `count:hand`. */
const COUNT = 'count:'
const placeOfCount = (d: GameDefinition, value: string): string | null => {
  if (value.startsWith(COUNT)) return value.slice(COUNT.length)
  const v = d.vars.find(x => x.id === value); const t = v ? readTotal(d, v) : null
  return t && t.prop === '' ? t.place : null
}
/** "cards in Hand", or the value's own name. */
export const countedWords = (d: GameDefinition, value: string): string => {
  const place = placeOfCount(d, value)
  return place === null ? opts(playerValues(d)).find(v => v.value === value)?.label ?? value : `${pieces(d, place)} in ${opts(mine(d)).find(z => z.value === place)?.label ?? place}`
}
/** The value that adds up `t`: the one there is, else one made (and shown on the table). */
function totalOf(ctx: GenCtx, t: Total): { id: string; vars?: VarDef[] } {
  const found = findTotal(ctx.def, t)
  if (found) return { id: found.id }
  const id = ctx.id('vars', 'total')
  return { id, vars: [totalVar(ctx.def, id, t)] }
}
const hasValue = (d: GameDefinition, id: string): boolean => d.vars.some(v => v.id === id && v.scope === 'player')

/** "Most" and "Fewest" differ in one word: which end of the values wins. */
const byValue = (kind: string, title: string, icon: string, tip: string, of: string, best: 'max' | 'min'): BlockKind => ({
  kind, group: 'winner', title, icon, tip,
  start: d => {
    const v = playerValues(d); const places = mine(d)
    const hand = places.find(z => /hand/i.test(z.id)) ?? places[0]
    const value = v.find(x => /score|point/i.test(x.id))?.id ?? (hand ? COUNT + hand.id : v[0]?.id)
    return value ? { set: { value, tie: '' } } : { reason: 'Add a value for each player first' }
  },
  controls: (d, s): Question[] => {
    const now = placeOfCount(d, str(s, 'value'))
    const counts = mine(d).map(z => ({ value: COUNT + z.id, label: countedWords(d, COUNT + z.id) }))
    const values = opts(playerValues(d).filter(v => placeOfCount(d, v.id) === null))
    return [{ id: 'value', label: `${of} of`, kind: 'choice', options: [...values, ...counts], default: now === null ? str(s, 'value') : COUNT + now }, tieQ(d, s)]
  },
  generate(ctx, s): Output | { error: string } {
    const v = str(s, 'value'); const t = str(s, 'tie')
    const place = v.startsWith(COUNT) ? v.slice(COUNT.length) : null
    if (place === null ? !hasValue(ctx.def, v) : !(ctx.def.zones ?? []).some(z => z.id === place && z.scope === 'player')) return { error: 'Pick a value that exists.' }
    if (!tieOk(ctx.def, t)) return { error: 'Pick a tie value that exists.' }
    const count = place === null ? null : totalOf(ctx, { place, prop: '' })
    return { ...build(ctx, 'playerScore', best, `p.${count?.id ?? v}`, t), ...(count?.vars ? { vars: count.vars } : {}) }
  },
})
export const winMost = byValue('win.most', 'Most', '\u25B2', 'The player with the highest value wins', 'Most', 'max')
export const winFewest = byValue('win.fewest', 'Fewest', '\u25BC', 'The player with the lowest value wins', 'Fewest', 'min')

export const winPoints: BlockKind = {
  kind: 'win.points', group: 'winner', title: 'Highest total', icon: '\u03A3', tip: 'Add up a number on the pieces each player keeps in a place; the highest total wins, and each total shows on the table',
  start: d => {
    const places = mine(d)
    if (places.length === 0) return { reason: 'Add a place for each player first' }
    return { set: { place: places.find(z => /kept|won|taken|score|hand/i.test(z.id))?.id ?? places[0].id, prop: preferredNumber(d), tie: '' } }
  },
  controls: (d, s): Question[] => [
    { id: 'prop', label: 'Total of', kind: 'choice', options: [{ value: '', label: 'How many pieces' }, ...numberProps(d).map(p => ({ value: p, label: p }))], default: str(s, 'prop') },
    { id: 'place', label: 'In', kind: 'choice', options: opts(mine(d)), default: str(s, 'place') },
    tieQ(d, s),
  ],
  generate(ctx, s): Output | { error: string } {
    const z = str(s, 'place'); const prop = str(s, 'prop'); const tie = str(s, 'tie')
    if (!(ctx.def.zones ?? []).some(x => x.id === z && x.scope === 'player')) return { error: 'Pick a place that exists.' }
    if (!tieOk(ctx.def, tie)) return { error: 'Pick a tie value that exists.' }
    // The running total is a value each player has, worked out from what they keep and shown on the table; the winner reads it like any value.
    // One the designer already made (the same place and number) is read as it is; otherwise this makes it.
    const total = totalOf(ctx, { place: z, prop })
    return { ...build(ctx, 'playerScore', 'max', `p.${total.id}`, tie), ...(total.vars ? { vars: total.vars } : {}) }
  },
}

/** "Whoever ends it" and "Nobody": the winner said outright, for the ends whose condition does not say it. */
const outright = (kind: string, title: string, icon: string, tip: string, body: string): BlockKind => ({
  kind, group: 'winner', title, icon, tip,
  start: () => ({ set: {} }),
  controls: () => [],
  generate: ctx => ({ functions: [{ id: ctx.id('functions', 'gameWinners'), params: [], body }] }),
})
export const winEnder = outright('win.ender', 'Whoever ends it', '\u2460', 'The player whose move ends the game wins', '[me]')
export const winNobody = outright('win.nobody', 'No winner', '\u2205', 'The game ends with no winner', 'filter(players, p => false)')

/** Numbers that belong to the whole game (not to each player): what players are judged against. */
const sharedNumbers = (d: GameDefinition): { id: string; label?: string }[] => (d.vars ?? []).filter(v => v.scope === 'shared' && (v.type === undefined || v.type === 'number' || v.type === 'any'))

/** "Best total not over" of a player's value, when it is a total that has one. */
export const totalLimit = (d: GameDefinition, id: string): number | undefined => { const v = d.vars.find(x => x.id === id); return v ? readTotal(d, v)?.limit : undefined }
/** Not over this: the total's own limit, else what the block was given. */
export const capOf = (d: GameDefinition, s: Settings): number | undefined => totalLimit(d, str(s, 'value')) ?? (s.cap === undefined ? undefined : Math.trunc(Number(s.cap)))

/** Everyone whose value is higher than one for the whole game wins; not those over a limit. One player's win never costs another's. */
export const winBeats: BlockKind = {
  kind: 'win.beats', group: 'winner', title: 'Beats a total', derived: true, icon: '\u2265', tip: 'Everyone whose number is higher than the game\u2019s own number wins, if not over a limit; several can win',
  start: d => {
    const theirs = playerValues(d)
    // A counter a block keeps (the round) is not something to beat.
    const against = sharedNumbers(d).filter(v => !validBlocks(d).some(b => b.kind.startsWith('end.') && b.owns.vars?.includes(v.id)))
    if (theirs.length === 0) return { reason: 'Add a value for each player first' }
    if (against.length === 0) return { reason: 'Add a total for a shared place first' }
    const value = theirs.find(x => /total|score|point/i.test(x.id)) ?? theirs[0]
    return { set: { value: value.id, against: against[0].id, over: true } }
  },
  controls: (d, s): Question[] => [
    valueQ(d, s, 'Everyone whose'),
    { id: 'against', label: 'is more than', kind: 'choice', options: opts(sharedNumbers(d)), default: str(s, 'against') },
    ...(totalLimit(d, str(s, 'value')) === undefined ? [{ id: 'cap', label: 'Not over', kind: 'number' as const, min: -1000000, max: 1000000, default: capOf(d, s) ?? null }] : []),
    ...(capOf(d, s) === undefined ? [] : [{ id: 'over', label: 'Everyone not over wins if it goes over', kind: 'yesno' as const, default: s.over !== false }]),
  ],
  generate(ctx, s): Output | { error: string } {
    const v = str(s, 'value'); const a = str(s, 'against'); const cap = capOf(ctx.def, s)
    if (!hasValue(ctx.def, v)) return { error: 'Pick a value that exists.' }
    if (!sharedNumbers(ctx.def).some(x => x.id === a)) return { error: 'Pick a game value that exists.' }
    const who = ctx.id('functions', 'gameWinners')
    const beats = `p.${v} > ${a}`
    return { functions: [{ id: who, params: [], body: `filter(players, p => ${cap === undefined ? beats : `p.${v} <= ${cap} and (${s.over !== false ? `${a} > ${cap} or ` : ''}${beats})`})` }] }
  },
}

export const WINNER_KINDS: BlockKind[] = [winMost, winFewest, winPoints, winBeats, winEnder, winNobody]
