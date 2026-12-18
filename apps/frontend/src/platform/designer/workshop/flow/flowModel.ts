// The flow of a game, read from its scripts, and the few edits that keep that flow intact.
//
// The engine moves between stages only through `goto("x")`, `enter("x")` and `leave()` inside scripts (docs/specs/engine-core-format.md,
// section 13.3), so the order of the `phases` array says almost nothing: only the first stage is entered by position. This file reads every
// script of a definition (setup, stage hooks, action effects, rules, routines and questions that are called, piece rules), in text or in AST
// form, and collects the literal stage changes as arrows. A target that is worked out (`goto(next)`) is followed through routine parameters
// when the call gives a literal, and otherwise is marked as decided by a rule: it is never guessed.
//
// Editing rewrites only the literal stage id of a goto (and adds, moves or removes a stage). Everything else is returned deep-equal.
// A definition that is not edited is never touched, and a refusal says why in plain words.
import type { Expr, GameDefinition, PhaseDef, Script, Stmt } from '../../../../engine/types'

type Path = (string | number)[]

/** Where a literal stage id sits, so it can be rewritten in place. */
export type Site =
  | { kind: 'text'; path: Path; start: number; end: number }
  | { kind: 'ast'; path: Path }

export const siteKey = (s: Site): string => JSON.stringify(s.kind === 'text' ? [s.kind, s.path, s.start] : [s.kind, s.path])

// ── Reading scripts ──────────────────────────────────────────────────────────

type Arg = { k: 'lit'; v: string; site: Site | null } | { k: 'ref'; name: string } | { k: 'other' }
interface Call { fn: string; args: Arg[]; conditional: boolean }

interface Tok { t: 'id' | 'str' | 'num' | 'p'; v: string; s: number; e: number }

function tokenize(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (/\s/.test(c)) { i++; continue }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue }
    if (c === '/' && src[i + 1] === '*') { const j = src.indexOf('*/', i + 2); i = j < 0 ? src.length : j + 2; continue }
    if (c === '"' || c === "'") {
      let j = i + 1
      let v = ''
      while (j < src.length && src[j] !== c) { if (src[j] === '\\' && j + 1 < src.length) { v += src[j + 1]; j += 2 } else v += src[j++] }
      out.push({ t: 'str', v, s: i, e: Math.min(j + 1, src.length) })
      i = j + 1
      continue
    }
    if (/[A-Za-z_]/.test(c)) { let j = i + 1; while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++; out.push({ t: 'id', v: src.slice(i, j), s: i, e: j }); i = j; continue }
    if (/[0-9]/.test(c)) { let j = i + 1; while (j < src.length && /[0-9.]/.test(src[j])) j++; out.push({ t: 'num', v: src.slice(i, j), s: i, e: j }); i = j; continue }
    out.push({ t: 'p', v: c, s: i, e: i + 1 })
    i++
  }
  return out
}

/** The commands written as statements in a script's text. Calls inside expressions are not statements and are skipped. */
function scanText(src: string, path: Path): Call[] {
  const toks = tokenize(src)
  const out: Call[] = []
  let depth = 0
  for (let i = 0; i < toks.length; i++) {
    const tk = toks[i]
    if (tk.t === 'p' && tk.v === '{') depth++
    else if (tk.t === 'p' && tk.v === '}') depth = Math.max(0, depth - 1)
    const open = toks[i + 1]
    if (tk.t !== 'id' || !open || open.t !== 'p' || open.v !== '(') continue
    const prev = toks[i - 1]
    const braceless = !!prev && ((prev.t === 'p' && prev.v === ')') || (prev.t === 'id' && prev.v === 'else'))
    const atStart = !prev || (prev.t === 'p' && (prev.v === ';' || prev.v === '{' || prev.v === '}')) || braceless
    if (!atStart) continue
    const groups: Tok[][] = [[]]
    let nest = 0
    let k = i + 2
    for (; k < toks.length; k++) {
      const x = toks[k]
      if (x.t === 'p' && (x.v === '(' || x.v === '[' || x.v === '{')) nest++
      if (x.t === 'p' && (x.v === ')' || x.v === ']' || x.v === '}')) { if (nest === 0) break; nest-- }
      if (x.t === 'p' && x.v === ',' && nest === 0) { groups.push([]); continue }
      groups[groups.length - 1].push(x)
    }
    const args: Arg[] = groups.filter(g => g.length > 0).map((g): Arg => {
      if (g.length === 1 && g[0].t === 'str') return { k: 'lit', v: g[0].v, site: { kind: 'text', path, start: g[0].s, end: g[0].e } }
      if (g.length === 1 && g[0].t === 'id') return { k: 'ref', name: g[0].v }
      return { k: 'other' }
    })
    out.push({ fn: tk.v, args, conditional: depth > 0 || braceless })
  }
  return out
}

