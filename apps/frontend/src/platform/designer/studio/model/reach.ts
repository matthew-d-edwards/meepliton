// The one source of every dropdown: what is in reach of the object a ruleset sits on, and the slot options made from it.
// Nothing is guessed from names.
import { call, get, lit, pathOf, ref, same, type Expr } from './ast'
import { withCond } from './lineEdits'
import type { Cmp, Cond, Do, Line, Test, Winners } from './lines'
import { kindOf, pieceProps, rulesetName, vars, type Def, type Prop, type RulesetRef, type T } from './objects'
import { isPlayers, kindFor, say, sayOne, sayOp, type At } from './words'

export type { At }

export interface Entry { path: Expr; words: string; type: T; values?: string[]; kind?: string; writable: boolean }

export function atFor(def: Def, at: RulesetRef): At {
  const action = def.actions.find(a => `actions.${a.id}` === at)
  if (!action) return { owner: { on: 'game' }, trigger: at === 'setup' ? 'event' : 'ruleset', ref: at }
  const kind = kindOf(def, action)
  return { owner: kind ? { on: 'piece', id: kind } : { on: 'game' }, trigger: 'method', ref: at }
}

export function reach(def: Def, at: At): Entry[] {
  const out: Entry[] = []
  const add = (path: Expr, type: T, more: Partial<Entry> = {}) => out.push({ path, words: say(def, path, at), type, writable: false, ...more })
  const prop = (base: Expr, p: Prop) => add(get(base, p.id), p.type, { writable: !p.fixed, ...(p.values ? { values: p.values } : {}) })
  const kind = kindFor(def, at)
  const player = (root: string, writable = false) => {
    add(ref(root), 'player', { writable })
    vars(def, 'player').forEach(p => prop(ref(root), p))
    def.zones.filter(z => z.scope === 'player').forEach(z => add(get(ref(root), z.id), 'place'))
  }
  const piece = (root: string) => {
    add(ref(root), 'piece', { kind })
    pieceProps(def, kind).forEach(p => prop(ref(root), p))
  }

  if (at.owner.on === 'piece') {
    piece('this')
    add(call('owner', ref('this')), 'player')
  }
  // `me` is nothing in setup and in rules, so there it is the current player.
  if (at.trigger === 'method') {
    player('me')
    add(ref('current'), 'player', { writable: true })
  } else player('current', true)
  vars(def, 'shared').forEach(p => add(ref(p.id), p.type, { writable: true, ...(p.values ? { values: p.values } : {}) }))
  if (at.loop) (isPlayers(at.loop) ? player : piece)('each')
  if (at.within) (isPlayers(at.within) ? player : piece)('x')
  def.zones.filter(z => z.scope === 'shared').forEach(z => add(ref(z.id), 'place'))
  return out
}

// ── slot options ───────────────────────────────────────────────────────────

/** A choice in a dropdown. `apply` puts it into test or outcome `i` of a line (none: a new line). */
export interface Option<A = unknown> { words: string; ast: A; apply(line?: Line, i?: number): Line }

const places = (entries: Entry[]) => entries.filter(e => e.type === 'place')
const root = (e: Entry) => pathOf(e.path)?.[0]

const condOf = (line?: Line): Cond | null => (line?.kind === 'if' || line?.kind === 'refuse' ? line.cond : null)

function editCond(line: Line | undefined, f: (c: Cond | null) => Cond): Line {
  if (line?.kind === 'if' || line?.kind === 'refuse') return withCond(line, f(line.cond))
  return { kind: 'if', cond: f(null), then: line?.kind === 'do' ? [line.do] : [] }
}

/** Test `i` of the line's condition; inside "any / no / how many", the first test of that one. */
function editTest(line: Line | undefined, i: number, at: At, f: (t?: Test) => Test): Line {
  return editCond(line, c => {
    const tests = [...(c?.tests ?? [])]
    const t = tests[i]
    if (at.within && (t?.t === 'any' || t?.t === 'count')) tests[i] = { ...t, where: { ...t.where, tests: [f(t.where.tests[0]), ...t.where.tests.slice(1)] } }
    else tests[i] = f(t)
    return { join: c?.join ?? 'and', tests }
  })
}

/** Outcome `i` of a line; an index past the end adds one more. */
function editDo(line: Line | undefined, i: number, f: (d?: Do) => Do): Line {
  if (line?.kind !== 'if') return { kind: 'do', do: f(line?.kind === 'do' ? line.do : undefined) }
  const then = [...line.then]
  then[i] = f(then[i])
  return { ...line, then }
}

const testOption = (words: string, at: At, test: Test): Option<Test> => ({ words, ast: test, apply: (line, i = 0) => editTest(line, i, at, () => test) })
const doOption = (words: string, make: (old?: Do) => Do): Option<Do> => ({ words, ast: make(), apply: (line, i = 0) => editDo(line, i, make) })

function startValue(e: Pick<Entry, 'type' | 'values' | 'path'>): Expr {
  if (e.type === 'number') return 0
  if (e.type === 'yesno') return true
  if (e.type === 'list') return lit(e.values?.[0] ?? '')
  if (e.type === 'text') return lit('')
  return e.path
}

