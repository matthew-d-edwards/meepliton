// Edits to lines that no dropdown option covers: taking things off a line, and reordering lines.
import { EMPTY, HOLE, isRefuse, otherwise, type Cond, type Do, type Line, type Test } from './lines'
import { same } from './ast'

/** Winners of an "any player…" ending copy that test, so they follow when it changes. */
export type Conditional = Extract<Line, { kind: 'if' | 'refuse' | 'where' }>
export const isConditional = (line: Line | undefined): line is Conditional => !!line && 'cond' in line

export function withCond(line: Conditional, cond: Cond): Line {
  if (line.kind !== 'if') return { ...line, cond }
  const tested = (c: Cond) => c.tests.filter((t): t is Extract<Test, { t: 'any' }> => t.t === 'any' && !t.not)
  const before = tested(line.cond)
  const after = tested(cond)
  const then = line.then.map((d): Do => {
    if (d.do !== 'end' || d.winners.who !== 'matching') return d
    const where = d.winners.where
    const i = before.findIndex(t => same(t.where, where))
    const next = after[i]
    return i >= 0 && next ? { ...d, winners: { who: 'matching', where: next.where } } : d
  })
  return { ...line, cond, then }
}

/** One more test, still empty, joined the way asked. */
export const addTest = (line: Conditional, join: Cond['join']): Line =>
  withCond(line, { join, tests: [...line.cond.tests, EMPTY] })

/** "or" for the last test, among tests that must all hold. */
export function addEither(line: Conditional): Line {
  const tests = [...line.cond.tests]
  const last = tests.pop()!
  return withCond(line, { join: 'and', tests: [...tests, { t: 'either', tests: [...(last.t === 'either' ? last.tests : [last]), EMPTY] }] })
}

export function setJoin(line: Line, join: Cond['join']): Line {
  return isConditional(line) ? withCond(line, { ...line.cond, join }) : line
}

/** Takes test `i` off a line. */
export function dropTest(line: Line, i: number): Line {
  if (!isConditional(line)) return line
  const tests = line.cond.tests.filter((_, n) => n !== i)
  return withCond(line, { join: tests.length > 1 ? line.cond.join : 'and', tests })
}

/** Takes outcome `i` off a line; null when nothing is left of the line. */
export function dropDo(line: Line, i: number): Line | null {
  if (line.kind === 'do') return null
  return line.kind === 'if' ? { ...line, then: line.then.filter((_, n) => n !== i) } : line
}

export function setStop(line: Line, stop: boolean): Line {
  if (line.kind !== 'if') return line
  const { stop: _was, ...rest } = line
  return stop ? { ...rest, stop } : rest
}

/** Line `i` one up or down; null when it cannot go there (Refuse lines stay above the others). */
export function moveLine(lines: Line[], i: number, by: -1 | 1): Line[] | null {
  const j = i + by
  const a = lines[i]
  const b = lines[j]
  if (!a || !b || isRefuse(a) !== isRefuse(b) || otherwise(a) || otherwise(b)) return null
  const next = [...lines]
  next[i] = b
  next[j] = a
  return next
}

/** One more "If … give back …", still empty, above the "otherwise". */
export const addIf = (lines: Line[]): Line[] =>
  [...lines.slice(0, -1), { kind: 'if', cond: { join: 'and', tests: [EMPTY] }, then: [{ do: 'give', value: HOLE }] }, ...lines.slice(-1)]
