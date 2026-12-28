// Test kit: the editor's own parts and options, called the way a test speaks of them: a slot found among all the parts of a
// line however deep it stands, and an option of the test inside a "where" put there by where it is (`at.within`).
import { lit, litOf, type Expr } from '../studio/model/ast'
import { tidy, withCond, type Conditional } from '../studio/model/lineEdits'
import { EMPTY, type Cmp, type Cond, type Line, type Test } from '../studio/model/lines'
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
