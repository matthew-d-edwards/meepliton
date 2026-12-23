// What a move, a button and a roll do besides moving pieces: rows that change a value ("Score: add Turn total"), each always, where a piece
// arrives, or when the die shows something, and then whose turn it is. One row shape, one writer, one summed cost test, one question.
import type { GameDefinition } from '../../../../../engine/types'
import { PASS_TURN } from '../turn'
import { singular } from '../../sentence/picks'
import { spaced } from '../../sentence/words'
import type { Option, Question, Settings } from '../types'
import type { DieSet } from '../../sentence/dice'

export type Cmp = 'is' | 'atLeast' | 'atMost'
export const CMPS: { value: Cmp; label: string; op: string; words: string }[] = [{ value: 'is', label: 'exactly', op: '==', words: '' }, { value: 'atLeast', label: 'at least', op: '>=', words: ' or more' }, { value: 'atMost', label: 'at most', op: '<=', words: ' or less' }]
/** When a row happens: always, where a piece arrives (`at`; only `on` spaces numbered from 1, a painted `kind` or the `last`), or when the die `shows`. */
export interface When { at?: string; shows?: number; cmp?: Cmp; on?: number[]; kind?: string; last?: boolean }
export const onSpace = (f: When): boolean => f.on !== undefined || f.kind !== undefined || !!f.last
/** `how`: '' not chosen yet, `add` or `set` the number `n`, the die (`ROLL`) or another value added, or `END` (their turn ends; no `value`). */
export interface Fx extends When { value: string; how: string; n: number; need?: boolean; each?: Each }
/** "for each": `n` times as many pieces of a kind ('' any) as are next to the space it lands on (`next`, or `around` with corners) or in a place. */
export interface Each { whose: 'own' | 'any' | 'other'; piece: string; where: string }
export const WHOSE = [{ value: 'own', label: 'their own' }, { value: 'any', label: 'any' }, { value: 'other', label: 'another player\u2019s' }]

/** The spaces next to space `s`: along the board's links, or on a square grid by rows and columns (`all`: corners too). */
export function around(d: GameDefinition, board: string, s: string, all = false): string {
  const g = d.boards?.find(b => b.id === board)?.generate
  if (g?.kind !== 'grid' || (!all && !g.diagonals)) return `linked(${s})`
  return `filter(spaces(${board}), n => n != ${s} and ${all ? `abs(n.row - ${s}.row) <= 1 and abs(n.col - ${s}.col) <= 1` : `abs(n.row - ${s}.row) + abs(n.col - ${s}.col) == 1`})`
}

/** How many there are, as rule text; '' when the places do not fit. `to` names the space landed on. */
function countOf(d: GameDefinition, e: Each, at = ''): string {
  const zone = d.zones.find(z => z.id === e.where)
  if (!zone && !d.boards?.some(b => b.id === at)) return ''
  const tests = e.piece && d.components.length > 1 ? [`x.kind == ${JSON.stringify(e.piece)}`] : []
  const mine = zone?.scope === 'player'
  if (!mine && e.whose !== 'any') tests.push(`x.owner ${e.whose === 'own' ? '==' : '!='} me`)
  const count = (list: string): string => (tests.length > 0 ? `count(${list}, x => ${tests.join(' and ')})` : `count(${list})`)
  if (!zone) return `sum(${around(d, at, 'to', e.where === 'around')}, n => ${count('n')})`
  if (!mine || e.whose === 'own') return count(mine ? `me.${zone.id}` : zone.id)
  return count(`flatten(map(${e.whose === 'other' ? 'filter(players, p => p != me)' : 'players'}, p => p.${zone.id}))`)
}

function eachWords(d: GameDefinition, e: Each): string {
  const zone = d.zones.find(z => z.id === e.where)
  const piece = d.components.find(c => c.id === e.piece)?.id
  return ` for each ${piece ? singular(spaced(piece)).toLowerCase() : 'piece'}${e.whose === 'own' ? ' of their own' : e.whose === 'other' ? ' of another player\u2019s' : ''} ${zone ? `in ${zone.label || zone.id}` : e.where === 'around' ? 'around it' : 'next to it'}`
}
export const ROLL = '$roll'
export const END = 'end'