function argOf(a: unknown, path: Path): Arg {
  if (a && typeof a === 'object') {
    const n = a as { op?: string; value?: unknown; name?: unknown }
    if (n.op === 'lit' && typeof n.value === 'string') return { k: 'lit', v: n.value, site: { kind: 'ast', path } }
    if (n.op === 'ref' && typeof n.name === 'string') return { k: 'ref', name: n.name }
    return { k: 'other' }
  }
  if (typeof a === 'string') {
    const q = /^\s*"([^"\\]*)"\s*$/.exec(a)
    if (q) return { k: 'lit', v: q[1], site: null }
    if (/^\s*[A-Za-z_]\w*\s*$/.test(a)) return { k: 'ref', name: a.trim() }
  }
  return { k: 'other' }
}

function scanAst(stmts: Stmt[], path: Path, cond: boolean, out: Call[]): void {
  stmts.forEach((s, i) => {
    const p: Path = [...path, i]
    if (s.op === 'do') out.push({ fn: s.fn, args: s.args.map((a, j) => argOf(a, [...p, 'args', j])), conditional: cond })
    else if (s.op === 'if') { scanAst(s.then, [...p, 'then'], true, out); if (s.else) scanAst(s.else, [...p, 'else'], true, out) }
    else if (s.op === 'foreach') scanAst(s.do, [...p, 'do'], true, out)
  })
}

function scanScript(script: Script | Expr | undefined, path: Path): Call[] {
  if (typeof script === 'string') return scanText(script, path)
  if (Array.isArray(script)) { const out: Call[] = []; scanAst(script, path, false, out); return out }
  return []
}

// ── The model ────────────────────────────────────────────────────────────────

export interface Cause {
  kind: 'setup' | 'hook' | 'action' | 'rule' | 'question'
  id: string
  /** For a hook: which one. */
  hook?: string
  /** Plain words: "when the stage starts", "when Pass is played", "by the rule win". */
  text: string
}

export interface FlowEdge {
  /** Whose script it is: a stage, any stage (a rule), or the game start. */
  origin: 'stage' | 'any' | 'start'
  from: string
  /** The stage it goes to, or null when it is worked out. */
  to: string | null
  kind: 'goto' | 'enter'
  conditional: boolean
  cause: Cause
  /** The literal that names the target, when there is one. */
  site: Site | null
  /** For a worked-out target: what it is worked out from. */
  via?: string
}

export type Who = 'one' | 'all' | 'some'

export interface StageFlow {
  id: string
  name: string
  index: number
  first: boolean
  who: Who
  /** Players choose at the same time and the choices are revealed together. */
  secret: boolean
  /** Distinct literal places this stage goes to. */
  out: { to: string; kind: 'goto' | 'enter'; conditional: boolean }[]
  computedOut: boolean
  /** Hands control back to the stage it was opened on top of. */
  leaves: boolean
  /** Something in this stage can end the game. */
  ends: boolean
  /** `maybe`: nothing literal leads here, but the game has flow decided by a rule that could. */
  reached: 'yes' | 'maybe' | 'no'
  /** It has no way to move on and nothing ends the game. */
  stuck: boolean
  /** It has no actions and moves on at once. */
  passThrough: boolean
  /** A rule (not a stage) sends play here. */
  fromRule: boolean
}

export interface FlowModel {
  stages: StageFlow[]
  edges: FlowEdge[]
  /** The order to draw the stages in: the main line from the first stage, then the rest. */
  order: string[]
  /** Some stage change is worked out and could not be followed to a literal. */
  hasComputed: boolean
  /** A goto that names a stage that does not exist. */
  badTargets: { from: string; to: string }[]
  /** The game builds on another game; only part of its stages are here. */
  partial: boolean
}

const stageName = (p: PhaseDef): string => p.label || p.id

function whoOf(p: PhaseDef): { who: Who; secret: boolean } {
  const a = p.active
  const secret = p.mode === 'simultaneous'
  if (a === undefined || a === null || a === 'current') return { who: secret ? 'all' : 'one', secret }
  if (a === 'all') return { who: 'all', secret }
  return { who: secret ? 'all' : 'some', secret }
}

