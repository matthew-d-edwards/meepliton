// Questions the game can ask (format reference, 20.5 and 20.6), in the words the builder uses.
import { withPhaseScript } from '../../../engine/phaseRules'
import type { ActionDef, Expr, GameDefinition, PhaseEvent, PromptChoiceDef, PromptDef, RuleDef, Script, Stmt } from '../../../engine/types'
import { uniqueId } from '../fields'
import { textExpr } from './sentence/plainText'
import type { CmdResult } from './commands'
import { formatNode, hasComment, isCall, isLit, isObj, isRef, parseText, primeParse } from './sentence/ast'
import { formatKeepingNotes, hasNotes, parseScriptKeepingComments } from './sentence/comments'
import { envForRule } from './sentence/env'
import { GAME, nameOf } from './model'
import type { Thing } from './model'

export type PromptKind = 'choices' | 'yesno' | 'pick' | 'order' | 'number' | 'text'

export const KIND_OPTIONS: { value: PromptKind; label: string; hint: string }[] = [
  { value: 'choices', label: 'Pick from choices', hint: 'Buttons the player presses, each with its own wording.' },
  { value: 'yesno', label: 'Yes or no', hint: 'Two buttons, Yes and No.' },
  { value: 'pick', label: 'Pick a piece', hint: 'The player chooses one or more real pieces from a place.' },
  { value: 'number', label: 'A number', hint: 'The player types a whole number between a smallest and a largest.' },
  { value: 'text', label: 'Some text', hint: 'The player types a short word or line.' },
]

const isYesNo = (cs: PromptChoiceDef[] | undefined): boolean => !!cs && cs.length === 2 && cs[0].id === 'yes' && cs[1].id === 'no'

export function kindOfPrompt(p: PromptDef): PromptKind {
  if (p.pick) return 'pick'
  if (p.order) return 'order'
  if (p.number) return 'number'
  if (p.entry) return 'text'
  return isYesNo(p.choices) ? 'yesno' : 'choices'
}

export const YES_NO: PromptChoiceDef[] = [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }]

const INPUT_KEYS = ['choices', 'pick', 'order', 'number', 'entry', 'do'] as const

/** Switch what the player answers with. What belonged to the old kind goes; the wording, timing and the rest stay. */
export function changePromptKind(p: PromptDef, kind: PromptKind): PromptDef {
  const cur = kindOfPrompt(p)
  if (cur === kind) return p
  if ((cur === 'choices' || cur === 'yesno') && (kind === 'choices' || kind === 'yesno')) {
    return { ...p, choices: kind === 'yesno' ? YES_NO.map(c => ({ ...c })) : (p.choices && !isYesNo(p.choices) ? p.choices : TWO_CHOICES()) }
  }
  const n: PromptDef = { ...p }
  for (const k of INPUT_KEYS) delete n[k]
  if (typeof n.onTimeout === 'string' && (p.choices ?? []).some(c => c.id === n.onTimeout)) delete n.onTimeout
  if (kind === 'choices') n.choices = TWO_CHOICES()
  else if (kind === 'yesno') n.choices = YES_NO.map(c => ({ ...c }))
  else {
    if (kind === 'pick') n.pick = { from: '', count: 1 }
    else if (kind === 'order') n.order = { from: '' }
    else if (kind === 'number') n.number = { min: '1', max: '10' }
    else n.entry = { maxLength: 40 }
    n.do = ''
  }
  return n
}

const TWO_CHOICES = (): PromptChoiceDef[] => [{ id: 'first', label: 'First choice' }, { id: 'second', label: 'Second choice' }]

export function newPrompt(def: GameDefinition, kind: PromptKind): PromptDef {
  const id = uniqueId(kind === 'yesno' ? 'sure' : 'question', (def.prompts ?? []).map(p => p.id))
  const base: PromptDef = { id, text: textExpr(kind === 'yesno' ? 'Are you sure?' : 'What do you choose?'), choices: kind === 'yesno' ? YES_NO.map(c => ({ ...c })) : TWO_CHOICES() }
  return kind === 'choices' || kind === 'yesno' ? base : changePromptKind(base, kind)
}

export function addPrompt(def: GameDefinition, kind: PromptKind): CmdResult {
  const p = newPrompt(def, kind)
  const list = def.prompts ?? []
  return { def: { ...def, prompts: [...list, p] }, select: { kind: 'prompt', id: p.id }, focus: `prompts[${list.length}].text`, message: `Added a question, ${p.id}. Write what it asks and what each answer does.` }
}