export const fxOfSettings = (s: Settings): Fx[] => (Array.isArray(s.fx) ? (s.fx as unknown as Fx[]) : [])
export const whenKey = (f: When): string => [f.at, f.shows === undefined ? '' : `${f.cmp ?? 'is'}:${f.shows}`, f.on && `on${f.on.join()}`, f.kind, f.last].join('|')
export const showsWords = (f: When): string => `If the roll is ${f.shows}${CMPS.find(c => c.value === f.cmp)?.words ?? ''}`
export const spaceWords = (f: When): string => (f.last ? 'on the last space' : f.kind ? `on a ${f.kind.split(':')[1]} space` : `on space ${f.on?.join(', ') || '\u2026'}`)
const spaceTest = (f: When, board: string, dest: string): string => {
  const [prop, value] = f.kind?.split(':') ?? []
  return f.on ? `contains([${f.on.map(n => n - 1).join(', ')}], ${dest}.index)` : f.kind ? `${dest}.${prop} == ${JSON.stringify(value)}` : f.last ? `${dest}.index == count(spaces(${board})) - 1` : ''
}
export const under = (test: string, body: string): string => `if (${test}) {\n  ${body.trimEnd().replace(/\n/g, '\n  ')}\n}\n`

/** The numbers that can be changed, with the smallest each may be (`floor`: the game says so, so going under it is refused). */
export const numbersOf = (d: GameDefinition): { value: string; label: string; min: number; floor: boolean; mine: boolean }[] =>
  (d.vars ?? []).filter(v => !v.compute && v.show !== false && (v.type === undefined || v.type === 'number')).map(v => ({ value: v.id, label: v.label || v.id, min: v.min === undefined ? 0 : Number(v.min), floor: v.min !== undefined, mine: v.scope === 'player' }))

/** One row in words; `other`: the name of the value it adds. */
export const rowWords = (f: Fx, label: string, other?: string): string =>
  (f.how === 'set' ? `${label} = ${f.n}` : f.how === 'add' ? `${label} ${f.n > 0 ? '+' : ''}${f.n}` : `${label} + ${f.how === ROLL ? 'the roll' : other ?? f.how}`)

/** The rows that change something, each with the name the rule writes its value by. */
export function rowsOf(d: GameDefinition, fx: Fx[]) {
  const numbers = numbersOf(d)
  const of = (id: string) => numbers.find(x => x.value === id)
  const by = (id: string): string => (of(id)?.mine ? `me.${id}` : id)
  return fx.flatMap(f => {
    const v = of(f.value)
    const does = f.how === 'set' || f.how === ROLL || (f.how === 'add' ? f.n !== 0 : !!of(f.how))
    const times = f.each && f.how === 'add' ? countOf(d, f.each, f.at) : ''
    return v && does && !(f.each && !times) && f.on?.length !== 0 ? [{ ...f, v, ref: by(f.value), from: of(f.how) ? by(f.how) : '', times, words: `${rowWords(f, v.label, of(f.how)?.label)}${f.each ? eachWords(d, f.each) : ''}` }] : []
  })
}
type Row = ReturnType<typeof rowsOf>[number]

const isCost = (f: Fx): boolean => f.how === 'add' && f.n < 0
/** A cost is paid only with enough, unless the designer unticked it. What a die decides cannot be asked before the roll, so it is never one. */
const asked = (f: Fx): boolean => isCost(f) && f.need !== false && f.shows === undefined && !f.each && !onSpace(f)
/** All that the rows paid at one time take of one value, or 0: what there has to be is this much above its smallest. */
export const paid = (fx: Fx[], f: Fx): number => fx.filter(x => asked(x) && x.value === f.value && x.at === f.at).reduce((n, x) => n - x.n, 0)

/** The rows of `fx` that need enough of something first, one for each value and place, with the sum of what they take. */
export function costsOf<R extends Row>(rows: R[]): (R & { least: number })[] {
  return rows.filter((f, i) => asked(f) && rows.findIndex(x => asked(x) && x.value === f.value && x.at === f.at) === i).map(f => ({ ...f, least: f.v.min + paid(rows, f) }))
}
export const costTests = (rows: Row[]): { when: string; message: string }[] => costsOf(rows).map(f => ({ when: `${f.ref} >= ${f.least}`, message: `Needs ${f.least} ${f.v.label}.` }))

/** Rows as rule text, one a line. A cost nobody was asked about stops at the value's smallest. `roll`: the die's face. */
export function writeRows(rows: Row[], roll = ''): string {
  return rows.map(f => {
    if (f.how === 'set') return `${f.ref} = ${f.n};\n`
    if (f.how !== 'add') return `${f.ref} += ${f.how === ROLL ? roll : f.from};\n`
    const by = !f.times ? String(Math.abs(f.n)) : Math.abs(f.n) === 1 ? f.times : `${Math.abs(f.n)} * ${f.times}`
    if (isCost(f) && !asked(f) && f.v.floor) return `${f.ref} = max(${f.ref} - ${by}, ${f.v.min});\n`
    return `${f.ref} ${f.n < 0 ? '-' : '+'}= ${by};\n`
  }).join('')
}