interface Source { origin: 'stage' | 'any' | 'start'; from: string; cause: Cause; script: Script | Expr | undefined; path: Path }

const HOOKS: { key: 'onEnter' | 'onExit' | 'onResume' | 'afterAll' | 'onTimeout'; text: string }[] = [
  { key: 'onEnter', text: 'when the stage starts' },
  { key: 'onExit', text: 'when the stage ends' },
  { key: 'onResume', text: 'when the stage is back in play' },
  { key: 'afterAll', text: 'once everyone has chosen' },
  { key: 'onTimeout', text: 'when time runs out' },
]

function sourcesOf(def: GameDefinition): Source[] {
  const out: Source[] = []
  if (def.setup !== undefined) out.push({ origin: 'start', from: '', cause: { kind: 'setup', id: 'setup', text: 'when the game is set up' }, script: def.setup, path: ['setup'] })
  def.phases.forEach((p, i) => {
    for (const h of HOOKS) out.push({ origin: 'stage', from: p.id, cause: { kind: 'hook', id: p.id, hook: h.key, text: h.text }, script: p[h.key], path: ['phases', i, h.key] })
    const et = p.endTurn
    if (et && typeof et === 'object' && et.do !== undefined) out.push({ origin: 'stage', from: p.id, cause: { kind: 'hook', id: p.id, hook: 'endTurn', text: 'when a turn ends' }, script: et.do, path: ['phases', i, 'endTurn', 'do'] })
    for (const aid of p.actions ?? []) {
      const ai = def.actions.findIndex(a => a.id === aid)
      if (ai >= 0) out.push({ origin: 'stage', from: p.id, cause: { kind: 'action', id: aid, text: `when ${def.actions[ai].label || aid} is played` }, script: def.actions[ai].effect, path: ['actions', ai, 'effect'] })
    }
  })
  ;(def.rules ?? []).forEach((r, i) => out.push({ origin: 'any', from: '', cause: { kind: 'rule', id: r.id, text: `by the rule ${r.id}` }, script: r.do, path: ['rules', i, 'do'] }))
  def.components.forEach((c, ci) => {
    ;(c.rules ?? []).forEach((r, i) => out.push({ origin: 'any', from: '', cause: { kind: 'rule', id: r.id, text: `by the rule ${r.id}` }, script: r.do, path: ['components', ci, 'rules', i, 'do'] }))
    for (const [k, v] of Object.entries(c.abilities ?? {})) out.push({ origin: 'any', from: '', cause: { kind: 'rule', id: `${c.id}.${k}`, text: `by ${c.id} ${k}` }, script: v, path: ['components', ci, 'abilities', k] })
    ;(c.items ?? []).forEach((it, ii) => {
      for (const [k, v] of Object.entries(it.abilities ?? {})) out.push({ origin: 'any', from: '', cause: { kind: 'rule', id: `${it.id}.${k}`, text: `by ${it.id} ${k}` }, script: v, path: ['components', ci, 'items', ii, 'abilities', k] })
      ;(it.rules ?? []).forEach((r, i) => out.push({ origin: 'any', from: '', cause: { kind: 'rule', id: r.id, text: `by the rule ${r.id}` }, script: r.do, path: ['components', ci, 'items', ii, 'rules', i, 'do'] }))
    })
  })
  return out
}

