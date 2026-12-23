// The one "Winner" block. It writes small functions: the first is `who wins` (a list of players, called by the end rules),
// then a score for one player. When the game has no score of its own the same score becomes `result.score`.
import type { GameDefinition, VarDef } from '../../../../../engine/types'
import type { Question } from '../types'
import type { BlockKind, GenCtx, Output, Settings } from '../types'
import { findTotal, numberProps, pieces, preferredNumber, readTotal, totalVar, type Total } from '../../total'
import { playerValues } from './end'
import { wonPile } from './fill'
import { zoneLabel } from '../../sentence/env'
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
/** What is compared (`of`): a value's id, what is in a player's place (`count:hand`), or a number added up over it (`sum:won:points`). */
const COUNT = 'count:'
const SUM = 'sum:'
const totalFrom = (of: string): Total | null => {
  const [how, place, prop] = of.split(':')
  return how === 'count' ? { place, prop: '' } : how === 'sum' ? { place, prop: prop ?? '' } : null
}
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

/** Numbers that belong to the whole game (not to each player): what players are judged against. */
const sharedNumbers = (d: GameDefinition): { id: string; label?: string }[] => (d.vars ?? []).filter(v => v.scope === 'shared' && (v.type === undefined || v.type === 'number' || v.type === 'any'))
/** "Best total not over" of a player's value, when it is a total that has one. */
export const totalLimit = (d: GameDefinition, id: string): number | undefined => { const v = d.vars.find(x => x.id === id); return v ? readTotal(d, v)?.limit : undefined }
/** Not over this: the total's own limit, else what the block was given. */
export const capOf = (d: GameDefinition, s: Settings): number | undefined => totalLimit(d, str(s, 'of')) ?? (s.cap === undefined ? undefined : Math.trunc(Number(s.cap)))

/** The score or point value, else the pieces left in hand, else any value. */
const usualOf = (d: GameDefinition): string | undefined => {
  const v = playerValues(d); const hand = mine(d).find(z => /hand/i.test(z.id)) ?? mine(d)[0]
  return v.find(x => /score|point/i.test(x.id))?.id ?? (hand ? COUNT + hand.id : v[0]?.id)
}

/** What "beats" starts with, or why it cannot be used. */
function beatsStart(d: GameDefinition): { set: Settings } | { reason: string } {
  const theirs = playerValues(d)
  // A counter a block keeps (the round) is not something to beat.
  const against = sharedNumbers(d).filter(v => !validBlocks(d).some(b => (b.kind === 'round' || b.kind.startsWith('end.')) && b.owns.vars?.includes(v.id)))
  if (theirs.length === 0) return { reason: 'Add a value for each player first' }
  if (against.length === 0) return { reason: 'Add a total for a shared place first' }
  const value = theirs.find(x => /total|score|point/i.test(x.id)) ?? theirs[0]
  return { set: { who: 'beats', of: value.id, against: against[0].id, over: true } }
}

export interface WinAnswer { label: string; set: Settings; cap?: number }
/** The one list of ways to say who wins that this game can offer now, for the question and for Rules. */
export function winAnswers(d: GameDefinition): WinAnswer[] {
  const best = (of: string | undefined, way = 'most'): Settings => ({ who: 'best', ...(of ? { of } : {}), best: way, tie: '' })
  const out: WinAnswer[] = []
  const hands = mine(d)
  const prop = preferredNumber(d)
  const keep = hands.find(z => /kept|won|taken|score|hand/i.test(z.id))?.id ?? hands[0]?.id
  const total = prop && keep ? [{ label: 'Highest total', set: best(`${SUM}${keep}:${prop}`) }] : []
  const nobody: WinAnswer = { label: 'No winner', set: { who: 'nobody' } }
  const ender: WinAnswer = { label: 'Whoever ends it', set: { who: 'ender' } }
  // A game that ends with pieces still out is usually won by who has fewest (or most) left.
  const left = validBlocks(d).some(b => b.kind === 'end.nobody' || (b.kind === 'end.empty' && d.zones.some(z => z.id === b.set.place && z.scope === 'shared'))) ? usualOf(d) : undefined
  if (left) {
    const what = countedWords(d, left)
    const two = [{ label: `Fewest ${what} wins`, set: best(left, 'fewest') }, { label: `Most ${what} wins`, set: best(left) }]
    // Fewest comes first only for pieces left over, never for a score.
    return [...(placeOfCount(d, left) === null ? two.reverse() : two), ...total, nobody, ender]
  }
  // Where a piece getting somewhere ends it, that player may simply win.
  const there: WinAnswer[] = validBlocks(d).some(b => b.kind === 'end.all' && b.set.one === true) ? [{ label: 'The player who gets there', set: { who: 'there' } }] : []
  const beats = beatsStart(d)
  if ('set' in beats) {
    const against = d.vars.find(v => v.id === beats.set.against)
    const place = against ? readTotal(d, against)?.place : undefined
    out.push({ label: `Everyone who beats ${place ? zoneLabel(d, place) : 'the game'}\u2019s total`, set: beats.set, cap: capOf(d, beats.set) })
  }
  const values = playerValues(d).filter(v => placeOfCount(d, v.id) === null)
  const score = values.find(v => /score|point/i.test(v.id)) ?? values[0]
  // Cards taken into a pile of their own are what is counted; else the highest total of a number on them.
  const won = wonPile(d)
  if (score) out.push({ label: `Most ${score.label || score.id}`, set: best(score.id) })
  else if (!won && total.length === 0) out.push({ label: 'Most score', set: best(usualOf(d)) })
  if (won) out.unshift({ label: `Most cards in ${zoneLabel(d, won)}`, set: best(`${COUNT}${won}`) })
  else out.push(...total)
  return [...out, ...there, nobody, ender]
}

