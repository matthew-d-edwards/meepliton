// Test kit: writes a ruleset the way a designer does, one line at a time, choosing only what the editor offers (the verbs,
// the slot options of `doParts`/`testParts`, typed numbers and text, and the line edits) until the line reads as the sentence
// asked for. A sentence nobody can reach through the screens cannot be written here either.
import { addElse, addIf, setStop } from '../studio/model/lineEdits'
import { tested, unfinished, type Do, type Line } from '../studio/model/lines'
import { linesOf, setRuleset, type Def } from '../studio/model/objects'
import { atFor, conditionLefts, inEach, lineCond, lineWords, verbs, type At, type Option, type Part } from '../studio/model/reach'
import { doParts, flat, refuseWith, testParts } from './options'

type Each = Extract<Do, { do: 'each' }>
/** A line by its sentence; a For each by its head and the lines inside. */
export type Says = string | Says[] | { say: string; via: string[] }

const shared = (a: string, b: string): number => { let n = 0; while (n < a.length && a[n] === b[n]) n++; return n }

interface Choice { line: Line; by: string }

/** Every line one choice away from this one, with the words of the choice. */
function next(def: Def, at: At, line: Line | undefined, target: string): Choice[] {
  const out: Choice[] = []
  // A set just chosen says neither "there is a" nor "there is no" yet: both are tried with it.
  const decided = (l: Line): Line[] => {
    const i = l.kind === 'do' || l.kind === 'raw' ? -1 : l.cond.tests.findIndex(t => t.t === 'any' && t.not === undefined)
    return i < 0 ? [l] : testParts({ def, at }, (l as Extract<Line, { kind: 'if' }>).cond.tests[i]!).flatMap(p => (typeof p !== 'string' && 'slot' in p && p.slot === 'pick' ? p.options(def).filter(o => o.words.startsWith('there is')).map(o => o.apply(l, i)) : []))
  }
  const tryIt = (by: string, make: () => Line | null) => { try { const l = make(); if (l) out.push(...decided(l).map(line => ({ line, by }))) } catch { /* not a choice here */ } }
  const all = (options: Option[], i: number) => options.forEach(o => {
    // "typed number", the way back out of a form, is only taken with a number of the sentence typed in.
    if (o.typed) (o.words === 'typed text' ? texts : numbers).forEach(v => tryIt(String(v), () => o.typed!(v)(line, i)))
    else tryIt(o.words, () => o.apply(line, i))
  })
  if (!line) {
    // A line starts with its verb: "If", "Refuse when" for one that refuses, or the first words of what it does.
    const refuses = target.startsWith('Refuse when ')
    const word = (o: Option) => o.words.replace(/….*$/, '')
    verbs(at, undefined, def).filter(o => (refuses ? o.words.startsWith('Refuse') : target.startsWith(word(o)))).forEach(o => tryIt(o.words, () => o.apply()))
    return out
  }
  const numbers = [...target.matchAll(/\d+/g)].map(m => Number(m[0]))
  const texts = [...target.matchAll(/“([^”]*)”/g)].map(m => m[1]!)
  const from = (parts: Part[], i: number) => {
    for (const p of parts) {
      if (typeof p === 'string' || !('slot' in p)) continue
      if (p.slot === 'pick') all(p.options(def), i)
      else if (p.slot === 'value') {
        all(p.options(), i)
        if (p.typed === 'number') numbers.forEach(n => tryIt(String(n), () => p.type(n).apply(line, i)))
        if (p.typed === 'text') texts.forEach(t => tryIt(t, () => p.type(t).apply(line, i)))
      } else if (p.slot === 'button') tryIt(p.text, () => p.option.apply(line, i))
      else if (p.slot === 'values') p.values.forEach(v => tryIt(v, () => p.tick(v).apply(line, i)))
    }
  }
  if (line.kind === 'do') from(doParts({ def, at, line }, line.do), 0)
  else if (line.kind !== 'raw') {
    // Written from the left: a test is added once the ones before it are whole, an outcome once the line so far is.
    const whole = !lineWords(def, line, at).includes('…')
    const open = tested(line.cond) && whole
    from(flat(lineCond({ def, at }, line, 'line')).filter(p => typeof p === 'string' || !('slot' in p) || p.slot !== 'button' || (p.look !== 'del' && (open || !/^\+ (and|or)$/.test(p.text)))), 0)
    // A "where" line starts with nothing asked: its first test is chosen from what can be asked about.
    if (!line.cond.tests.length) all(conditionLefts(def, at), 0)
    if (line.kind === 'refuse') texts.forEach(t => tryIt(t, () => refuseWith(t).apply(line)))
    if (line.kind === 'if') {
      line.then.forEach((d, i) => from(doParts({ def, at, line }, d), i))
      if (whole && line.then[0]?.do !== 'give' && line.then.at(-1)?.do !== 'end') {
        verbs(at, line, def).forEach(o => tryIt(o.words, () => o.apply(line, line.then.length)))
        if (!line.stop && /Stop$/.test(target)) tryIt('then stop', () => setStop(line, true))
      }
    }
  }
  return out
}

const tokens = (words: string): string[] => words.toLowerCase().split(/[^a-z0-9<>=≥≤≠+−×]+/).filter(Boolean).map(w => w.replace(/(.)s$/, '$1'))

