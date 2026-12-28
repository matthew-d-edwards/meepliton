// Lines run top to bottom. What the order of them makes untrue, too early or left open is said on the line itself; nothing
// is moved for the designer.
import { isNode, litOf, pathOf, ref, same, type Expr } from './ast'
import { holds } from './lineEdits'
import { isElse, otherwise, type Do, type Line, type Test } from './lines'
import { actsOf, fromOf, placeName, type Def } from './objects'
import { say, type At } from './words'

const outcomes = (l: Line): Do[] => (l.kind === 'do' ? [l.do] : l.kind === 'if' ? l.then : [])
const testsOf = (l: Line): Test[] => (l.kind === 'if' || l.kind === 'refuse' || l.kind === 'where' ? l.cond.tests : [])
/** Every outcome in these lines, those of the lines inside them too. */
const deep = (lines: Line[]): Do[] => lines.flatMap(outcomes).flatMap(d => (d.do === 'each' || d.do === 'if' ? [d, ...deep(d.lines)] : [d]))
const named = (def: Def, e: Expr): string | undefined => def.zones.find(z => z.id === (isNode(e) && e.op === 'get' ? e.prop : pathOf(e)?.at(-1)))?.id
const compares = (a: unknown, op: string, b: unknown) =>
  (op === '==' ? a === b : op === '!=' ? a !== b : typeof a !== 'number' || typeof b !== 'number' || (op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b))

/** What is certain after a line: a place it emptied, or a property it gave a fixed value. */
type Fact = { empty: Expr } | { of: Expr; is: Expr }
const factOf = (def: Def, d: Do): Fact | null => ((d.do === 'move' || d.do === 'remove') && d.top === undefined && named(def, d.what) && !(d.do === 'move' && same(d.to, d.what)) ? { empty: d.what }
  : d.do === 'set' && d.how === 'to' && litOf(d.value) !== undefined ? { of: d.target, is: d.value } : null)
/** Whether an outcome could undo a fact: anything put there, or whatever a ruleset that is run does. */
const undoes = (def: Def, d: Do, f: Fact) => d.do === 'run' || d.do === 'raise'
  || ('empty' in f ? d.do === 'move' && named(def, d.to) === named(def, f.empty) : d.do === 'set' && pathOf(d.target)?.at(-1) === pathOf(f.of)?.at(-1))

/** What line `i` reads that a line above it in the same block has just emptied or given another value: never what was meant. */
function spent(def: Def, at: At, lines: Line[], i: number): string | null {
  let facts: Fact[] = []
  const after = (d: Do, certain: boolean) => {
    facts = facts.filter(f => !deep([{ kind: 'do', do: d }]).some(x => undoes(def, x, f)))
    const f = certain && factOf(def, d)
    if (f) facts.push(f)
  }
  const empty = (x: unknown) => { const f = facts.find(f => 'empty' in f && holds(x, n => same(n, f.empty))); return f && 'empty' in f ? `${say(def, f.empty, at)} is already empty here` : null }
  /** What was just set to nothing says nothing about anything. */
  const blank = (x: unknown) => { const f = facts.find(f => 'of' in f && (litOf(f.is) === '' || litOf(f.is) === null) && holds(x, n => same(n, f.of))); return f && 'of' in f ? `${say(def, f.of, at)} is already nothing here` : null }
  const never = (t: Test) => {
    const f = t.t === 'cmp' && litOf(t.right) !== undefined ? facts.find(f => 'of' in f && same(f.of, t.left) && !compares(litOf(f.is), t.op, litOf(t.right))) : undefined
    return f && 'of' in f ? `${say(def, f.of, at)} is already ${say(def, f.is, at)} here` : null
  }
  // Where it goes, or what is set, is not read.
  const reads = (d: Do) => {
    const x = d.do === 'move' ? { ...d, to: null } : d.do === 'set' ? (pathOf(d.target) ? d.value : [d.value, d.target]) : d.do === 'each' ? d.each : d
    return empty(x) ?? blank(x)
  }
  for (const l of lines.slice(0, i)) for (const d of outcomes(l)) after(d, l.kind === 'do')
  const line = lines[i]!
  if (line.kind === 'if' || line.kind === 'refuse') {
    const found = empty(line.cond) ?? (line.cond.join === 'and' ? testsOf(line).map(never).find(Boolean) : null)
    if (found) return found
  }
  for (const d of outcomes(line)) { const found = reads(d); if (found) return found; after(d, true) }
  return null
}

