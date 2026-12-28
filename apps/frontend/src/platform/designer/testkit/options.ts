// Test kit: the editor's own parts and options, called the way a test speaks of them: a slot found among all the parts of a
// line however deep it stands, and an option of the test inside a "where" put there by where it is (`at.within`).
import { lit, litOf, type Expr } from '../studio/model/ast'
import { tidy, withCond, type Conditional } from '../studio/model/lineEdits'
import { EMPTY, type Cmp, type Cond, type Do, type Line, type Test } from '../studio/model/lines'
import type { Def, T } from '../studio/model/objects'
import { choices, lineCond, onLine, stored, viewOf } from '../studio/model/reach'
import * as reach from '../studio/model/reach'
import type { At, Entry, Option, Part, PutTest } from '../studio/model/reach'

/** The first test of the filter of the set a test asks about. */
const inSet: PutTest = f => onLine(t => {
  const of = viewOf(t)!
  return stored({ ...of, where: { ...of.where, tests: [f(of.where.tests[0] ?? EMPTY), ...of.where.tests.slice(1)] } })
})
const putAt = (at: At): PutTest => (at.within ? inSet : onLine)

/** Every part, with the parts of its rows in their place. */
export const flat = (parts: Part[]): Exclude<Part, { row: Part[] }>[] => parts.flatMap(p => (typeof p !== 'string' && 'row' in p ? flat(p.row) : [p as Exclude<Part, { row: Part[] }>]))
export const testParts = (c: Parameters<typeof reach.testParts>[0], t: Test) => flat(reach.testParts(c, t))
export const doParts = (c: Parameters<typeof reach.doParts>[0], d: Parameters<typeof reach.doParts>[1]) => flat(reach.doParts(c, d))

export const conditionLefts = (def: Def, at: At): Option<Test>[] => reach.conditionLefts(def, at, putAt(at))
export const operatorsFor = (type: T, at: At): Option<Cmp | 'oneOf' | 'notOneOf'>[] => reach.operatorsFor(type, false, putAt(at))

type Into = 'test' | 'set'
const put = (at: At, into: Into, v: Expr): Option['apply'] => (into === 'set'
  ? (line, i = 0) => { const patch = (d: object) => ({ ...d, value: v }) as never
    return line?.kind === 'if' ? { ...line, then: line.then.map((d, n) => (n === i ? patch(d) : d)) } : { kind: 'do', do: patch((line as Extract<Line, { kind: 'do' }>).do) } }
  : putAt(at)(t => (t?.t === 'oneOf' ? { ...t, of: t.of.includes(litOf(v)!) ? t.of.filter(x => x !== litOf(v)) : [...t.of, litOf(v)!] } : { ...t, right: v }) as Test))
/** A typed value, and what can stand, on the right of a test or as the value of a Set. */
export const literal = (at: At, value: number | string | boolean, into: Into): Option<Expr> => ({ words: String(value), ast: lit(value), apply: put(at, into, lit(value)) })
export const rightsFor = (def: Def, at: At, entry: Entry, into: Into): Option<Expr>[] => choices(def, at, entry, into).map(o => ({ ...o, apply: put(at, into, o.ast) }))

/** A button of the line's condition, by the start of its label. */
export function press(def: Def, at: At, line: Line, label: string): Line {
  const found = flat(lineCond({ def, at }, line as never, 'line 1')).filter(p => typeof p !== 'string' && 'slot' in p && p.slot === 'button' && p.label.startsWith(label)).at(-1) as Extract<Part, { slot: 'button' }>
  return found.option.apply(line, 0)
}


/** One more test, still empty, joined so; in brackets with the last one. A shorthand for "+ and" and "+ or". */
export const addTest = (line: Conditional, join: Cond['join']): Line => withCond(line, { join, tests: [...line.cond.tests, EMPTY] })
export const addGroup = (line: Conditional): Line =>
  withCond(line, tidy({ join: line.cond.join, tests: [...line.cond.tests.slice(0, -1), { t: 'group', join: line.cond.join === 'and' ? 'or' : 'and', tests: [line.cond.tests.at(-1)!, EMPTY] }] }))

/** The choices of one slot of a line that starts with `verb`; choosing one starts the line where there is none yet. */
function slotOf(verb: string, label: string, def: Def, at: At, line?: Line): Option[] {
  const start = (l: Line | undefined, i: number): Line => reach.verbs(at, l, def).find(o => o.words === verb)!.apply(l, i)
  const doOf = (l: Line | undefined, i: number): Do | undefined => (l?.kind === 'do' ? l.do : l?.kind === 'if' ? l.then[i] : undefined)
  const slots = (l: Line, i: number) => doParts({ def, at, line: l }, doOf(l, i)!).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === label) as Extract<Part, { slot: 'pick' }>
  const begun = (l: Line | undefined, i: number): Line => (doOf(l, i)?.do === doOf(start(undefined, 0), 0)!.do ? l! : start(l, i))
  const blank = start(undefined, 0)
  const at0 = line?.kind === 'if' && !doOf(line, 0) ? start(line, 0) : undefined
  return slots(at0 ?? blank, 0).options(def).map(o => ({ ...o, apply: (l, i = 0) => {
    const on = begun(l, i)
    return (slots(on, i).options(def).find(x => x.words === o.words && x.group === o.group) ?? o).apply(on, i)
  } }))
}
type How = 'to' | 'add' | 'subtract'
const HOW: Record<How, string> = { to: 'Set', add: 'Add', subtract: 'Subtract' }
export const setTargets = (def: Def, at: At, how: How = 'to') => slotOf(HOW[how], 'What changes', def, at).map(o => ({ ...o, entry: reach.entryFor(def, at, o.ast as Expr) }))
export const setHows = (entry: Entry): Option[] => (entry.type === 'number' ? ['to', 'add', 'subtract'] as How[] : ['to'] as How[]).map(how => ({ words: HOW[how], ast: how, apply: (l, i = 0) => {
  const to = (d: Do) => ({ ...d, how }) as Do
  return l!.kind === 'do' ? { ...l!, do: to(l!.do) } : { ...l!, then: (l as Extract<Line, { kind: 'if' }>).then.map((d, n) => (n === i ? to(d) : d)) } as Line
} }))
export const moveWhats = (def: Def, at: At) => slotOf('Move', 'What moves', def, at)
export const moveWheres = (def: Def, at: At) => slotOf('Move', 'Where it goes', def, at) as Option<Expr>[]
export const endWinners = (def: Def, at: At, line?: Line) => slotOf('End the game', 'Who wins', def, at, line)
export const forEachSets = (def: Def, at: At) => slotOf('For each', 'Each', def, at) as Option<Expr>[]
export const shufflePlaces = (def: Def, at: At) => slotOf('Shuffle', 'Place', def, at)
export const runTargets = (def: Def, at: At) => slotOf('Run', 'Ruleset', def, at)
export const raiseTargets = (def: Def) => slotOf('Raise', 'Event', def, reach.atFor(def, 'setup'))
export const refuseWith = (message: string): Option => ({ words: message, ast: message, apply: l => ({ ...(l as Extract<Line, { kind: 'refuse' }>), message }) })