export const PROMPT_KIND_ENTRIES = KIND_OPTIONS

/** An id for a choice from its words: letters and digits, never taken twice. */
export function choiceIdFrom(label: string, taken: string[]): string {
  const words = label.replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
  const camel = words.map((w, i) => (i === 0 ? w[0].toLowerCase() + w.slice(1) : w[0].toUpperCase() + w.slice(1))).join('')
  const base = /^[a-z]/.test(camel) ? camel : camel ? `c${camel}` : 'choice'
  return uniqueId(base, taken)
}

export const scriptIsEmpty = (s: Script | undefined): boolean => s === undefined || s === '' || (Array.isArray(s) && s.length === 0)
export type { Expr }

// ── "Ask a question" from a menu ─────────────────────────────────────────────

const argsFor = (p: PromptDef | undefined): string => (p?.params ?? []).map(() => '0').join(', ')

function appendStep(s: Script | undefined, line: string, stmt: Stmt, first: boolean): Script {
  if (typeof s === 'string' || s === undefined) {
    const t = (s ?? '').trim()
    return t === '' ? line : first ? `${line}\n${t}` : `${t}\n${line}`
  }
  return first ? [stmt, ...s] : [...s, stmt]
}

/** An action asks the player something first (the move waits for the answer) or when it is done. */
export function askFromAction(def: GameDefinition, actionId: string, promptId: string, first: boolean): CmdResult | null {
  const i = def.actions.findIndex(a => a.id === actionId)
  const q = (def.prompts ?? []).find(p => p.id === promptId)
  if (i < 0 || !q) return null
  const a = def.actions[i]
  const vals = (q.params ?? []).map(() => 0 as Expr)
  const line = first ? `hold("${promptId}"${argsFor(q) ? `, ${argsFor(q)}` : ''});` : `prompt(me, "${promptId}"${argsFor(q) ? `, ${argsFor(q)}` : ''});`
  const stmt: Stmt = first ? { op: 'do', fn: 'hold', args: [{ op: 'lit', value: promptId }, ...vals] } : { op: 'do', fn: 'prompt', args: [{ op: 'ref', name: 'me' }, { op: 'lit', value: promptId }, ...vals] }
  const n: ActionDef = { ...a, effect: appendStep(a.effect, line, stmt, first) }
  return { def: { ...def, actions: def.actions.map((x, j) => (j === i ? n : x)) }, select: { kind: 'action', id: actionId }, focus: `actions[${i}].effect`, message: first ? `${a.label || actionId} now asks the question first and waits for the answer.` : `${a.label || actionId} now asks the question when it is done.` }
}

export function askFromRule(def: GameDefinition, ruleId: string, promptId: string): CmdResult | null {
  const rules = def.rules ?? []
  const i = rules.findIndex(r => r.id === ruleId)
  const q = (def.prompts ?? []).find(p => p.id === promptId)
  if (i < 0 || !q) return null
  const vals = (q.params ?? []).map(() => 0 as Expr)
  const stmt: Stmt = { op: 'do', fn: 'prompt', args: [{ op: 'ref', name: 'current' }, { op: 'lit', value: promptId }, ...vals] }
  const r = rules[i]
  const n: RuleDef = { ...r, do: appendStep(r.do, `prompt(current, "${promptId}"${argsFor(q) ? `, ${argsFor(q)}` : ''});`, stmt, false) }
  return { def: { ...def, rules: rules.map((x, j) => (j === i ? n : x)) }, select: { kind: 'rule', id: ruleId }, focus: `rules[${i}].do`, message: `${ruleId} now asks the current player the question.` }
}

// ── The tiles a designer sees for "what the player answers with" ─────────────

export type TileKind = 'yesno' | 'choices' | 'piece' | 'player' | 'number' | 'text'

export const TILE_OPTIONS: { value: TileKind; label: string }[] = [
  { value: 'yesno', label: 'Yes or no' },
  { value: 'choices', label: 'Pick one of\u2026' },
  { value: 'piece', label: 'Pick a card or piece' },
  { value: 'player', label: 'Pick a player' },
  { value: 'number', label: 'A number' },
  { value: 'text', label: 'Some text' },
]

const PLAYER_LIST = /^\s*(players|order|(opponents|teammates)\s*\([^()]*\))\s*$/

