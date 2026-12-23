// Edits to lines that no dropdown option covers: taking things off a line, and reordering lines.
import type { Cond, Do, Line, Test } from './lines'
import { same } from './ast'

/** Winners of an "any player…" ending copy that test, so they follow when it changes. */
export function withCond(line: Extract<Line, { kind: 'if' | 'refuse' }>, cond: Cond): Line {
  if (line.kind === 'refuse') return { ...line, cond }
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

export function setJoin(line: Line, join: Cond['join']): Line {
  return line.kind === 'if' || line.kind === 'refuse' ? withCond(line, { ...line.cond, join }) : line
}

/** Takes test `i` off. The last test takes the whole If with it; null when nothing is left of the line. */
export function dropTest(line: Line, i: number): Line | null {
  if (line.kind !== 'if' && line.kind !== 'refuse') return line
  const tests = line.cond.tests.filter((_, n) => n !== i)
  if (tests.length) return withCond(line, { join: tests.length > 1 ? line.cond.join : 'and', tests })
  if (line.kind === 'refuse' || line.then.length === 0) return null
  return line.then.length === 1 && !line.stop ? { kind: 'do', do: line.then[0]! } : line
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

export const unrefuse = (line: Line): Line => (line.kind === 'refuse' ? { kind: 'if', cond: line.cond, then: [] } : line)

const isRefuse = (l: Line) => l.kind === 'refuse' || l.kind === 'rawRefuse'

/** Line `i` one up or down; null when it cannot go there (Refuse lines stay above the others). */
export function moveLine(lines: Line[], i: number, by: -1 | 1): Line[] | null {
  const j = i + by
  const a = lines[i]
  const b = lines[j]
  if (!a || !b || isRefuse(a) !== isRefuse(b)) return null
  const next = [...lines]
  next[i] = b
  next[j] = a
  return next
}
