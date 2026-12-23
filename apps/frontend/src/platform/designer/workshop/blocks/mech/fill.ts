// "When every player has put one card in a shared place": the best card wins, its player scores (or takes the cards), and plays next. A trick,
// a round of War, a sealed bid: any move may have put the card there. One standing rule after each move, and one value that remembers each
// player's card.
import type { GameDefinition, RuleDef, VarDef } from '../../../../../engine/types'
import { namesIn } from '../movesOf'
import { validBlocks } from '../blockRead'
import { ORDER, numberProps, preferredNumber } from '../../total'
import { uniqueId } from '../../../fields'
import { buildItem } from '../../palette/items'
import { addBlock, type ModelResult } from '../blockModel'
import { afterTurnSteps } from '../turn'
import type { BlockKind, Output, Settings } from '../types'
import { bool, choice, columnsOf, hasZone, int, labelOf, mine, number, opts, pickZone, shared, str, yesno } from './kit'

export const FILL = 'mech.fill'

/** Numbers each player keeps that a rule can add to (not worked-out totals, not yes/no). */
export const scores = (d: GameDefinition): VarDef[] => (d.vars ?? []).filter(v => v.scope === 'player' && v.compute === undefined && typeof v.initial === 'number')

/** A card's text columns (suit, colour): what the winner may have to share with the first card. */
export const suitColumns = (d: GameDefinition): string[] => {
  const nums = numberProps(d)
  return columnsOf(d).filter(c => !nums.includes(c)).sort((a, b) => Number(!/suit|colou?r/i.test(a)) - Number(!/suit|colou?r/i.test(b)))
}
export const highNumber = (d: GameDefinition): string => (numberProps(d).includes(ORDER) ? ORDER : preferredNumber(d))

export const fill: BlockKind = {
  kind: FILL, group: 'mech', lib: 'cards', title: 'When everyone has played', icon: '\u2660', tip: 'When every player has put a card in a place, the highest wins it',
  start: d => {
    const place = pickZone(shared(d).filter(z => !d.components.some(c => c.zone === z.id)), /trick|spot|table|play|cent(re|er)/i)
    if (!place || mine(d).length === 0) return { reason: 'Add a hand and a pile first' }
    if (numberProps(d).length === 0) return { reason: 'Give a piece a number property first' }
    const score = scores(d)[0]?.id
    if (!score) return { reason: 'Add a value for each player first' }
    return { set: { place, number: highNumber(d), suit: suitColumns(d)[0] ?? '', gets: 'score', value: score, points: 1, to: pickZone(shared(d), /discard|won|taken/i, place), next: true } }
  },
  controls: (d, s) => [
    choice('place', 'When every player has put one in', opts(shared(d)), str(s, 'place')),
    choice('number', 'The highest', numberProps(d).map(p => ({ value: p, label: p })), str(s, 'number')),
    choice('suit', 'of the first card\u2019s', [{ value: '', label: 'Any card' }, ...suitColumns(d).map(c => ({ value: c, label: c }))], str(s, 'suit')),
    choice('gets', 'Its player', [{ value: 'score', label: 'Scores' }, { value: 'take', label: 'Takes the cards' }], str(s, 'gets', 'score')),
    ...(str(s, 'gets') === 'take' ? [choice('to', 'into', opts(mine(d)), str(s, 'to'))] : [
      number('points', 'Points', -1000000, 1000000, int(s, 'points', 1)),
      choice('value', 'of', opts(scores(d)), str(s, 'value')),
      choice('to', 'Cards go to', opts(shared(d).filter(z => z.id !== str(s, 'place'))), str(s, 'to')),
    ]),
    yesno('next', 'They play next', bool(s, 'next', true)),
  ],
  generate(ctx, s): Output | { error: string } {
    const d = ctx.def
    const place = str(s, 'place'); const num = str(s, 'number'); const suit = str(s, 'suit')
    const take = str(s, 'gets') === 'take'
    // Switching what the winner does switches where the cards may go: a hand to take them into, else a shared place.
    const to = !take ? str(s, 'to') : hasZone(d, str(s, 'to'), 'player') ? str(s, 'to') : pickZone(mine(d), /won|taken/i)
    if (!hasZone(d, place, 'shared')) return { error: 'Pick a shared place.' }
    if (!numberProps(d).includes(num)) return { error: 'Pick a number the cards have.' }
    if (suit !== '' && !columnsOf(d).includes(suit)) return { error: 'Pick a column the cards have.' }
    if (take ? !hasZone(d, to, 'player') : !hasZone(d, to, 'shared') || to === place) return { error: 'Pick where the cards go.' }
    if (!take && !scores(d).some(v => v.id === str(s, 'value'))) return { error: 'Pick a score.' }
    const played = ctx.id('vars', 'played')
    const none = -1000000
    const key = suit === '' ? `p.${played} == null ? ${none} : p.${played}.${num}` : `p.${played} == null ? ${none} : p.${played}.${suit} != led ? ${none} : p.${played}.${num}`
    const rule: RuleDef = {
      id: ctx.id('rules', 'everyoneHasPlayed'), on: 'acted', if: `count(${place}) > count(players, p => p.${played} != null)`,
      do: [
        `me.${played} = last(${place});`,
        `if (count(players, p => p.${played} != null) == count(players)) {`,
        ...(suit === '' ? [] : [`  var led = first(${place}).${suit};`]),
        `  var winner = maxBy(players, p => ${key});`,
        ...(take ? [`  move(${place}, winner.${to});`] : [`  winner.${str(s, 'value')} += ${int(s, 'points', 1)};`, `  move(${place}, ${to});`]),
        `  foreach (p in players) {\n    p.${played} = null;\n  }`,
        `  log(winner.name + " wins it.");`,
        ...(bool(s, 'next', true) ? ['  current = winner;'] : []),
        '}',
      ].join('\n'),
    }
    return { vars: [{ id: played, label: 'Played', scope: 'player', type: 'piece', initial: null, show: false }], rules: [rule] }
  },
}