export function buildFlow(def: GameDefinition): FlowModel {
  const stageIds = new Set(def.phases.map(p => p.id))
  const procs = new Map((def.procedures ?? []).map((p, i) => [p.id, { p, i }]))
  const prompts = new Map((def.prompts ?? []).map((p, i) => [p.id, { p, i }]))
  const edges: FlowEdge[] = []
  const badTargets: { from: string; to: string }[] = []
  const leaves = new Set<string>()
  const ends = new Set<string>()
  let anyEnds = false
  const scanCache = new Map<string, Call[]>()
  const cached = (key: string, script: Script | Expr | undefined, path: Path): Call[] => {
    let c = scanCache.get(key)
    if (!c) { c = scanScript(script, path); scanCache.set(key, c) }
    return c
  }

  const resolve = (a: Arg | undefined, bind: Map<string, Arg>): Arg => {
    if (!a) return { k: 'other' }
    if (a.k === 'ref' && bind.has(a.name)) return bind.get(a.name) as Arg
    return a
  }

  const run = (src: Source, calls: Call[], bind: Map<string, Arg>, stack: string[], cond: boolean): void => {
    for (const c of calls) {
      const conditional = c.conditional || cond
      if (c.fn === 'goto' || c.fn === 'enter') {
        const a = resolve(c.args[0], bind)
        const kind = c.fn
        if (a.k === 'lit') {
          if (stageIds.has(a.v)) edges.push({ origin: src.origin, from: src.from, to: a.v, kind, conditional, cause: src.cause, site: a.site })
          else badTargets.push({ from: src.from, to: a.v })
        } else {
          edges.push({ origin: src.origin, from: src.from, to: null, kind, conditional, cause: src.cause, site: null, via: a.k === 'ref' ? a.name : undefined })
        }
      } else if (c.fn === 'leave') {
        if (src.origin === 'stage') leaves.add(src.from)
      } else if (c.fn === 'endGame') {
        if (src.origin === 'stage') ends.add(src.from)
        else anyEnds = true
      } else if (procs.has(c.fn) && !stack.includes(`p:${c.fn}`) && stack.length < 8) {
        const { p, i } = procs.get(c.fn) as { p: NonNullable<GameDefinition['procedures']>[number]; i: number }
        const nb = new Map<string, Arg>()
        p.params.forEach((name, j) => nb.set(name, resolve(c.args[j], bind)))
        run(src, cached(`p:${c.fn}`, p.body, ['procedures', i, 'body']), nb, [...stack, `p:${c.fn}`], conditional)
      } else if (c.fn === 'prompt') {
        const id = resolve(c.args[1], bind)
        if (id.k === 'lit' && prompts.has(id.v) && !stack.includes(`q:${id.v}`) && stack.length < 8) {
          const { p, i } = prompts.get(id.v) as { p: NonNullable<GameDefinition['prompts']>[number]; i: number }
          const nb = new Map<string, Arg>()
          ;(p.params ?? []).forEach((name, j) => nb.set(name, resolve(c.args[2 + j], bind)))
          const next = [...stack, `q:${id.v}`]
          const qsrc: Source = { ...src, cause: { kind: 'question', id: id.v, text: `by the question ${id.v}` } }
          if (p.do !== undefined) run(qsrc, cached(`q:${id.v}:do`, p.do, ['prompts', i, 'do']), nb, next, conditional)
          ;(p.choices ?? []).forEach((ch, ci) => { if (ch.do !== undefined) run(qsrc, cached(`q:${id.v}:c${ci}`, ch.do, ['prompts', i, 'choices', ci, 'do']), nb, next, true) })
          if (typeof p.onTimeout === 'string' || Array.isArray(p.onTimeout)) run(qsrc, cached(`q:${id.v}:t`, p.onTimeout, ['prompts', i, 'onTimeout']), nb, next, true)
        }
      }
    }
  }

  for (const src of sourcesOf(def)) run(src, scanScript(src.script, src.path), new Map(), [], false)

  const hasComputed = edges.some(e => e.to === null)
  const first = def.phases[0]?.id
  const reachedSet = new Set<string>()
  const queue: string[] = []
  const push = (id: string | null | undefined): void => { if (id && !reachedSet.has(id)) { reachedSet.add(id); queue.push(id) } }
  push(first)
  for (const e of edges) if (e.origin !== 'stage') push(e.to)
  while (queue.length) {
    const s = queue.shift() as string
    for (const e of edges) if (e.origin === 'stage' && e.from === s) push(e.to)
  }
  const computedLive = edges.some(e => e.to === null && (e.origin !== 'stage' || reachedSet.has(e.from)))

  const stages: StageFlow[] = def.phases.map((p, index) => {
    const mine = edges.filter(e => e.origin === 'stage' && e.from === p.id)
    const out: StageFlow['out'] = []
    for (const e of mine) {
      if (e.to === null) continue
      const hit = out.find(o => o.to === e.to && o.kind === e.kind)
      if (hit) hit.conditional = hit.conditional && e.conditional
      else out.push({ to: e.to, kind: e.kind, conditional: e.conditional })
    }
    const w = whoOf(p)
    const noActions = (p.actions?.length ?? 0) === 0
    return {
      id: p.id, name: stageName(p), index, first: index === 0, who: w.who, secret: w.secret,
      out,
      computedOut: mine.some(e => e.to === null),
      leaves: leaves.has(p.id),
      ends: ends.has(p.id),
      reached: reachedSet.has(p.id) ? 'yes' : computedLive ? 'maybe' : 'no',
      stuck: false,
      passThrough: noActions && mine.some(e => e.to !== null && e.kind === 'goto' && !e.conditional && e.cause.hook === 'onEnter'),
      fromRule: edges.some(e => e.origin !== 'stage' && e.to === p.id),
    }
  })
  for (const s of stages) s.stuck = s.out.filter(o => o.to !== s.id || o.kind === 'enter').length === 0 && !s.computedOut && !s.leaves && !s.ends && !anyEnds

  // The order to draw in: reverse post-order from the first stage, so a stage comes after the ones that lead to it (loops go back).
  // The first way on is the main line; stages opened on top (enter) follow the ones reached by goto.
  const byId = new Map(stages.map(s => [s.id, s]))
  const seen = new Set<string>()
  const post: string[] = []
  const visit = (id: string): void => {
    if (seen.has(id)) return
    seen.add(id)
    const s = byId.get(id)
    if (s) {
      const next = [...s.out.filter(o => o.kind === 'goto'), ...s.out.filter(o => o.kind === 'enter')]
      for (const o of next.reverse()) visit(o.to)
    }
    post.push(id)
  }
  const roots: string[] = []
  if (first) roots.push(first)
  for (const e of edges) if (e.origin !== 'stage' && e.to) roots.push(e.to)
  const done = new Set<string>()
  // Each separate piece is laid out on its own, in the order the pieces are found, so an unreached chain stays together.
  const order: string[] = []
  for (const r of [...roots, ...stages.map(s => s.id)]) {
    if (done.has(r) || seen.has(r)) continue
    post.length = 0
    visit(r)
    for (const id of post.reverse()) { if (!done.has(id)) { done.add(id); order.push(id) } }
  }

  return { stages, edges, order, hasComputed, badTargets, partial: !!def.extends }
}

