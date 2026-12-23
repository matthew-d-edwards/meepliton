// What a move, a button and a roll do besides moving pieces: rows that change a value ("Score: add Turn total"), each always, where a piece
// arrives, or when the die shows something, and then whose turn it is. One row shape, one writer, one summed cost test, one question.
import type { GameDefinition } from '../../../../../engine/types'
import { PASS_TURN } from '../turn'
import type { Option, Question, Settings } from '../types'
import type { DieSet } from '../../sentence/dice'

export type Cmp = 'is' | 'atLeast' | 'atMost'
export const CMPS: { value: Cmp; label: string; op: string; words: string }[] = [{ value: 'is', label: 'exactly', op: '==', words: '' }, { value: 'atLeast', label: 'at least', op: '>=', words: ' or more' }, { value: 'atMost', label: 'at most', op: '<=', words: ' or less' }]
/** When a row happens: always, where a piece arrives (`at`), or when the die `shows` a number. */
export interface When { at?: string; shows?: number; cmp?: Cmp }
/** `how`: '' not chosen yet, `add` or `set` the number `n`, the die (`ROLL`) or another value added, or `END` (their turn ends; no `value`). */
export interface Fx extends When { value: string; how: string; n: number; need?: boolean }
export const ROLL = '$roll'
export const END = 'end'

export const fxOfSettings = (s: Settings): Fx[] => (Array.isArray(s.fx) ? (s.fx as unknown as Fx[]) : [])
export const whenKey = (f: When): string => f.at ?? (f.shows === undefined ? '' : `${f.cmp ?? 'is'}:${f.shows}`)
export const showsWords = (f: When): string => `If it shows ${f.shows}${CMPS.find(c => c.value === f.cmp)?.words ?? ''}`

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
    return v && does ? [{ ...f, v, ref: by(f.value), from: of(f.how) ? by(f.how) : '', words: rowWords(f, v.label, of(f.how)?.label) }] : []
  })
}
type Row = ReturnType<typeof rowsOf>[number]

const isCost = (f: Fx): boolean => f.how === 'add' && f.n < 0
/** A cost is paid only with enough, unless the designer unticked it. What a die decides cannot be asked before the roll, so it is never one. */
const asked = (f: Fx): boolean => isCost(f) && f.need !== false && f.shows === undefined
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
    if (isCost(f) && !asked(f) && f.v.floor) return `${f.ref} = max(${f.ref} - ${-f.n}, ${f.v.min});\n`
    return `${f.ref} ${f.n < 0 ? '-' : '+'}= ${Math.abs(f.n)};\n`
  }).join('')
}

// ── Whose turn it is ─────────────────────────────────────────────────────────

export type Turn = 'ends' | 'on' | 'done'
export const TURNS: (Option & { value: Turn; said: string })[] = [{ value: 'ends', label: 'ends', said: 'their turn ends' }, { value: 'on', label: 'goes on', said: 'their turn goes on' }, { value: 'done', label: 'is finished for this round', said: 'finished for this round' }]
export const turnOf = (s: Settings, unsaid: Turn): Turn => TURNS.find(t => t.value === s.turn)?.value ?? unsaid
export const turnLine = (t: Turn): string => (t === 'ends' ? PASS_TURN : t === 'done' ? 'me.done = true;' : '')
export const turnQuestion = (label: string, turn: Turn): Question => ({ id: 'turn', label, kind: 'choice', look: 'buttons', options: TURNS, default: turn })

/** The rows of a move (by the places it may arrive at) or of a button or roll (`die`: it can ask what the die shows). Null with no value to change. */
export function effectsQuestion(d: GameDefinition, label: string, fx: Fx[], places: Option[], die?: DieSet): Question | null {
  const values = numbersOf(d)
  if (values.length === 0 && !die) return null
  const hows = [{ value: 'add', label: 'add' }, { value: 'set', label: 'set to' }, ...values.map(v => ({ value: v.value, label: `add ${v.label}` })), ...(die ? [{ value: ROLL, label: 'add the roll' }] : [])]
  return { id: 'fx', label, kind: 'effects', places, values, hows, ...(die ? { faces: die.many ? 99 : die.sides } : {}), default: fx }
}

/** What arriving does, one line a place: "On Market: Wood -2, Score +3 · only with at least 2 Wood". */
export function fxLines(d: GameDefinition, fx: Fx[]): string[] {
  const rows = rowsOf(d, fx)
  return [...new Set(rows.map(f => f.at ?? ''))].map(at => {
    const here = rows.filter(f => (f.at ?? '') === at)
    const needs = costsOf(here).map(f => `${f.least} ${f.v.label}`)
    return `On ${d.zones.find(z => z.id === at)?.label || at}: ${here.map(f => f.words).join(', ')}${needs.length > 0 ? `, only with at least ${needs.join(' and ')}` : ''}`
  })
}
