// The "When" of a rule: about nine plain events, each mapped both ways to the engine trigger (format reference 13.4, 15.3, 15.5, 21.2).
// "A card is played" is written as a `moved` rule (`piece`, `from`, `to` are bound), never as an `acted` rule, so the rule can see the card.
// Nothing here rewrites a rule on its own: a rule is read into an event, and written only when the designer changes the event.
import { PHASE_EVENTS, PHASE_EVENT_WORDS, isPhaseEvent } from '../../../../engine/phaseRules'
import type { Expr, GameDefinition, PhaseEvent, RuleDef } from '../../../../engine/types'
import { valueIds } from '../../../../engine/values'
import { andJoin, andList, bin, get, isBin, isGet, isLit, isRef, lit, ref } from '../sentence/ast'
import { watchChoices } from '../sentence/env'

export type EventId = 'arrives' | 'leaves' | 'lands' | 'moves' | 'done' | 'changes' | 'turn' | 'clock' | 'always' | 'refuse' | PhaseEvent | 'other'

/** What the designer picked: an event and the thing it concerns. */
export interface EventChoice {
  id: EventId
  /** arrives / leaves: the place. */
  place?: string
  /** lands: the space property that marks the kind of space. */
  prop?: string
  /** done / refuse: the move ('' means any move). */
  action?: string
  /** changes: the watched value (`of`). */
  of?: string
  /** clock: the clock's name. */
  timer?: string
}

export interface EventRead extends EventChoice {
  /** The rest of the rule's `if`, once the part the event says is taken off. */
  rest: Expr | undefined
}

export interface EventMeta { id: EventId; group: string; needs: 'place' | 'prop' | 'action' | 'watch' | 'clock' | 'none' }

/** The menu, in order. `other` is not in it: a rule with some other trigger shows its real one. */
export const EVENT_MENU: EventMeta[] = [
  { id: 'arrives', group: 'Something moves', needs: 'place' },
  { id: 'leaves', group: 'Something moves', needs: 'place' },
  { id: 'lands', group: 'Something moves', needs: 'prop' },
  { id: 'moves', group: 'Something moves', needs: 'none' },
  { id: 'done', group: 'Something changes', needs: 'action' },
  { id: 'changes', group: 'Something changes', needs: 'watch' },
  { id: 'turn', group: 'Time', needs: 'none' },
  { id: 'clock', group: 'Time', needs: 'clock' },
  { id: 'always', group: 'Becomes true', needs: 'none' },
  { id: 'refuse', group: 'Refuse', needs: 'action' },
  ...PHASE_EVENTS.map((id): EventMeta => ({ id, group: 'A stage', needs: 'none' })),
]

/** What the engine trigger of each event is, for the tests and for Fine-tune. */
export const TRIGGER_OF: Record<Exclude<EventId, 'other'>, string> = {
  arrives: 'moved', leaves: 'moved', lands: 'moved', moves: 'moved', done: 'acted', changes: 'changed', turn: 'turn', clock: 'timer', always: 'always', refuse: 'check',
  entered: 'entered', left: 'left', resumed: 'resumed', resolved: 'resolved', timeout: 'timeout',
}

/** The noun the game uses for its pieces: "card" for a card game, else "piece". */
export function pieceNoun(def: GameDefinition): string {
  const cardy = (def.components ?? []).some(c => /card/i.test(c.id) || Object.keys(c.product ?? {}).some(k => /^(rank|suit)$/i.test(k)))
  return cardy ? 'card' : 'piece'
}

export function eventLabel(id: EventId, noun: string): string {
  switch (id) {
    case 'arrives': return noun === 'card' ? 'A card is played onto' : `A ${noun} arrives at`
    case 'leaves': return `A ${noun} leaves`
    case 'lands': return `A ${noun} lands on a space with`
    case 'moves': return `Any ${noun} moves`
    case 'done': return 'A move is done'
    case 'changes': return 'A value changes'
    case 'turn': return 'The turn passes on'
    case 'clock': return 'A clock runs out'
    case 'always': return 'It becomes true that'
    case 'refuse': return 'A player tries a move'
    case 'other': return 'Another trigger'
    default: return PHASE_EVENT_WORDS[id]
  }
}