const equals = (e: Entry): Test => ({ t: 'cmp', left: e.path, op: '==', right: startValue(e) })

/** What an If can be about. With `at.within` set: what "any / no / how many" can test. */
export function conditionLefts(def: Def, at: At): Option<Test>[] {
  const entries = reach(def, at)
  if (at.within) return entries.filter(e => root(e) === 'x' && e.type !== 'place').map(e => testOption(e.words, at, equals(e)))
  const simple = entries.filter(e => e.type !== 'place').map(e => testOption(e.words, at, equals(e)))
  const counts = places(entries).map(p => {
    const left = call('count', p.path)
    return testOption(say(def, left, at), at, { t: 'cmp', left, op: '==', right: 0 })
  })
  const sets = [ref('players'), ...places(entries).map(p => p.path)].flatMap(set => {
    const inner: At = { ...at, within: set }
    const first = reach(def, inner).filter(e => root(e) === 'x' && e.type !== 'place')
    const pick = first[1] ?? first[0]!
    const where: Cond = { join: 'and', tests: [equals(pick)] }
    const one = sayOne(def, set, at)
    return [
      testOption(`any ${one}…`, at, { t: 'any', not: false, set, where }),
      testOption(`no ${one}…`, at, { t: 'any', not: true, set, where }),
      testOption(`how many ${one}s…`, at, { t: 'count', set, where, op: '>=', right: 1 }),
    ]
  })
  return [...simple, ...counts, ...sets]
}

/** The entry for a test's left side; a count is a number. */
export function entryFor(def: Def, at: At, e: Expr): Entry {
  return reach(def, at).find(x => same(x.path, e)) ?? { path: e, words: say(def, e, at), type: 'number', writable: false }
}

export function operatorsFor(type: T, at: At): Option<Cmp | 'oneOf'>[] {
  const ops: Cmp[] = type === 'number' ? ['==', '!=', '<', '<=', '>', '>='] : ['==', '!=']
  const out: Option<Cmp | 'oneOf'>[] = ops.map(op => ({
    words: sayOp(op, type === 'number'), ast: op,
    apply: (line, i = 0) => editTest(line, i, at, t => {
      if (t?.t === 'oneOf') return { t: 'cmp', left: t.value, op, right: lit(t.of[0] ?? '') }
      if (t?.t === 'cmp' || t?.t === 'count') return { ...t, op }
      throw new Error('This test has no operator.')
    }),
  }))
  if (type === 'list') out.push({
    words: 'is one of', ast: 'oneOf',
    apply: (line, i = 0) => editTest(line, i, at, t =>
      t?.t === 'cmp' ? { t: 'oneOf', value: t.left, of: [(t.right as { value: string }).value] } : t!),
  })
  return out
}

/** A typed-in value, for the right side of a test or the value of a Set. */
export function literal(at: At, value: number | string | boolean, into: 'test' | 'set', words = String(value)): Option<Expr> {
  const v = lit(value)
  return {
    words, ast: v,
    apply: (line, i = 0) => into === 'set'
      ? editDo(line, i, d => ({ ...(d as Extract<Do, { do: 'set' }>), value: v }))
      : editTest(line, i, at, t => {
        // "is one of" takes several: choosing a value adds or removes it.
        if (t?.t === 'oneOf') return { ...t, of: t.of.includes(value) ? t.of.filter(x => x !== value) : [...t.of, value] }
        return { ...(t as Extract<Test, { t: 'cmp' }>), right: v }
      }),
  }
}

/** The values of a list, yes and no, and every entry of the same type. Numbers and text are also typed in: `literal`. */
export function rightsFor(def: Def, at: At, entry: Entry, into: 'test' | 'set'): Option<Expr>[] {
  const fixed = entry.type === 'list' ? (entry.values ?? []).map(v => literal(at, v, into))
    : entry.type === 'yesno' ? [literal(at, true, into, 'yes'), literal(at, false, into, 'no')] : []
  const peers = reach(def, at).filter(e => e.type === entry.type && !same(e.path, entry.path) && (e.type !== 'list' || same(e.values, entry.values)))
  return [...fixed, ...peers.map(e => ({
    words: e.words, ast: e.path,
    apply: (line?: Line, i = 0) => into === 'set'
      ? editDo(line, i, d => ({ ...(d as Extract<Do, { do: 'set' }>), value: e.path }))
      : editTest(line, i, at, t => ({ ...(t as Extract<Test, { t: 'cmp' }>), right: e.path })),
  }))]
}

export function setTargets(def: Def, at: At): (Option<Do> & { entry: Entry })[] {
  return reach(def, at).filter(e => e.writable).map(e => {
    const current = pathOf(e.path)?.join('.') === 'current'
    const value = current ? call('next', ref('current')) : startValue(e)
    return { ...doOption(current ? "the game's current player" : e.words, () => ({ do: 'set', target: e.path, how: 'to', value })), entry: e }
  })
}