/** A pick that chooses among players (a list of players), not pieces or places. */
export const pickIsPlayers = (from: Expr | undefined): boolean => typeof from === 'string' && PLAYER_LIST.test(from)

export function tileOfPrompt(p: PromptDef): TileKind | 'order' {
  const k = kindOfPrompt(p)
  if (k === 'order') return 'order'
  if (k === 'pick') return pickIsPlayers(p.pick?.from) ? 'player' : 'piece'
  return k
}

export const PLAYER_PICKS = (teams: boolean): { value: string; label: string }[] => [
  { value: 'opponents(me)', label: 'Another player' },
  { value: 'players', label: 'Anyone, even them' },
  ...(teams ? [{ value: 'teammates(me)', label: 'A teammate' }] : []),
]

export function changeTile(p: PromptDef, tile: TileKind): PromptDef {
  const cur = tileOfPrompt(p)
  if (cur === tile) return p
  if (tile === 'player') {
    const n = kindOfPrompt(p) === 'pick' ? { ...p, pick: { ...(p.pick as NonNullable<PromptDef['pick']>), from: 'opponents(me)' } } : changePromptKind(p, 'pick')
    return { ...n, pick: { ...(n.pick as NonNullable<PromptDef['pick']>), from: 'opponents(me)', count: 1 }, text: p.text }
  }
  if (tile === 'piece') {
    if (kindOfPrompt(p) === 'pick') return { ...p, pick: { ...(p.pick as NonNullable<PromptDef['pick']>), from: '' } }
    return changePromptKind(p, 'pick')
  }
  return changePromptKind(p, tile)
}

// ── Who is asked, and where a question is asked from ─────────────────────────

export type Path = (string | number)[]

const WHEN_WORD: Record<PhaseEvent, string> = { entered: 'starts', left: 'ends', resumed: 'resumes', resolved: 'resolves', timeout: 'times out' }

export const getAt = (root: unknown, path: Path): unknown =>
  path.reduce<unknown>((o, k) => (o === null || typeof o !== 'object' ? undefined : (o as Record<string | number, unknown>)[k]), root)

export function setAt<T>(root: T, path: Path, value: unknown): T {
  if (path.length === 0) return value as T
  const [k, ...rest] = path
  if (Array.isArray(root)) return root.map((x, i) => (i === k ? setAt(x, rest, value) : x)) as unknown as T
  const o = (root ?? {}) as Record<string, unknown>
  return { ...o, [String(k)]: setAt(o[String(k)], rest, value) } as T
}

export function unsetAt<T>(root: T, path: Path): T {
  const parent = getAt(root, path.slice(0, -1)) as Record<string, unknown> | undefined
  if (parent === undefined || parent === null || Array.isArray(parent)) return root
  const { [String(path[path.length - 1])]: _gone, ...rest } = parent
  return setAt(root, path.slice(0, -1), rest)
}

const STMT_OPS = ['var', 'assign', 'if', 'foreach', 'do']
const isStmtList = (v: unknown): v is Stmt[] => Array.isArray(v) && v.length > 0 && v.every(x => isObj(x) && STMT_OPS.includes(x.op))
const SCRIPT_KEY = /^(effect|do|body|setup|on[A-Z]\w*)$/

/** Every script in the game (text or steps) with where it lives. Steps are not entered: a script is one slot. */
export function collectScripts(def: GameDefinition): { path: Path; value: Script }[] {
  const out: { path: Path; value: Script }[] = []
  const walk = (node: unknown, path: Path): void => {
    if (Array.isArray(node)) { node.forEach((x, i) => walk(x, [...path, i])); return }
    if (node === null || typeof node !== 'object') return
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (path.length === 0 && k === 'builder') continue
      if (SCRIPT_KEY.test(k) && (typeof v === 'string' || isStmtList(v))) out.push({ path: [...path, k], value: v })
      else walk(v, [...path, k])
    }
  }
  walk(def, [])
  return out
}

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Does this script ask or hold the question? A cheap check before anything is parsed. */
export function mentionsPrompt(v: Script, promptId: string): boolean {
  if (typeof v === 'string') return new RegExp(`\\b(prompt|hold)\\s*\\([^;]*"${esc(promptId)}"`).test(v)
  const j = JSON.stringify(v)
  return /"fn":"(prompt|hold)"/.test(j) && j.includes(`"value":${JSON.stringify(promptId)}`)
}