/** The literal arrows from one stage to another, in the order they were found. */
export const edgesBetween = (m: FlowModel, from: string, to: string): FlowEdge[] => m.edges.filter(e => e.origin === 'stage' && e.from === from && e.to === to)

// ── Edits ────────────────────────────────────────────────────────────────────

export type EditResult = { ok: true; def: GameDefinition; stageId: string; message: string } | { ok: false; reason: string }

const refuse = (reason: string): EditResult => ({ ok: false, reason })
const nameOf = (m: FlowModel, id: string): string => m.stages.find(s => s.id === id)?.name ?? id

function updateIn(root: unknown, path: Path, f: (v: unknown) => unknown): unknown {
  if (path.length === 0) return f(root)
  const [k, ...rest] = path
  if (Array.isArray(root)) { const copy = root.slice(); copy[k as number] = updateIn(root[k as number], rest, f); return copy }
  const o = root as Record<string, unknown>
  return { ...o, [k]: updateIn(o[k as string], rest, f) }
}

/** Write a new stage id into every literal in `sites`. Nothing else changes. */
export function rewrite(def: GameDefinition, sites: Site[], id: string): GameDefinition {
  let next: unknown = def
  const text = new Map<string, Extract<Site, { kind: 'text' }>[]>()
  const seen = new Set<string>()
  for (const s of sites) {
    const k = siteKey(s)
    if (seen.has(k)) continue
    seen.add(k)
    if (s.kind === 'ast') next = updateIn(next, s.path, n => ({ ...(n as object), value: id }))
    else { const key = JSON.stringify(s.path); text.set(key, [...(text.get(key) ?? []), s]) }
  }
  for (const list of text.values()) {
    const sorted = list.slice().sort((a, b) => b.start - a.start)
    next = updateIn(next, sorted[0].path, v => {
      let src = v as string
      for (const s of sorted) src = `${src.slice(0, s.start)}${JSON.stringify(id)}${src.slice(s.end)}`
      return src
    })
  }
  return next as GameDefinition
}

/** The sites of these edges, or a reason it cannot be done: a site must be known, and every arrow that uses it must be one we mean to change. */
function sitesOf(m: FlowModel, edges: FlowEdge[], mine: (e: FlowEdge) => boolean, shared: string): Site[] | string {
  const sites = new Map<string, Site>()
  for (const e of edges) {
    if (!e.site) return 'The stage it leads to is written in a way that cannot be changed from here.'
    sites.set(siteKey(e.site), e.site)
  }
  for (const e of m.edges) {
    if (e.site && sites.has(siteKey(e.site)) && !mine(e)) return shared
  }
  return [...sites.values()]
}