/** Short words for what the event gives to If and Do, shown behind the help button. */
export function providesText(id: EventId, noun: string): string {
  switch (id) {
    case 'arrives': case 'leaves': case 'lands': case 'moves': return `If and Do can use the ${noun}, where it came from, and where it went.`
    case 'done': case 'refuse': return 'If and Do can use the player who did it and which move it was.'
    case 'changes': return 'If and Do can use the old value and the new value.'
    case 'turn': return 'If and Do can use the player whose turn just ended.'
    case 'clock': return 'Runs when the clock you started with a timer step runs out.'
    case 'always': return 'Checked after everything else has happened. Make it false again in Do, or it keeps firing.'
    case 'other': return 'This rule has a trigger the menu does not list. Change it in Fine-tune.'
    default: return 'Runs when it happens. Nothing is passed on to If and Do.'
  }
}

/** Plainer names for what an event gives, for the game at hand ("the card", "where it came from"). */
export function eventWordsFor(id: EventId, noun: string): Record<string, string> | undefined {
  switch (id) {
    case 'arrives': case 'leaves': case 'lands': case 'moves': return { piece: `the ${noun}`, from: 'where it came from', to: 'where it went' }
    case 'done': case 'refuse': return { me: 'the player who did it', action: 'the move that was done' }
    default: return undefined
  }
}

// ── Reading the part of `if` that the event says ─────────────────────────────

interface Part { text: string; start: number }

/** The top-level parts of `a and b and c` (brackets and quotes skipped); null when an "or" or "? :" sits at the top, so the text is not a plain list. */
function splitAnd(text: string): Part[] | null {
  const parts: Part[] = []
  let depth = 0
  let start = 0
  let i = 0
  while (i < text.length) {
    const c = text[i]
    if (c === '"') { i++; while (i < text.length && text[i] !== '"') i += text[i] === '\\' ? 2 : 1; i++; continue }
    if (c === '(' || c === '[' || c === '{') depth++
    else if (c === ')' || c === ']' || c === '}') depth--
    else if (depth === 0) {
      if (c === '?') return null
      if (text.startsWith('||', i)) return null
      const boundary = (before: number, after: number): boolean => (before < 0 || /\W/.test(text[before])) && (after >= text.length || /\W/.test(text[after]))
      if (text.startsWith('or', i) && boundary(i - 1, i + 2)) return null
      const amp = text.startsWith('&&', i)
      const word = !amp && text.startsWith('and', i) && boundary(i - 1, i + 3)
      if (amp || word) {
        parts.push({ text: text.slice(start, i).trim(), start })
        i += amp ? 2 : 3
        start = i
        continue
      }
    }
    i++
  }
  parts.push({ text: text.slice(start).trim(), start })
  return depth === 0 ? parts : null
}

type Lead = { id: 'arrives' | 'leaves'; place: string } | { id: 'lands'; prop: string }

const isShared = (def: GameDefinition, id: string): boolean => def.zones.some(z => z.id === id && z.scope === 'shared')

function leadOfText(def: GameDefinition, parts: Part[]): { lead: Lead; used: number } | null {
  const a = /^to\s*==\s*([A-Za-z_]\w*)$/.exec(parts[0].text)
  if (a && isShared(def, a[1])) return { lead: { id: 'arrives', place: a[1] }, used: 1 }
  const l = /^from\s*==\s*([A-Za-z_]\w*)$/.exec(parts[0].text)
  if (l && isShared(def, l[1])) return { lead: { id: 'leaves', place: l[1] }, used: 1 }
  if (parts.length >= 3 && /^to\s*!=\s*null$/.test(parts[0].text) && /^to\.kind\s*==\s*"space"$/.test(parts[1].text)) {
    const p = /^to\.([A-Za-z_]\w*)\s*!=\s*null$/.exec(parts[2].text)
    if (p) return { lead: { id: 'lands', prop: p[1] }, used: 3 }
  }
  return null
}

function leadOfNodes(def: GameDefinition, nodes: Expr[]): { lead: Lead; used: number } | null {
  const n0 = nodes[0]
  if (isBin(n0, '==') && isRef(n0.right) && isShared(def, n0.right.name)) {
    if (isRef(n0.left, 'to')) return { lead: { id: 'arrives', place: n0.right.name }, used: 1 }
    if (isRef(n0.left, 'from')) return { lead: { id: 'leaves', place: n0.right.name }, used: 1 }
  }
  if (nodes.length >= 3 && isBin(n0, '!=') && isRef(n0.left, 'to') && n0.right === null) {
    const n1 = nodes[1]
    const n2 = nodes[2]
    if (isBin(n1, '==') && isGet(n1.left) && isRef(n1.left.target, 'to') && n1.left.prop === 'kind' && isLit(n1.right) && n1.right.value === 'space'
      && isBin(n2, '!=') && isGet(n2.left) && isRef(n2.left.target, 'to') && n2.right === null) return { lead: { id: 'lands', prop: n2.left.prop }, used: 3 }
  }
  return null
}