/**
 * How close a sentence is to the target. It fills in from the left, so what stands before its first empty slot counts most
 * (and counts against it when it is not how the target begins); then its words that belong, less the ones that do not.
 */
function closeness(words: string, target: string, wanted: Map<string, number>): number {
  const left = new Map(wanted)
  let n = 0
  for (const w of tokens(words)) {
    const have = left.get(w) ?? 0
    if (have > 0) { left.set(w, have - 1); n += 2 } else n -= 1
  }
  const head = words.split('…')[0]!
  n -= (words.split('…').length - 1) * 6
  return n + (target.startsWith(head) ? head.length * 3 : shared(head, target) * 3 - 10)
}

/**
 * The line that says `target`, reached from `start` by the editor's choices: of all the lines made so far, the one closest
 * to the sentence is the next to be taken further. `via` names choices to make, in order, where the closest is not the way.
 */
export function write(def: Def, at: At, target: string, start?: Line, alone = false, done = (l: Line) => !unfinished(l), via: string[] = []): Line {
  const say = (l: Line) => lineWords(def, l, at, alone)
  const wanted = new Map<string, number>()
  for (const w of tokens(target)) wanted.set(w, (wanted.get(w) ?? 0) + 1)
  const seen = new Set<string>()
  const low = target.toLowerCase()
  /** A choice whose own words are in the sentence is likely one of the choices that make it. */
  const said = (by: string) => { const w = by.replace(/…/g, '').trim().toLowerCase(); return w.length > 2 && low.includes(w) ? 8 : 0 }
  const open: { line: Line | undefined; rank: number; used: number; credit: string[] }[] = [{ line: start, rank: 0, used: 0, credit: [] }]
  let best = { words: '', rank: -Infinity }
  for (let tries = 0; tries < 1600 && open.length; tries++) {
    let top = 0
    for (let i = 1; i < open.length; i++) if (open[i]!.rank > open[top]!.rank) top = i
    const [{ line, used, credit }] = open.splice(top, 1) as [typeof open[number]]
    for (const { line: made, by } of next(def, at, line, target)) {
      const key = JSON.stringify(made)
      if (seen.has(key)) continue
      seen.add(key)
      const words = say(made)
      // More than the sentence says: nothing chosen after this takes it away.
      if (words.length > target.length && words.startsWith(target)) continue
      const now = by === via[used] ? used + 1 : used
      if (words === target && done(made) && now === via.length) return made
      const earned = said(by) && !credit.includes(by) ? [...credit, by] : credit
      // A choice the sentence names may only read right after the next one ("Crops in Sack", then "the number of").
      const ahead = earned === credit ? [] : next(def, at, made, target).map(c => closeness(say(c.line), target, wanted))
      const rank = Math.max(closeness(words, target, wanted), ...ahead) + now * 1000 + earned.length * 8
      if (rank > best.rank) best = { words, rank }
      open.push({ line: made, rank, used: now, credit: earned })
    }
  }
  throw new Error(`Cannot write “${target}”. Closest: “${best.words}”`)
}

/** The lines of a ruleset from their sentences, as "+ line", "+ otherwise" and "+ If" make them. */
export function lines(def: Def, at: At, says: Says[], given: Line[] = []): Line[] {
  let made = [...given]
  const worked = at.trigger === 'worked'
  says.forEach((said, n) => {
    if (Array.isArray(said)) {
      const [head, ...inner] = said as [string, ...Says[]]
      const each = write(def, at, `${head} → `, undefined, false, () => true) as Extract<Line, { kind: 'do' }>
      made.push({ ...each, do: { ...(each.do as Each), lines: lines(def, inEach(at, (each.do as Each).each), inner) } })
      return
    }
    const [s, via] = typeof said === 'string' ? [said, []] : [said.say, said.via]
    const to = (start?: Line, alone = false) => write(def, at, s, start, alone, undefined, via)
    if (worked || given.length) {
      // A worked-out value, a limit and a "to" line are there already; an If goes above the value's own last line.
      const last = made.length - 1
      if (worked && n < says.length - 1) { made = addIf(made); const i = made.length - 2; made[i] = to(made[i]) }
      else made[last] = to(made[last], says.length === 1)
    } else if (/^Otherwise/.test(s)) {
      made = addElse(made, made.length - 1, /^Otherwise if/.test(s))
      made[made.length - 1] = to(made[made.length - 1])
    } else if (/^where\./.test(at.ref ?? '')) made.push(to({ kind: 'where', cond: { join: 'and', tests: [] } }, true))
    else made.push(to())
  })
  return made
}

/** Writes the ruleset at `ref` and saves it; what it then reads back as must be the sentences given. */
export function rules(def: Def, ref: string, ...says: Says[]): Def {
  const at = atFor(def, ref)
  const given = at.trigger === 'worked' || /^(where|limit)\./.test(ref) ? linesOf(def, ref) : []
  const next = setRuleset(def, { ref, lines: lines(def, at, says, given) })
  const flat = (s: Says[]): string[] => s.map(x => (Array.isArray(x) ? `${x[0] as string} → ${flat(x.slice(1)).join('. ')}` : typeof x === 'string' ? x : x.say))
  const read = linesOf(next, ref).map((l, _, every) => lineWords(next, l, atFor(next, ref), every.length === 1))
  if (JSON.stringify(read) !== JSON.stringify(flat(says))) throw new Error(`${ref} reads back as ${JSON.stringify(read)}`)
  return next
}