function uniqueId(base: string, taken: string[]): string {
  if (!taken.includes(base)) return base
  let n = 2
  while (taken.includes(`${base}${n}`)) n++
  return `${base}${n}`
}

function newStage(def: GameDefinition, goesTo?: string): PhaseDef {
  const id = uniqueId('stage', def.phases.map(p => p.id))
  const labels = def.phases.map(p => p.label)
  const label = uniqueId('New stage', labels.filter((l): l is string => !!l)).replace(/^New stage(\d+)$/, 'New stage $1')
  const s: PhaseDef = { id, label, active: 'current', actions: [] }
  if (goesTo) s.onEnter = `goto(${JSON.stringify(goesTo)});`
  return s
}

function guard(def: GameDefinition, m: FlowModel): string | null {
  if (m.partial) return 'This add-on builds on another game, so only part of its stages are here.'
  if (m.badTargets.length) return `A stage change points to "${m.badTargets[0].to}", which is not a stage.`
  void def
  return null
}

function withStageAt(def: GameDefinition, stage: PhaseDef, at: number): GameDefinition {
  const list = def.phases.slice()
  list.splice(at, 0, stage)
  return { ...def, phases: list }
}

/** Put a new stage between A and B: every literal `goto` that leads from A to B now leads to the new stage, which moves on to B. */
export function insertBetween(def: GameDefinition, aId: string, bId: string): EditResult {
  const m = buildFlow(def)
  const g = guard(def, m)
  if (g) return refuse(g)
  const a = m.stages.find(s => s.id === aId)
  const b = m.stages.find(s => s.id === bId)
  if (!a || !b) return refuse('That stage is not in the game.')
  if (aId === bId) return refuse('A stage that goes back to itself has nowhere to put a stage between.')
  const hits = edgesBetween(m, aId, bId).filter(e => e.kind === 'goto')
  if (hits.length === 0) {
    return refuse(edgesBetween(m, aId, bId).length > 0
      ? `${b.name} opens on top of ${a.name} and hands back with leave(), so a stage cannot be put between them.`
      : `${a.name} does not lead to ${b.name}.`)
  }
  if (a.computedOut) return refuse(`${a.name} also moves on by a rule that is worked out, so every way out of it cannot be followed.`)
  const sites = sitesOf(m, hits, e => e.origin === 'stage' && e.from === aId, `The step from ${a.name} to ${b.name} is written inside something other stages use too, so changing it would change them.`)
  if (typeof sites === 'string') return refuse(sites)
  const stage = newStage(def, bId)
  const at = def.phases.findIndex(p => p.id === aId) + 1
  return { ok: true, def: withStageAt(rewrite(def, sites, stage.id), stage, at), stageId: stage.id, message: `Added ${stage.label} between ${a.name} and ${b.name}.` }
}

/** Put a new stage in front of B: everything that leads to B now leads to the new stage, and if B was first, the new stage is. */
export function insertBefore(def: GameDefinition, bId: string): EditResult {
  const m = buildFlow(def)
  const g = guard(def, m)
  if (g) return refuse(g)
  const b = m.stages.find(s => s.id === bId)
  if (!b) return refuse('That stage is not in the game.')
  const hits = m.edges.filter(e => e.to === bId && e.kind === 'goto' && !(e.origin === 'stage' && e.from === bId))
  if (m.edges.some(e => e.to === bId && e.kind === 'enter')) return refuse(`${b.name} opens on top of another stage, so a stage cannot be put before it.`)
  if (!b.first && hits.length === 0) return refuse(`Nothing leads to ${b.name}, so a stage before it would not run.`)
  if (m.edges.some(e => e.to === null && e.origin !== 'stage')) return refuse('A rule decides where play goes next, so every way into this stage cannot be followed.')
  const sites = hits.length ? sitesOf(m, hits, e => e.to === bId, '') : []
  if (typeof sites === 'string') return refuse(sites)
  const stage = newStage(def, bId)
  const at = b.first ? 0 : def.phases.findIndex(p => p.id === bId)
  return { ok: true, def: withStageAt(rewrite(def, sites, stage.id), stage, at), stageId: stage.id, message: `Added ${stage.label} before ${b.name}.` }
}