export function setHows(entry: Entry): Option<Expr | 'to' | 'add' | 'subtract'>[] {
  const set = (d?: Do) => d as Extract<Do, { do: 'set' }>
  if (pathOf(entry.path)?.join('.') === 'current')
    return (['next', 'prev'] as const).map(fn => {
      const value = call(fn, ref('current'))
      return { words: fn === 'next' ? 'next player' : 'previous player', ast: value, apply: (line, i = 0) => editDo(line, i, d => ({ ...set(d), value })) }
    })
  const hows = entry.type === 'number' ? (['to', 'add', 'subtract'] as const) : (['to'] as const)
  return hows.map(how => ({ words: how === 'to' ? 'set to' : how, ast: how, apply: (line, i = 0) => editDo(line, i, d => ({ ...set(d), how })) }))
}

export function moveWhats(def: Def, at: At): Option<Do>[] {
  const entries = reach(def, at)
  const move = (words: string, what: Expr, top?: number): Option<Do> => doOption(words, old => {
    const to = old?.do === 'move' ? old.to : places(entries).find(p => !same(p.path, what))?.path ?? what
    return { do: 'move', what, ...(top === undefined ? {} : { top }), to }
  })
  return [
    ...entries.filter(e => e.type === 'piece' && (root(e) === 'this' || root(e) === 'each')).map(e => move(e.words, e.path)),
    ...places(entries).map(p => move(`the top of ${p.words}`, p.path, 1)),
    ...places(entries).map(p => move(`everything in ${p.words}`, p.path)),
  ]
}

/** How many to take from the top, for a move that takes from the top. */
export function moveCount(n: number): Option<number> {
  return { words: String(n), ast: n, apply: (line, i = 0) => editDo(line, i, d => ({ ...(d as Extract<Do, { do: 'move' }>), top: n })) }
}

export function moveWheres(def: Def, at: At): Option<Expr>[] {
  return places(reach(def, at)).flatMap(p => [false, true].map(bottom => ({
    words: bottom ? `the bottom of ${p.words}` : p.words, ast: p.path,
    apply: (line?: Line, i = 0) => editDo(line, i, d => {
      const { bottom: _was, ...move } = d as Extract<Do, { do: 'move' }>
      return { ...move, to: p.path, ...(bottom ? { bottom } : {}) }
    }),
  })))
}

export function shufflePlaces(def: Def, at: At): Option<Do>[] {
  return places(reach(def, at)).map(p => doOption(p.words, () => ({ do: 'shuffle', place: p.path })))
}

export function runTargets(def: Def, at: At): Option<Do>[] {
  return (def.procedures ?? []).filter(p => `procedures.${p.id}` !== at.ref)
    .map(p => doOption(rulesetName(def, `procedures.${p.id}`), () => ({ do: 'run', ruleset: p.id })))
}

export function endWinners(def: Def, at: At, line?: Line): Option<Do>[] {
  const end = (words: string, winners: Winners) => doOption(words, () => ({ do: 'end', winners }))
  const test = condOf(line)?.tests.find(t => t.t === 'any' && !t.not && isPlayers(t.set)) as Extract<Test, { t: 'any' }> | undefined
  const me = at.trigger === 'method' ? end('me', { who: 'player', player: ref('me') }) : end('the current player', { who: 'player', player: ref('current') })
  return [
    me,
    ...(test ? [end('that player', { who: 'matching', where: test.where })] : []),
    ...(at.loop && isPlayers(at.loop) ? [end('each player in turn', { who: 'player', player: ref('each') })] : []),
    ...vars(def, 'player').filter(p => p.type === 'number').flatMap(p =>
      (['most', 'fewest'] as const).map(who => end(`the player with the ${who} ${p.name}`, { who, prop: p.id }))),
    end('nobody', { who: 'nobody' }),
  ]
}

export function forEachSets(def: Def, at: At): Option<Expr>[] {
  return [ref('players'), ...places(reach(def, { ...at, loop: undefined })).map(p => p.path)].map(set => ({
    words: sayOne(def, set, at), ast: set,
    apply: line => ({ kind: 'each', each: set, lines: line?.kind === 'each' ? line.lines : line ? [line] : [] }),
  }))
}

/** Where a line sits: its index among the ruleset's lines. */
export interface Position { lines: Line[]; index: number }

/** Stop goes on any line with a condition; Refuse only on the top lines of a method. */
export function exitsFor(at: At, { lines, index }: Position): Option<'stop' | 'refuse'>[] {
  const line = lines[index]
  const out: Option<'stop' | 'refuse'>[] = []
  if (line?.kind !== 'if') return out
  out.push({ words: 'Stop', ast: 'stop', apply: (l = line) => ({ ...(l as Extract<Line, { kind: 'if' }>), stop: true }) })
  if (at.trigger === 'method' && !at.loop && line.then.length === 0 && lines.slice(0, index).every(l => l.kind === 'refuse' || l.kind === 'rawRefuse'))
    out.push({ words: 'Refuse', ast: 'refuse', apply: (l = line) => ({ kind: 'refuse', cond: condOf(l)!, message: '' }) })
  return out
}

export const refuseWith = (message: string): Option<string> => ({ words: message, ast: message, apply: line => ({ ...(line as Extract<Line, { kind: 'refuse' }>), message }) })