/** Rows that happen on arriving: the plain ones, then those of each kind of space under a test of the space landed on (`dest`). */
export function writeArrival(rows: Row[], board: string, dest: string): string {
  return [...new Set(rows.map(whenKey))].map(key => {
    const here = rows.filter(f => whenKey(f) === key)
    const test = spaceTest(here[0], board, dest)
    return test ? under(test, writeRows(here)) : writeRows(here)
  }).join('')
}

// ── Whose turn it is ─────────────────────────────────────────────────────────

export type Turn = 'ends' | 'on' | 'done'
export const TURNS: (Option & { value: Turn; said: string })[] = [{ value: 'ends', label: 'ends', said: 'their turn ends' }, { value: 'on', label: 'goes on', said: 'their turn goes on' }, { value: 'done', label: 'ends, finished for this round', said: 'finished for this round' }]
export const turnOf = (s: Settings, unsaid: Turn): Turn => TURNS.find(t => t.value === s.turn)?.value ?? unsaid
export const turnLine = (t: Turn): string => (t === 'ends' ? PASS_TURN : t === 'done' ? 'me.done = true;' : '')
export const turnQuestion = (label: string, turn: Turn): Question => ({ id: 'turn', label, kind: 'choice', look: 'buttons', options: TURNS, default: turn })

/** The rows of a move (by the places it may arrive at) or of a button or roll (`die`: it can ask what the die shows). Null with no value to change. */
export function effectsQuestion(d: GameDefinition, label: string, fx: Fx[], places: Option[], die?: DieSet): Question | null {
  const values = numbersOf(d)
  if (values.length === 0 && !die) return null
  const hows = [{ value: 'add', label: 'add' }, { value: 'set', label: 'set to' }, ...values.map(v => ({ value: v.value, label: `add ${v.label}` })), ...(die ? [{ value: ROLL, label: 'add the roll' }] : [])]
  // A board arrived at: rows may be for some of its spaces only.
  const board = places.length === 1 ? d.boards?.find(b => b.id === places[0].value) : undefined
  const track = board?.generate?.kind === 'track'
  const kinds = [...new Set((board?.spaces ?? []).flatMap(s => Object.entries(s.props ?? {}).flatMap(([k, v]) => (k === 'index' || typeof v !== 'string' ? [] : [`${k}:${v}`]))))]
  const spaces = board && (track || kinds.length > 0) ? { kinds: kinds.map(value => ({ value, label: spaceWords({ kind: value }) })), count: track ? (board.generate as { count: number }).count : 0 } : undefined
  // "for each" counts what is next to the space landed on, or what is in a place.
  const where = [
    ...(places.some(p => d.boards?.some(b => b.id === p.value && b.generate?.kind !== 'track')) ? [{ value: 'next', label: places.some(p => d.boards?.find(b => b.id === p.value)?.generate?.kind === 'grid') ? 'next to it (4 sides)' : 'next to it' }] : []),
    ...(places.some(p => d.boards?.find(b => b.id === p.value)?.generate?.kind === 'grid') ? [{ value: 'around', label: 'around it (all 8)' }] : []),
    ...d.zones.filter(z => z.id !== 'table' && z.id !== die?.zone).map(z => ({ value: z.id, label: z.scope === 'player' ? `in their ${z.label || z.id}` : `in ${z.label || z.id}` })),
  ]
  const pieces = d.components.filter(c => c.id !== die?.id && !c.items?.some(i => i.props?.sides !== undefined))
  const each = where.length > 0 && pieces.length > 0 ? { where, pieces: [...pieces.map(c => ({ value: c.id, label: singular(spaced(c.id)) })), { value: '', label: 'piece' }], own: pieces[0].scope === 'player' } : undefined
  return { id: 'fx', label, kind: 'effects', places, values, hows, each, spaces, ...(die ? { faces: die.many ? 99 : die.sides } : {}), default: fx }
}

/** What arriving does, one line a place: "On Market: Wood -2, Score +3 · only with at least 2 Wood". */
export function fxLines(d: GameDefinition, fx: Fx[]): string[] {
  const rows = rowsOf(d, fx)
  return [...new Set(rows.map(whenKey))].map(key => {
    const here = rows.filter(f => whenKey(f) === key)
    const { at } = here[0]
    const needs = costsOf(here).map(f => `${f.least} ${f.v.label}`)
    const where = here[0].shows !== undefined ? showsWords(here[0]) : onSpace(here[0]) ? spaceWords(here[0]) : `on ${[...d.zones, ...(d.boards ?? [])].find(z => z.id === at)?.label || at}`
    return `${where[0].toUpperCase()}${where.slice(1)}: ${here.map(f => f.words).join(', ')}${needs.length > 0 ? `, only with at least ${needs.join(' and ')}` : ''}`
  })
}