/** Add a stage after A. If A moves on to one stage, the new stage goes between them. If A has no way on, the new stage is added after it and nothing leads there yet. */
export function appendAfter(def: GameDefinition, aId: string): EditResult {
  const m = buildFlow(def)
  const g = guard(def, m)
  if (g) return refuse(g)
  const a = m.stages.find(s => s.id === aId)
  if (!a) return refuse('That stage is not in the game.')
  const targets = [...new Set(a.out.filter(o => o.kind === 'goto' && o.to !== aId).map(o => o.to))]
  if (a.computedOut) return refuse(`${a.name} moves on by a rule that is worked out, so a stage cannot be put after it.`)
  if (targets.length > 1) return refuse(`${a.name} can go to ${targets.length} different stages, so it is not clear which one to put the new stage before.`)
  if (targets.length === 1) return insertBetween(def, aId, targets[0])
  const stage = newStage(def)
  const at = def.phases.findIndex(p => p.id === aId) + 1
  return { ok: true, def: withStageAt(def, stage, at), stageId: stage.id, message: `Added ${stage.label} after ${a.name}. Nothing leads to it yet.` }
}

/** Take a stage out. Everything that led to it now leads to the stage it moved on to. */
export function removeStage(def: GameDefinition, id: string): EditResult {
  const m = buildFlow(def)
  const g = guard(def, m)
  if (g) return refuse(g)
  const s = m.stages.find(x => x.id === id)
  if (!s) return refuse('That stage is not in the game.')
  const into = m.edges.filter(e => e.to === id && !(e.origin === 'stage' && e.from === id))
  if (into.some(e => e.kind === 'enter')) return refuse(`${s.name} is opened on top of another stage, so taking it out would leave that stage stuck.`)
  if (s.computedOut) return refuse(`${s.name} moves on by a rule that is worked out, so what to connect around it is not clear.`)
  const targets = [...new Set(s.out.filter(o => o.to !== id).map(o => o.to))]
  if (targets.length > 1) return refuse(`${s.name} can go to ${targets.length} different stages, so what to connect around it is not clear.`)
  if (m.edges.some(e => e.to === null && e.origin !== 'stage')) return refuse('A rule decides where play goes next, so every way into this stage cannot be followed.')
  const rest = def.phases.filter(p => p.id !== id)
  if (rest.length === 0) return { ok: true, def: { ...def, phases: rest }, stageId: '', message: `Removed ${s.name}.` }
  const target = targets[0]
  if (into.length > 0 && !target) return refuse(`${s.name} is where play ends, so the stages that lead to it would have nowhere to go.`)
  let next = def
  if (into.length > 0) {
    const sites = sitesOf(m, into, e => e.to === id, '')
    if (typeof sites === 'string') return refuse(sites)
    next = rewrite(def, sites, target)
  }
  let phases = next.phases.filter(p => p.id !== id)
  if (s.first && target) {
    const t = phases.find(p => p.id === target)
    if (t) phases = [t, ...phases.filter(p => p.id !== target)]
  }
  return { ok: true, def: { ...next, phases }, stageId: (s.first ? phases[0] : phases[Math.max(0, Math.min(def.phases.findIndex(p => p.id === id), phases.length - 1))]).id, message: `Removed ${s.name}${target ? `; what led to it now leads to ${nameOf(m, target)}` : ''}.` }
}

/** Why the order cannot be changed by the picture, or null when it can. The flow must be one line of single arrows (or one loop of them). */
function linearProblem(m: FlowModel): string | null {
  if (m.hasComputed) return 'Some stage changes are decided by a rule, so the order is not just a list. Change the rule instead.'
  if (m.edges.some(e => e.origin !== 'stage' && e.to)) return 'A rule sends play to a stage, so the order is not just a list. Change the rule instead.'
  return null
}