/** `if` of a `moved` rule, split into the event's own part and the rest. */
function splitMoved(def: GameDefinition, cond: Expr | undefined): { lead: Lead | null; rest: Expr | undefined } {
  if (cond === undefined || cond === '') return { lead: null, rest: undefined }
  if (typeof cond === 'string') {
    const parts = splitAnd(cond)
    const found = parts ? leadOfText(def, parts) : null
    if (!parts || !found) return { lead: null, rest: cond }
    const next = parts[found.used]
    return { lead: found.lead, rest: next ? cond.slice(next.start).trim() : undefined }
  }
  if (typeof cond === 'object' && cond !== null) {
    const nodes = andList(cond)
    const found = leadOfNodes(def, nodes)
    if (!found) return { lead: null, rest: cond }
    const left = nodes.slice(found.used)
    return { lead: found.lead, rest: left.length === 0 ? undefined : andJoin(left) }
  }
  return { lead: null, rest: cond }
}

const has = (v: unknown): boolean => v !== undefined

/** The event a rule is, with the rest of its `if`. A rule whose trigger fits no event is `other`, and nothing about it is changed. */
export function readEvent(def: GameDefinition, r: RuleDef): EventRead {
  const other: EventRead = { id: 'other', rest: r.if }
  const extra = (...keys: (keyof RuleDef)[]): boolean => keys.some(k => has(r[k]))
  if (isPhaseEvent(r.on)) return extra('of', 'action', 'timer') ? other : { id: r.on, rest: r.if }
  switch (r.on) {
    case 'moved': {
      if (extra('of', 'action', 'timer')) return other
      const { lead, rest } = splitMoved(def, r.if)
      if (!lead) return { id: 'moves', rest }
      return lead.id === 'lands' ? { id: 'lands', prop: lead.prop, rest } : { id: lead.id, place: lead.place, rest }
    }
    case 'changed':
      if (extra('action', 'timer')) return other
      return { id: 'changes', ...(r.of !== undefined ? { of: r.of } : {}), rest: r.if }
    case 'acted': return extra('of', 'timer') ? other : { id: 'done', action: r.action ?? '', rest: r.if }
    case 'turn': return extra('of', 'action', 'timer') ? other : { id: 'turn', rest: r.if }
    case 'timer': return extra('of', 'action') ? other : { id: 'clock', timer: r.timer ?? '', rest: r.if }
    case 'always': return extra('of', 'action', 'timer') ? other : { id: 'always', rest: r.if }
    case 'check': return extra('of', 'timer') ? other : { id: 'refuse', action: r.action ?? '', rest: r.if }
    default: return other
  }
}

// ── Writing an event ─────────────────────────────────────────────────────────

const needsParens = (text: string): boolean => splitAnd(text) === null

function leadText(c: EventChoice): string | null {
  if (c.id === 'arrives' && c.place) return `to == ${c.place}`
  if (c.id === 'leaves' && c.place) return `from == ${c.place}`
  if (c.id === 'lands' && c.prop) return `to != null and to.kind == "space" and to.${c.prop} != null`
  return null
}

function leadNodes(c: EventChoice): Expr[] {
  if (c.id === 'arrives' && c.place) return [bin('==', ref('to'), ref(c.place))]
  if (c.id === 'leaves' && c.place) return [bin('==', ref('from'), ref(c.place))]
  if (c.id === 'lands' && c.prop) return [bin('!=', ref('to'), null), bin('==', get(ref('to'), 'kind'), lit('space')), bin('!=', get(ref('to'), c.prop), null)]
  return []
}

/** The `if` for an event and the rest of the condition. A text rest gives text, an AST rest gives an AST; with no rest the form of the rule's current `if` is kept. */
function composeIf(c: EventChoice, rest: Expr | undefined, wasAst: boolean): Expr | undefined {
  const empty = rest === undefined || rest === ''
  const text = leadText(c)
  if (text === null) return empty ? undefined : rest
  const ast = typeof rest === 'object' && rest !== null ? true : empty ? wasAst : false
  if (ast) return andJoin([...leadNodes(c), ...(empty ? [] : [rest as Expr])])
  if (empty) return text
  const r = String(rest)
  return `${text} and ${needsParens(r) ? `(${r})` : r}`
}

/** Moving between events of one family keeps the condition; moving to another family drops it (its words would not mean the same). */
export function sameFamily(a: EventId, b: EventId): boolean {
  const moved: EventId[] = ['arrives', 'leaves', 'lands', 'moves']
  return a === b || (isPhaseEvent(a) && isPhaseEvent(b)) || (moved.includes(a) && moved.includes(b)) || ((a === 'done' || a === 'refuse') && (b === 'done' || b === 'refuse'))
}