/** The pile each player takes won cards into, when a full place is taken rather than scored. */
export const wonPile = (d: GameDefinition): string | undefined => { const to = validBlocks(d).find(b => b.kind === FILL && b.set.gets === 'take')?.set.to; return typeof to === 'string' ? to : undefined }

/** A shared place a card was just first played into, with no rule yet about it filling: the moment to ask. */
export function filledBy(prev: GameDefinition, next: GameDefinition): string | null {
  const was = new Set(validBlocks(prev).map(b => b.id))
  const made = validBlocks(next).find(b => b.kind === 'verb.play' && !was.has(b.id))
  const onto = made?.set.onto
  // A card that must match the last one there goes on a discard pile: nothing there fills up and is won.
  if (made?.set.at === 'last' && Array.isArray(made.set.match) && made.set.match.length > 0) return null
  return typeof onto === 'string' && canFill(next, onto) && !namesIn(next.setup).has(onto) ? onto : null
}
export const canFill = (d: GameDefinition, place: string): boolean => hasZone(d, place, 'shared') && !d.components.some(c => c.zone === place) && mine(d).length > 0 && numberProps(d).length > 0 && !validBlocks(d).some(b => b.kind === FILL && b.set.place === place)

export interface FillAnswer { place: string; number: string; suit: string; gets: 'score' | 'take'; points: number; /** Where scored cards go; '' makes a new Discard. Taken cards go to the taker's own won pile. */ to: string; next: boolean }

/** The answer written: the score and discard pile, or each player's won pile, made if the game has none; then the one rule. Each thing is listed. */
export function applyFill(def: GameDefinition, a: FillAnswer): { def: GameDefinition; message: string; also: string[] } | { error: string } {
  let cur = def
  const also: string[] = []
  const label = (id: string): string => labelOf(cur.zones, id)
  const set: Settings = { ...a, value: '' }
  also.push(`The highest ${a.number === ORDER ? 'rank' : a.number}${a.suit ? ` of the first card\u2019s ${a.suit}` : ''} wins it (a tie: the first seat)`)
  /** A new pile of this name, or the reason it cannot be made. */
  const pile = (whose: 'shared' | 'player', name: string): string | { error: string } => {
    const r = buildItem(cur, 'pile', {}, { kind: 'place', a: { whose, seen: 'public', label: name } })
    if (!r.ok) return { error: r.message }
    const id = r.def.zones.find(z => !cur.zones.some(x => x.id === z.id))?.id ?? ''
    cur = r.def
    also.push(`${name}: a new ${whose === 'shared' ? 'shared pile' : 'pile for each player'}`)
    return id
  }
  if (a.gets === 'score') {
    let value = scores(cur).find(v => /score|point/i.test(v.id))?.id ?? scores(cur)[0]?.id
    if (!value) {
      value = uniqueId('score', [...cur.vars.map(v => v.id), ...cur.zones.map(z => z.id), ...(cur.functions ?? []).map(f => f.id)])
      cur = { ...cur, vars: [...cur.vars, { id: value, label: 'Score', scope: 'player', initial: 0, show: true }] }
      also.push('Score: a number for each player, shown')
    }
    set.value = value
    also.push(`Its player scores ${a.points}`)
    const to = a.to || pile('shared', 'Discard')
    if (typeof to !== 'string') return to
    set.to = to
    also.push(`The cards in ${label(a.place)} go to ${label(to)}`)
  } else {
    const to = mine(cur).find(z => /won|taken/i.test(z.id + (z.label ?? '')) && !cur.components.some(c => c.zone === z.id))?.id ?? pile('player', 'Won')
    if (typeof to !== 'string') return to
    set.to = to
    also.push(`Its player takes the cards into their ${label(to)}`)
  }
  if (a.next) also.push('They play next')
  const r: ModelResult = addBlock(cur, FILL, set)
  if ('error' in r) return r
  // It runs before any end rule written earlier, so the last card is counted before the game is over; a turn's own step rules stay first.
  const mineRules = new Set(validBlocks(r.def).find(b => b.id === r.blockId)?.owns.rules ?? [])
  const rules = r.def.rules ?? []
  const out = { ...r.def, rules: afterTurnSteps(rules.filter(x => !mineRules.has(x.id)), rules.filter(x => mineRules.has(x.id))) }
  return { def: out, also, message: `Added: when every player has put one card in ${label(a.place)}. Also: ${also.join(' \u00B7 ')}.` }
}
