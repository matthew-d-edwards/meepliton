// Edits to lines that no dropdown option covers: taking things off a line, and reordering lines.
import { EMPTY, HOLE, isElse, isRefuse, otherwise, type Cond, type Do, type Line, type Test } from './lines'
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

const other = (join: Cond['join']): Cond['join'] => (join === 'and' ? 'or' : 'and')

/** One more test joined the other way, bracketed with the last one. */
export function addGroup(line: Conditional): Line {
  const tests = [...line.cond.tests]
  const last = tests.pop()!
  return withCond(line, { join: line.cond.join, tests: [...tests, { t: 'group', join: other(line.cond.join), tests: [...(last.t === 'group' ? last.tests : [last]), EMPTY] }] })
}

export function setJoin(line: Line, join: Cond['join']): Line {
  return isConditional(line) ? withCond(line, { join, tests: line.cond.tests.map(t => (t.t === 'group' ? { ...t, join: other(join) } : t)) }) : line
}

/** Takes test `i` off a line. */
export function dropTest(line: Line, i: number): Line {
  if (!isConditional(line)) return line
  const tests = line.cond.tests.filter((_, n) => n !== i)
  // Brackets left alone are no brackets.
  const [only] = tests
  if (tests.length === 1 && only!.t === 'group') return withCond(line, { join: only!.join, tests: only!.tests })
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

/**
 * Line `i` one up or down; null when it cannot go there. Refuse lines stay above the others, an If and its "Otherwise"
 * lines move as one, and among those only an "Otherwise if" changes places.
 */
export function moveLine(lines: Line[], i: number, by: -1 | 1): Line[] | null {
  const a = lines[i]
  if (!a || otherwise(a)) return null
  if (isElse(a)) {
    const b = lines[i + by]
    return b && isElse(b) && !otherwise(b) ? lines.map((l, n) => (n === i ? b : n === i + by ? a : l)) : null
  }
  const blocks = lines.reduce<Line[][]>((all, l) => { if (isElse(l) && all.length) all.at(-1)!.push(l); else all.push([l]); return all }, [])
  const n = blocks.findIndex(b => b[0] === a)
  const other = blocks[n + by]
  if (!other || isRefuse(a) !== isRefuse(other[0]!) || otherwise(other[0]!)) return null
  return blocks.map((b, k) => (k === n ? other : k === n + by ? blocks[n]! : b)).flat()
}

/** Takes a line off. An "Otherwise" left first becomes an If with what to test still to say. */
export function dropLine(lines: Line[], i: number): Line[] {
  const rest = lines.filter((_, n) => n !== i)
  const next = rest[i]
  if (next?.kind !== 'if' || !next.else || isElse(lines[i])) return rest
  const { else: _was, ...head } = next
  return rest.map((l, n) => (n === i ? (head.cond.tests.length ? head : { ...head, cond: { join: 'and', tests: [EMPTY] } }) : l))
}

/** An "Otherwise" (with `test`, an "Otherwise if") right under line `i`. */
export const addElse = (lines: Line[], i: number, test: boolean): Line[] =>
  [...lines.slice(0, i + 1), { kind: 'if', cond: { join: 'and', tests: test ? [EMPTY] : [] }, then: [], else: true }, ...lines.slice(i + 1)]

/** One more "If … give back …", still empty, above the "otherwise". */
export const addIf = (lines: Line[]): Line[] =>
  [...lines.slice(0, -1), { kind: 'if', cond: { join: 'and', tests: [EMPTY] }, then: [{ do: 'give', value: HOLE }] }, ...lines.slice(-1)]