/** The rule with this event written into it. `rest` is the rest of the condition (the If row). Everything else on the rule is kept. */
export function writeEvent(rule: RuleDef, c: EventChoice, rest: Expr | undefined): RuleDef {
  const out: RuleDef = { ...rule }
  delete out.of; delete out.action; delete out.timer
  // `thing: false` belongs to a `changed` rule; it survives re-picking what it watches, and goes with any other event.
  if (!(rule.on === 'changed' && c.id === 'changes')) delete out.thing
  if (c.id !== 'refuse') delete out.deny
  const wasAst = typeof rule.if === 'object' && rule.if !== null
  switch (c.id) {
    case 'arrives': case 'leaves': case 'lands': case 'moves': out.on = 'moved'; break
    case 'done': out.on = 'acted'; if (c.action) out.action = c.action; break
    case 'changes': out.on = 'changed'; if (c.of !== undefined) out.of = c.of; break
    case 'turn': out.on = 'turn'; break
    case 'clock': out.on = 'timer'; if (c.timer) out.timer = c.timer; break
    case 'always': out.on = 'always'; break
    case 'refuse': out.on = 'check'; if (c.action) out.action = c.action; if (out.deny === undefined) out.deny = 'That is not allowed right now.'; break
    case 'other': return rule
    default: out.on = c.id
  }
  const cond = composeIf(c, rest, wasAst)
  if (cond === undefined) { if (c.id === 'always' || c.id === 'refuse') out.if = ''; else delete out.if } else out.if = cond
  return out
}

/** The choice that reads back to this rule (what writeEvent needs to write it again). */
export const choiceOf = (e: EventRead): EventChoice => { const { rest: _rest, ...c } = e; return c }

// ── What a new choice starts as ──────────────────────────────────────────────

const sharedZones = (def: GameDefinition): string[] => def.zones.filter(z => z.scope === 'shared' && z.id).map(z => z.id)

/** The place a card is played onto: the shared place named like a discard or a table, else the second shared place, else the first. */
export function defaultPlace(def: GameDefinition, leaving = false): string {
  const ids = sharedZones(def)
  const played = ids.find(id => /discard|played|play|table|centre|center|trick|pile/i.test(id))
  if (!leaving && played) return played
  const stock = def.components.find(c => c.scope !== 'player' && ids.includes(c.zone))?.zone
  return (leaving ? stock : ids.find(id => id !== stock)) ?? ids[0] ?? ''
}

/** Space properties that can tell kinds of space apart (a ladder has `jump`), from the board's spaces. */
export function spaceProps(def: GameDefinition): string[] {
  const out = new Set<string>()
  for (const b of def.boards ?? []) {
    for (const s of b.spaces ?? []) for (const k of Object.keys(s.props ?? {})) if (k !== 'index') out.add(k)
    for (const k of valueIds(b.vars, 'space')) out.add(k)
  }
  return [...out]
}

/** What picking this event starts as. */
export function startChoice(def: GameDefinition, id: EventId, timers: string[], prev?: EventChoice): EventChoice {
  switch (id) {
    case 'arrives': return { id, place: defaultPlace(def) }
    case 'leaves': return { id, place: defaultPlace(def, true) }
    case 'lands': return { id, prop: prev?.prop ?? spaceProps(def)[0] ?? '' }
    case 'done': case 'refuse': return { id, action: prev?.action ?? '' }
    case 'changes': { const w = watchChoices(def)[0]; return w ? { id, of: w.of } : { id } }
    case 'clock': return { id, timer: timers[0] ?? '' }
    default: return { id }
  }
}

// ── The real trigger of a rule that fits no event ────────────────────────────

const ON_WORDS: Record<string, string> = {
  moved: 'a piece moves', changed: 'a value changes', acted: 'a move is done', turn: 'the turn passes on', timer: 'a clock runs out', always: 'it becomes true', check: 'a player tries a move',
}

/** The trigger in plain words, for a rule the menu cannot show. */
export function otherWords(r: RuleDef): string {
  const base = ON_WORDS[String(r.on)] ?? `\u201C${String(r.on)}\u201D`
  const extras = ([['of', 'something watched'], ['action', 'one move'], ['timer', 'a named clock']] as const).filter(([k]) => has(r[k])).map(([, w]) => w)
  return extras.length > 0 ? `${base}, with ${extras.join(' and ')} that this menu does not use` : base
}