/** The words a chosen way to win goes by on its card and in messages. */
const winTitle = (d: GameDefinition, s: Settings): string => (s.who === 'beats' ? 'Beats a total' : s.who === 'there' ? 'The player who gets there' : s.who === 'ender' ? 'Whoever ends it' : s.who === 'nobody' ? 'No winner' : str(s, 'of').startsWith(SUM) && s.best !== 'fewest' ? 'Highest total' : `${s.best === 'fewest' ? 'Fewest' : 'Most'} ${countedWords(d, str(s, 'of'))}`)

export const winKind: BlockKind = {
  kind: 'win', group: 'winner', title: 'Winner', icon: '\u2605', tip: 'Who wins when the game ends', derived: true,
  line: winTitle,
  start: d => {
    const of = usualOf(d)
    return of ? { set: { who: 'best', of, best: 'most', tie: '' } } : { reason: 'Add a value for each player first' }
  },
  controls: (d, s): Question[] => {
    const of = str(s, 'of')
    const values = opts(playerValues(d))
    if (s.who === 'beats') {
      return [
        { id: 'of', label: 'Everyone whose', kind: 'choice', options: values, default: of },
        { id: 'against', label: 'is more than', kind: 'choice', options: opts(sharedNumbers(d)), default: str(s, 'against') },
        ...(totalLimit(d, of) === undefined ? [{ id: 'cap', label: 'Not over', kind: 'number' as const, min: -1000000, max: 1000000, default: capOf(d, s) ?? null }] : []),
        ...(capOf(d, s) === undefined ? [] : [{ id: 'over', label: 'Everyone not over wins if it goes over', kind: 'yesno' as const, default: s.over !== false }]),
      ]
    }
    if (s.who !== 'best') return []
    const now = placeOfCount(d, of)
    const counted = [
      ...values.filter(v => placeOfCount(d, v.value) === null),
      ...opts(mine(d)).flatMap(z => [{ value: COUNT + z.value, label: countedWords(d, COUNT + z.value) }, ...numberProps(d).map(p => ({ value: `${SUM}${z.value}:${p}`, label: `total ${p} in ${z.label}` }))]),
    ]
    return [
      { id: 'best', label: 'Wins', kind: 'choice', look: 'buttons', options: [{ value: 'most', label: 'Most' }, { value: 'fewest', label: 'Fewest' }], default: 'most' },
      { id: 'of', label: 'Of', kind: 'choice', options: counted, default: now === null ? of : COUNT + now },
      { id: 'tie', label: 'If tied', kind: 'choice', default: str(s, 'tie'), options: [{ value: '', label: 'Share the win' }, { value: DRAW, label: 'Draw: nobody wins' }, ...values.map(o => ({ value: o.value, label: `Most ${o.label} wins` }))] },
    ]
  },
  generate(ctx, s): Output | { error: string } {
    const who = (body: string): Output => ({ functions: [{ id: ctx.id('functions', 'gameWinners'), params: [], body }] })
    if (s.who === 'ender') return who('[me]')
    // The end rule names them itself.
    if (s.who === 'there') return {}
    if (s.who === 'nobody') return who('filter(players, p => false)')
    const of = str(s, 'of'); const tie = str(s, 'tie')
    if (s.who === 'beats') {
      const a = str(s, 'against'); const cap = capOf(ctx.def, s)
      if (!hasValue(ctx.def, of)) return { error: 'Pick a value that exists.' }
      if (!sharedNumbers(ctx.def).some(x => x.id === a)) return { error: 'Pick a game value that exists.' }
      const beats = `p.${of} > ${a}`
      return who(`filter(players, p => ${cap === undefined ? beats : `p.${of} <= ${cap} and (${s.over !== false ? `${a} > ${cap} or ` : ''}${beats})`})`)
    }
    // A count or a total is a value each player has, worked out from what they keep; one already made is read as it is.
    const t = totalFrom(of)
    if (t ? !(ctx.def.zones ?? []).some(z => z.id === t.place && z.scope === 'player') : !hasValue(ctx.def, of)) return { error: 'Pick a value that exists.' }
    if (tie !== '' && tie !== DRAW && !hasValue(ctx.def, tie)) return { error: 'Pick a tie value that exists.' }
    const total = t ? totalOf(ctx, t) : null
    return { ...build(ctx, 'playerScore', s.best === 'fewest' ? 'min' : 'max', `p.${total?.id ?? of}`, tie), ...(total?.vars ? { vars: total.vars } : {}) }
  },
}