// What names mean where a question is asked from.
export type SiteKind = 'move' | 'rule' | 'step' | 'question' | 'routine' | 'piece' | 'setup' | 'other'

export interface WhoCtx {
  /** `me` is the player who acted; where it is not, `current` is used. */
  me: boolean
  /** Names that hold a player here (a move's player pick, a rule's "player"). */
  chosen: string[]
  seats: number
  teams: boolean
  actorLabel: string
}

export interface SlotInfo { path: Path; kind: SiteKind; thing: Thing | null; label: string; ctx: WhoCtx }

const PLAYERISH_FROM = /^\s*(players|order|(opponents|teammates)\s*\(|filter\s*\(\s*(players|order|opponents|teammates))/

function ctxFor(def: GameDefinition, kind: SiteKind, over: Partial<WhoCtx> = {}): WhoCtx {
  const m = def.meta as Partial<GameDefinition['meta']> | undefined
  return {
    me: kind === 'move' || kind === 'rule' || kind === 'question' || kind === 'piece',
    chosen: [],
    seats: Math.max(1, Math.trunc(m?.maxPlayers ?? 2)),
    teams: m?.teams === 'seatParity',
    actorLabel: kind === 'question' ? 'The player who answered' : kind === 'move' || kind === 'rule' || kind === 'piece' ? 'The player who moved' : 'The current player',
    ...over,
  }
}

/** What a script slot is: a move's effect, a rule, a step's start, a question's answer... with the names it can use for "who". */
export function describeSlot(def: GameDefinition, path: Path): SlotInfo {
  const [head, i, key] = path
  const idx = typeof i === 'number' ? i : -1
  if (head === 'actions' && idx >= 0 && key === 'effect') {
    const a = def.actions[idx]
    const chosen = (a?.params ?? []).filter(x => x.name && (((x as { kind?: string }).kind === 'player') || (typeof x.from === 'string' && PLAYERISH_FROM.test(x.from)))).map(x => x.name)
    return { path, kind: 'move', thing: a ? { kind: 'action', id: a.id } : null, label: a?.label || a?.id || 'A move', ctx: ctxFor(def, 'move', { chosen }) }
  }
  if (head === 'rules' && idx >= 0 && key === 'do') {
    const r = (def.rules ?? [])[idx]
    const me = !!r && !['turn', 'timer', 'always'].includes(r.on)
    const chosen = r ? envForRule(def, r).playerVars : []
    return { path, kind: 'rule', thing: r ? { kind: 'rule', id: r.id } : null, label: r ? nameOf(def, { kind: 'rule', id: r.id }) : 'A rule', ctx: ctxFor(def, 'rule', { me, chosen, ...(me ? {} : { actorLabel: 'The current player' }) }) }
  }
  if (head === 'phases' && idx >= 0) {
    const ph = def.phases[idx]
    const on = path[2] === 'rules' ? ph?.rules?.[Number(path[3])]?.on : undefined
    const when = on === undefined ? String(key) : WHEN_WORD[on]
    return { path, kind: 'step', thing: ph ? { kind: 'stage', id: ph.id } : null, label: ph ? `${nameOf(def, { kind: 'stage', id: ph.id })} ${when}` : 'A step', ctx: ctxFor(def, 'step') }
  }
  if (head === 'prompts' && idx >= 0) {
    const q = (def.prompts ?? [])[idx]
    return { path, kind: 'question', thing: q ? { kind: 'prompt', id: q.id } : null, label: q ? `Answer in ${q.id}` : 'A question', ctx: ctxFor(def, 'question') }
  }
  if (head === 'procedures' && idx >= 0) {
    const q = (def.procedures ?? [])[idx]
    return { path, kind: 'routine', thing: q ? { kind: 'routine', id: q.id } : null, label: q ? `Routine ${q.id}` : 'A routine', ctx: ctxFor(def, 'routine', { chosen: q?.params ?? [] }) }
  }
  if (head === 'components' && idx >= 0) {
    const c = def.components[idx]
    return { path, kind: 'piece', thing: c ? { kind: 'piece', id: c.id } : null, label: c ? `${c.id} ability` : 'A piece', ctx: ctxFor(def, 'piece') }
  }
  if (head === 'setup') return { path, kind: 'setup', thing: GAME, label: 'Setting up', ctx: ctxFor(def, 'setup') }
  return { path, kind: 'other', thing: null, label: 'Somewhere else', ctx: ctxFor(def, 'other') }
}

export const slotsAsking = (def: GameDefinition, promptId: string): SlotInfo[] =>
  collectScripts(def).filter(s => mentionsPrompt(s.value, promptId)).map(s => describeSlot(def, s.path))

// The player a question is put to ----------------------------------------------

export type WhoId = 'actor' | 'next' | 'others' | 'everyone' | 'chosen' | 'current' | 'seat' | 'team' | 'custom'
export interface Who { id: WhoId; /** The name of a chosen player, or the seat number. */ arg?: string | number }

const actorName = (ctx: WhoCtx): string => (ctx.me ? 'me' : 'current')
const refNode = (name: string): Expr => ({ op: 'ref', name })
const callNode = (fn: string, ...args: Expr[]): Expr => ({ op: 'call', fn, args })

/** What goes in the asking call for each choice: the format's own words. */
export function whoExpr(who: Who, ctx: WhoCtx): Expr {
  const me = refNode(actorName(ctx))
  switch (who.id) {
    case 'next': return callNode('next', me)
    case 'others': return callNode('opponents', me)
    case 'everyone': return refNode('players')
    case 'chosen': return refNode(String(who.arg ?? ctx.chosen[0] ?? actorName(ctx)))
    case 'current': return refNode('current')
    case 'seat': return callNode('at', refNode('players'), Math.max(0, Number(who.arg ?? 1) - 1))
    case 'team': return callNode('teammates', me)
    default: return me
  }
}

/** The same, as text for a script written as text. */
export function whoText(who: Who, ctx: WhoCtx): string {
  const me = actorName(ctx)
  switch (who.id) {
    case 'next': return `next(${me})`
    case 'others': return `opponents(${me})`
    case 'everyone': return 'players'
    case 'chosen': return String(who.arg ?? ctx.chosen[0] ?? me)
    case 'current': return 'current'
    case 'seat': return `at(players, ${Math.max(0, Number(who.arg ?? 1) - 1)})`
    case 'team': return `teammates(${me})`
    default: return me
  }
}

/** Which choice a written target is. Anything else is "custom": shown in words and left alone. */
export function whoOf(target: Expr | undefined, ctx: WhoCtx): Who {
  const me = actorName(ctx)
  const t = typeof target === 'string' ? target.trim() : target
  if (t === 'me' || (isRef(t) && t.name === 'me')) return { id: 'actor' }
  if (t === 'current' || (isRef(t, 'current'))) return { id: ctx.me ? 'current' : 'actor' }
  if (t === 'players' || isRef(t, 'players')) return { id: 'everyone' }
  const asCall = (fn: string): Expr[] | null => {
    if (isCall(t, fn)) return t.args as Expr[]
    const m = typeof t === 'string' ? new RegExp(`^${fn}\\((.*)\\)$`).exec(t) : null
    return m ? m[1].split(',').map(x => x.trim()) : null
  }
  const isMe = (e: Expr | undefined): boolean => e === me || isRef(e, me)
  const nx = asCall('next'); if (nx && nx.length === 1 && isMe(nx[0])) return { id: 'next' }
  const op = asCall('opponents'); if (op && op.length === 1 && isMe(op[0])) return { id: 'others' }
  const tm = asCall('teammates'); if (tm && tm.length === 1 && isMe(tm[0])) return { id: 'team' }
  const at = asCall('at')
  if (at && at.length === 2 && (at[0] === 'players' || isRef(at[0], 'players'))) {
    const n = typeof at[1] === 'number' ? at[1] : typeof at[1] === 'string' && /^\d+$/.test(at[1]) ? Number(at[1]) : null
    if (n !== null) return { id: 'seat', arg: n + 1 }
  }
  const name = isRef(t) ? t.name : typeof t === 'string' && /^[A-Za-z_]\w*$/.test(t) ? t : null
  if (name !== null && ctx.chosen.includes(name)) return { id: 'chosen', arg: name }
  return { id: 'custom' }
}

export function whoOptions(ctx: WhoCtx): { id: WhoId; label: string }[] {
  const out: { id: WhoId; label: string }[] = [
    { id: 'actor', label: ctx.actorLabel },
    { id: 'next', label: 'The next player' },
  ]
  if (ctx.chosen.length > 0) out.push({ id: 'chosen', label: 'A chosen player' })
  out.push({ id: 'others', label: 'Every other player' }, { id: 'everyone', label: 'Everyone' })
  return out
}

/** The less common choices, for a list: the current player, one seat, the teammates. */
export function moreWhoOptions(ctx: WhoCtx): { id: WhoId; label: string; arg?: number }[] {
  const out: { id: WhoId; label: string; arg?: number }[] = []
  if (ctx.me) out.push({ id: 'current', label: 'The current player' })
  for (let n = 1; n <= Math.min(ctx.seats, 8); n++) out.push({ id: 'seat', label: `Seat ${n}`, arg: n })
  if (ctx.teams) out.push({ id: 'team', label: 'Their teammates' })
  return out
}

// Reading the asking calls -----------------------------------------------------

export interface Ask { at: Path; held: boolean; target?: Expr }

const litIs = (e: unknown, id: string): boolean => isLit(e) && e.value === id

/** Every place in a step list that asks (or holds behind) the question. `at` is the way to the step: an index, then `then` / `else` / `do` and an index. */
export function findAsks(steps: Stmt[], promptId: string, prefix: Path = []): Ask[] {
  const out: Ask[] = []
  steps.forEach((s, i) => {
    if (s.op === 'do' && s.fn === 'prompt' && s.args.length >= 2 && litIs(s.args[1], promptId)) out.push({ at: [...prefix, i], held: false, target: s.args[0] })
    else if (s.op === 'do' && s.fn === 'hold' && s.args.length >= 1 && litIs(s.args[0], promptId)) out.push({ at: [...prefix, i], held: true })
    else if (s.op === 'if') { out.push(...findAsks(s.then, promptId, [...prefix, i, 'then'])); if (s.else) out.push(...findAsks(s.else, promptId, [...prefix, i, 'else'])) }
    else if (s.op === 'foreach') out.push(...findAsks(s.do, promptId, [...prefix, i, 'do']))
  })
  return out
}

function editAt(steps: Stmt[], at: Path, f: (s: Stmt) => Stmt | null): Stmt[] {
  const [i, key, ...rest] = at
  return steps.flatMap((s, j) => {
    if (j !== i) return [s]
    if (key === undefined) { const r = f(s); return r ? [r] : [] }
    if (s.op === 'if' && key === 'then') return [{ ...s, then: editAt(s.then, rest, f) }]
    if (s.op === 'if' && key === 'else') return [{ ...s, else: editAt(s.else ?? [], rest, f) }]
    if (s.op === 'foreach' && key === 'do') return [{ ...s, do: editAt(s.do, rest, f) }]
    return [s]
  })
}

/** The asking call at `at` with another target; every other step stays as it was. */
export const setAskTarget = (steps: Stmt[], at: Path, target: Expr): Stmt[] =>
  editAt(steps, at, s => (s.op === 'do' && s.fn === 'prompt' ? { ...s, args: [target, ...s.args.slice(1)] } : s))

export const removeAsk = (steps: Stmt[], at: Path): Stmt[] => editAt(steps, at, () => null)

/** A site: one script that asks the question, read. `steps` is null when the script cannot be read as steps. */
export interface Site extends SlotInfo { text: Script; steps: Stmt[] | null; asks: Ask[] }

export type Parser = (text: string) => Promise<Stmt[] | null>
export type Printer = (steps: Stmt[]) => Promise<string>

export const serverParser: Parser = async text => {
  if (hasComment(text)) return parseScriptKeepingComments(text)
  const r = await parseText(text, 'script')
  return Array.isArray(r.node) ? r.node : null
}
export const serverPrinter: Printer = steps => (hasNotes(steps) ? formatKeepingNotes(steps) : formatNode(steps, 'script'))

export async function readSites(def: GameDefinition, promptId: string, parse: Parser = serverParser): Promise<Site[]> {
  const out: Site[] = []
  for (const slot of slotsAsking(def, promptId)) {
    const text = getAt(def, slot.path) as Script
    const steps = typeof text === 'string' ? await parse(text) : text
    out.push({ ...slot, text, steps, asks: steps ? findAsks(steps, promptId) : [] })
  }
  return out
}

/** A change to one script as a function of the game: it applies only when the script is still what was read, and is null when it is not. */
export async function editSite(site: Site, change: (steps: Stmt[]) => Stmt[], print: Printer = serverPrinter): Promise<(d: GameDefinition) => GameDefinition | null> {
  if (!site.steps) return () => null
  const next = change(site.steps)
  const wasText = typeof site.text === 'string'
  const value: Script = wasText ? await print(next) : next
  if (wasText && !hasNotes(next)) primeParse(value as string, 'script', next)
  const before = JSON.stringify(site.text)
  // A time-out or empty-question script that is left with nothing goes away, as it was before anything was asked there.
  const blank = typeof value === 'string' ? value.trim() === '' : value.length === 0
  const gone = blank && /^on[A-Z]\w*$/.test(String(site.path[site.path.length - 1]))
  return d => {
    if (JSON.stringify(getAt(d, site.path)) !== before) return null
    if (gone) return unsetAt(d, site.path)
    return blank && isBareStageRule(d, site.path) ? withoutStageRule(d, Number(site.path[1]), Number(site.path[3])) : setAt(d, site.path, value)
  }
}

/** Is this the `do` of a rule written on a stage that says nothing but its event? */
const isBareStageRule = (d: GameDefinition, path: Path): boolean =>
  path.length === 5 && path[0] === 'phases' && path[2] === 'rules' && path[4] === 'do' && Object.keys(getAt(d, path.slice(0, 4)) as object).every(k => k === 'on' || k === 'do')

/** The definition with that stage rule taken out, and the stage's `rules` with it when it was the last. */
function withoutStageRule(d: GameDefinition, stage: number, rule: number): GameDefinition {
  return { ...d, phases: d.phases.map((ph, i) => (i === stage ? (({ rules: _all, ...rest }) => ({ ...rest, ...((ph.rules ?? []).length > 1 ? { rules: (ph.rules ?? []).filter((_, j) => j !== rule) } : {}) }))(ph) : ph)) }
}

// Asking from somewhere ---------------------------------------------------------

export interface AskPlace { kind: 'move' | 'rule' | 'step'; id: string; label: string; path: Path; ctx: WhoCtx }

/** Every move, rule and step start the question can be asked from. */
export function askPlaces(def: GameDefinition): AskPlace[] {
  const out: AskPlace[] = []
  def.actions.forEach((a, i) => out.push({ kind: 'move', id: a.id, label: a.label || a.id, path: ['actions', i, 'effect'], ctx: describeSlot(def, ['actions', i, 'effect']).ctx }))
  ;(def.rules ?? []).forEach((r, i) => { if (r.on !== 'check') out.push({ kind: 'rule', id: r.id, label: nameOf(def, { kind: 'rule', id: r.id }), path: ['rules', i, 'do'], ctx: describeSlot(def, ['rules', i, 'do']).ctx }) })
  def.phases.forEach((ph, i) => {
    const path: Path = ['phases', i, 'rules', Math.max(0, (ph.rules ?? []).findIndex(r => r.on === 'entered')), 'do']
    out.push({ kind: 'step', id: ph.id, label: nameOf(def, { kind: 'stage', id: ph.id }), path, ctx: describeSlot(def, path).ctx })
  })
  return out
}

/** Put the asking call at the end of a move, a rule or a step start, in one go. The player it asks is a choice from the list above. */
export function askFrom(def: GameDefinition, place: AskPlace, promptId: string, who: Who): CmdResult | null {
  const q = (def.prompts ?? []).find(p => p.id === promptId)
  if (!q) return null
  const ctx = place.ctx
  const w = who.id === 'chosen' && ctx.chosen.length === 0 ? { id: 'actor' as WhoId } : who
  const vals = (q.params ?? []).map(() => 0 as Expr)
  const line = `prompt(${whoText(w, ctx)}, "${promptId}"${argsFor(q) ? `, ${argsFor(q)}` : ''});`
  const stmt: Stmt = { op: 'do', fn: 'prompt', args: [whoExpr(w, ctx), { op: 'lit', value: promptId }, ...vals] }
  const cur = getAt(def, place.path) as Script | undefined
  const asked = appendStep(cur, line, stmt, false)
  // A stage with no start rule yet gets one.
  if (place.kind === 'step') return { def: { ...def, phases: def.phases.map(ph => (ph.id === place.id ? withPhaseScript(ph, 'entered', asked) : ph)) }, message: `${place.label} now asks the question.` }
  return { def: setAt(def, place.path, asked), message: `${place.label} now asks the question.` }
}