/** Move a stage one place earlier (-1) or later (+1) along the flow. Allowed only when the flow is one line (or one loop) of single arrows. */
export function moveStage(def: GameDefinition, id: string, delta: -1 | 1): EditResult {
  const m = buildFlow(def)
  const g = guard(def, m)
  if (g) return refuse(g)
  const s = m.stages.find(x => x.id === id)
  if (!s) return refuse('That stage is not in the game.')
  const lp = linearProblem(m)
  if (lp) return refuse(lp)
  if (m.edges.length === 0) {
    // No stage change anywhere: the list is the whole story, and the first stage is the one entered first.
    const at = def.phases.findIndex(p => p.id === id)
    const to = at + delta
    if (to < 0 || to >= def.phases.length) return refuse(`${s.name} is already ${delta < 0 ? 'first' : 'last'}.`)
    const list = def.phases.slice()
    ;[list[at], list[to]] = [list[to], list[at]]
    return { ok: true, def: { ...def, phases: list }, stageId: id, message: `Moved ${s.name} ${delta < 0 ? 'earlier' : 'later'}${to === 0 ? '. It now runs first' : ''}.` }
  }
  const chain = m.order.filter(x => m.stages.find(y => y.id === x)?.reached === 'yes')
  const others = def.phases.filter(p => !chain.includes(p.id)).map(p => p.id)
  const byId = new Map(def.phases.map(p => [p.id, p]))
  const build = (l: string[], o: string[]): GameDefinition => ({ ...def, phases: [...l, ...o].map(x => byId.get(x) as PhaseDef) })

  if (!chain.includes(id)) {
    const at = others.indexOf(id)
    const to = at + delta
    if (to < 0 || to >= others.length) return refuse(`${s.name} is already ${delta < 0 ? 'first' : 'last'} of the stages nothing leads to.`)
    const o = others.slice()
    ;[o[at], o[to]] = [o[to], o[at]]
    return { ok: true, def: build(chain, o), stageId: id, message: `Moved ${s.name} ${delta < 0 ? 'earlier' : 'later'}.` }
  }

  const at = chain.indexOf(id)
  const to = at + delta
  if (to < 0 || to >= chain.length) return refuse(`${s.name} is already ${delta < 0 ? 'first' : 'last'}.`)
  const next = chain.slice()
  ;[next[at], next[to]] = [next[to], next[at]]
  const mine = (st: string): FlowEdge[] => m.edges.filter(e => e.origin === 'stage' && e.from === st)
  // One line of single arrows: each stage has at most one way on, and it is the next stage (the last may close the loop to the first).
  let loop = false
  for (let i = 0; i < chain.length; i++) {
    const es = mine(chain[i])
    const tg = [...new Set(es.map(e => e.to))]
    if (es.some(e => e.kind !== 'goto')) return refuse('A stage opens on top of another, so the order is not just a list.')
    if (tg.length > 1) return refuse(`${nameOf(m, chain[i])} can go to more than one stage, so the order is not just a list.`)
    if (tg.length === 1) {
      if (i < chain.length - 1 && tg[0] !== chain[i + 1]) return refuse(`${nameOf(m, chain[i])} does not go to the next stage in the picture, so the order is not just a list.`)
      if (i === chain.length - 1) { if (tg[0] === chain[0]) loop = true; else return refuse(`${nameOf(m, chain[i])} goes back into the middle, so the order is not just a list.`) }
    } else if (i < chain.length - 1) return refuse(`${nameOf(m, chain[i])} has no way on to ${nameOf(m, chain[i + 1])}.`)
  }
  if (!loop && next[next.length - 1] !== chain[chain.length - 1]) return refuse(`${nameOf(m, chain[chain.length - 1])} ends the line, so nothing can move past it.`)
  let out = def
  const wanted = (i: number): string | null => (i < next.length - 1 ? next[i + 1] : loop ? next[0] : null)
  const all: Site[] = []
  const plan: { sites: Site[]; to: string }[] = []
  for (let i = 0; i < next.length; i++) {
    const es = mine(next[i]).filter(e => e.to !== null)
    const want = wanted(i)
    if (!want || es.length === 0) continue
    if (es.every(e => e.to === want)) continue
    const sites = sitesOf(m, es, e => e.origin === 'stage' && e.from === next[i], `The step from ${nameOf(m, next[i])} is written inside something other stages use too, so changing it would change them.`)
    if (typeof sites === 'string') return refuse(sites)
    all.push(...sites)
    plan.push({ sites, to: want })
  }
  // Sites that change must belong to one stage each, or the rewrites would fight.
  const keys = all.map(siteKey)
  if (new Set(keys).size !== keys.length) return refuse('Two stages share one step, so the order cannot be changed from here.')
  for (const p of plan) out = rewrite(out, p.sites, p.to)
  const moved = out.phases
  const byOut = new Map(moved.map(p => [p.id, p]))
  out = { ...out, phases: [...next, ...others].map(x => byOut.get(x) as PhaseDef) }
  return { ok: true, def: out, stageId: id, message: `Moved ${s.name} ${delta < 0 ? 'earlier' : 'later'}${to === 0 ? '. It now runs first' : ''}.` }
}