/** What an End the game goes by that a line below it still changes: it is asked too early. */
function early(def: Def, at: At, lines: Line[], i: number): string | null {
  const ends = outcomes(lines[i]!).filter(d => d.do === 'end')
  if (!ends.length) return null
  const asked = [testsOf(lines[i]!), ends]
  const read = (id: string | undefined) => id !== undefined && holds(asked, n => (n as { prop?: unknown }).prop === id || (n.op === 'ref' && n.name === id))
  let next = i + 1
  while (isElse(lines[next])) next++
  const method = def.actions.find(a => `actions.${a.id}` === at.ref)
  for (const d of deep(lines.slice(next))) {
    if (d.do === 'set' && (d.how !== 'to' || litOf(d.value) === undefined) && read(pathOf(d.target)?.at(-1) ?? (isNode(d.target) && d.target.op === 'get' ? d.target.prop : undefined))) return `${say(def, d.target, at)} still changes below`
    // The piece that is played leaves one place and arrives in another.
    const place = d.do === 'move' && same(d.what, ref('this')) ? [named(def, d.to), method && fromOf(method)].find(read) : undefined
    if (place) return `${placeName(def, place)} still changes below`
  }
  return null
}

export const orderMark = (def: Def, at: At, lines: Line[], i: number): string | null => spent(def, at, lines, i) ?? early(def, at, lines, i)

const PASSES = /"fn":"(finishTurn|endTurnNow|goto)"|"target":\{"op":"ref","name":"current"\}/
/** A method taken in turn, in a stage that does not end the turn by itself, while nothing that happens elsewhere ends it. */
const inTurn = (def: Def, method: string) => def.phases.some(p => !p.endTurn && p.actions?.includes(method) && actsOf(def, p.id) === 'turn')
  && !PASSES.test(JSON.stringify([def.rules?.filter(r => r.on !== 'turn' && r.on !== 'started'), def.phases.map(p => p.rules), def.procedures?.filter(p => p.id.startsWith('event_') || def.builder?.studio?.rulesets[`procedures.${p.id}`]?.as === 'event')]))

/** Nothing the method does ever ends the turn: the same player stays on turn. */
export const turnStays = (def: Def, method: string): boolean => inTurn(def, method)
  && !PASSES.test(JSON.stringify([def.actions.find(a => a.id === method)!.effect, def.procedures]))

/** The branches of a method that leave the turn open though others end it: a line, or (`missing`) the Otherwise it does not have. */
export function openTurns(def: Def, method: string, lines: Line[]): { line: number; missing?: boolean }[] {
  if (!inTurn(def, method)) return []
  const runs = (id: string) => PASSES.test(JSON.stringify(def.procedures?.find(p => p.id === id)?.body ?? null))
  const passes = (d: Do): boolean => d.do === 'pass' || d.do === 'goto' || d.do === 'raise' || (d.do === 'run' && runs(d.ruleset)) || (d.do === 'set' && same(d.target, ref('current')))
    || (d.do === 'each' && deep(d.lines).some(passes)) || (d.do === 'if' && over(d.lines))
  const ends = (ds: Do[]) => ds.some(d => d.do === 'end' || passes(d))
  /** An If and every Otherwise under it. */
  const chains = (all: Line[]) => all.reduce<number[][]>((found, l, i) => { if (l.kind === 'if') { if (isElse(l) && found.length) found.at(-1)!.push(i); else found.push([i]) } return found }, [])
  const over = (all: Line[]): boolean => all.some(l => l.kind === 'do' && ends([l.do])) || chains(all).some(c => otherwise(all[c.at(-1)!]!) && c.every(i => ends(outcomes(all[i]!))))
  if (over(lines)) return []
  const last = chains(lines).filter(c => c.some(i => outcomes(lines[i]!).some(passes))).at(-1)
  return !last ? [] : [...last.filter(i => !ends(outcomes(lines[i]!))).map(line => ({ line })), ...(otherwise(lines[last.at(-1)!]!) ? [] : [{ line: last.at(-1)!, missing: true }])]
}
