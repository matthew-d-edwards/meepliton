// The "When" of a rule: about nine plain events, each mapped both ways to the engine trigger (format reference 13.4, 15.3, 15.5, 21.2).
// "A card is played" is written as a `moved` rule (`piece`, `from`, `to` are bound), never as an `acted` rule, so the rule can see the card.
// Nothing here rewrites a rule on its own: a rule is read into an event, and written only when the designer changes the event.
import { PHASE_EVENT_WORDS, isPhaseEvent } from '../../../../engine/phaseRules'
import type { Expr, GameDefinition, PhaseEvent, RuleDef } from '../../../../engine/types'
import { valueIds } from '../../../../engine/values'
import { andJoin, andList, bin, get, isBin, isGet, isLit, isRef, lit, ref } from '../sentence/ast'
import { FACE, dieSets } from '../sentence/dice'
import { watchChoices } from '../sentence/env'
import { generalNoun } from '../sentence/picks'
import { spaced } from '../sentence/words'
import { humanName } from '../humanName'

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1)
export type EventId = 'arrives' | 'leaves' | 'lands' | 'moves' | 'done' | 'changes' | 'turn' | 'clock' | 'always' | 'refuse' | PhaseEvent | 'other'

/** What the designer picked: an event and the thing it concerns. */
export interface EventChoice {
  id: EventId
  /** arrives / leaves: the place. */
  place?: string
  /** lands: the space property that marks the kind of space. */
  prop?: string
  /** lands: any space of this board. */
  board?: string
  /** moves: only pieces of this set. */
  piece?: string
  /** done / refuse: the move ('' means any move). */
  action?: string
  /** changes: the watched value (`of`). */
  of?: string
  /** clock: the clock's name. */
  timer?: string
  /** turn: it is when the turn passes to nobody (everyone is finished for this round), not when a player's turn starts. */
  none?: boolean
}

export interface EventRead extends EventChoice {
  /** The rest of the rule's `if`, once the part the event says is taken off. */
  rest: Expr | undefined
}

/** What the engine trigger of each event is, for the tests and for Fine-tune. */
export const TRIGGER_OF: Record<Exclude<EventId, 'other'>, string> = {
  arrives: 'moved', leaves: 'moved', lands: 'moved', moves: 'moved', done: 'acted', changes: 'changed', turn: 'turn', clock: 'timer', always: 'always', refuse: 'check',
  entered: 'entered', left: 'left', resumed: 'resumed', resolved: 'resolved', timeout: 'timeout',
}

/** The noun the game uses for its pieces: "card" for a card game, else "piece". */
export const pieceNoun = (def: GameDefinition): string => generalNoun(def)

/** The id of the last space of a track (not a ring), where a race ends. */
export function lastSpaceOf(def: GameDefinition, boardId: string): string | undefined {
  const g = (def.boards ?? []).find(b => b.id === boardId)?.generate
  return g?.kind === 'track' && !g.loop && g.count > 0 ? String(g.count - 1) : undefined
}

/** An event as a short sentence in the game's own words ("A card is played onto Pile"): the button of a rule's When row, and the rule's title. */
export function eventPhrase(def: GameDefinition, c: EventChoice): string {
  const noun = pieceNoun(def)
  const zone = (id: string | undefined): string => (id ? def.zones.find(z => z.id === id)?.label || id : 'a place')
  switch (c.id) {
    case 'arrives': {
      const [bid, sid] = (c.place ?? '').split('@')
      if (sid && lastSpaceOf(def, bid) === sid) return `A ${noun} reaches the last space of ${(def.boards ?? []).find(b => b.id === bid)?.label || bid}`
      if (sid) return `A ${noun} lands on ${(def.boards ?? []).find(b => b.id === bid)?.spaces?.find(x => x.id === sid)?.label || sid}`
      return noun === 'card' ? `A card is played onto ${zone(c.place)}` : `A ${noun} arrives at ${zone(c.place)}`
    }
    case 'leaves': return `A ${noun} leaves ${zone(c.place)}`
    case 'lands': return c.board ? `A ${noun} lands on ${(def.boards ?? []).find(b => b.id === c.board)?.label || c.board}` : `A ${noun} lands on a space with ${spaced(c.prop ?? '')}`
    case 'moves': return c.piece ? `${spaced(c.piece)} moves` : `Any ${noun} moves`
    case 'done': return c.action ? `${def.actions.find(a => a.id === c.action)?.label || spaced(c.action)} is done` : 'Any move is done'
    case 'refuse': return c.action ? `A player tries ${def.actions.find(a => a.id === c.action)?.label || spaced(c.action)}` : 'A player tries a move'
    case 'changes': return c.of === 'player.done' ? 'A player is finished for this round' : c.of === undefined ? 'A value changes' : dieSets(def).some(d => c.of === `${d.id}.${FACE}`) ? `${cap(spaced(c.of.split('.')[0]))} is rolled` : `${watchChoices(def).find(w => w.of === c.of)?.label ?? (c.of.startsWith('count(') ? `The number in ${zone(c.of.slice(6, -1))}` : spaced(c.of))} changes`
    case 'turn': return c.none ? 'Everyone is finished for this round' : 'A player\u2019s turn starts'
    case 'clock': return 'A clock runs out'
    case 'always': return 'It becomes true that'
    case 'other': return 'Another trigger'
    default: return PHASE_EVENT_WORDS[c.id]
  }
}

/** The line a watched number passes ("Total goes over 21"): the value and the number, when the rest of the rule's `if` is just that. */
function overOf(def: GameDefinition, e: EventRead): { label: string; n: number } | null {
  if (e.id !== 'changes' || !e.of?.startsWith('player.')) return null
  const v = def.vars.find(x => x.scope === 'player' && x.id === e.of?.slice(7) && x.compute !== undefined)
  if (!v) return null
  const r = e.rest
  const n = isBin(r, '>') && isRef(r.left, 'new') && typeof r.right === 'number' ? r.right : typeof r === 'string' && /^new\s*>\s*(-?\d+)$/.test(r.trim()) ? Number(r.trim().replace(/^new\s*>\s*/, '')) : null
  return n === null ? null : { label: v.label || humanName(v.id), n }
}

/**
 * An event with the part of the rule's `if` it is made of, in words: "Total goes over 21", "Everyone is finished for this round" (the turn passes to nobody).
 * `stem` is the same without its number, which is what the rule's id is made from, so a title follows the number and is never stored.
 */
export function eventWords(def: GameDefinition, e: EventRead): { phrase: string; stem: string } {
  const over = overOf(def, e)
  if (over) return { phrase: `${over.label} goes over ${over.n}`, stem: `${over.label} goes over` }
  const p = eventPhrase(def, choiceOf(e))
  return { phrase: p, stem: p }
}

/** The id (and so the title) a rule made from an event starts with: "whenACardIsPlayedOntoPile". */
export function ruleIdFor(def: GameDefinition, c: EventChoice, phrase: string = eventPhrase(def, c)): string {
  const words = `when ${phrase}`.replace(/[\u2019']/g, '').replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ')
  return words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('')
}

/** A rule made from an event is called by its sentence ("When a piece reaches the last space of Track"), with its number when it has one; null for a rule the designer named. */
export function ruleStem(def: GameDefinition, rule: RuleDef): { stem: string; n: string } | null {
  const e = readEvent(def, rule)
  if (e.id === 'other') return null
  const { phrase, stem } = eventWords(def, e)
  const base = ruleIdFor(def, choiceOf(e), stem)
  const m = rule.id.startsWith(base) ? /^(\d*)$/.exec(rule.id.slice(base.length)) : null
  return m ? { stem: `When ${phrase.charAt(0).toLowerCase()}${phrase.slice(1)}`, n: m[1] } : null
}

/** A rule's name as words: its sentence when it has one, else its id spoken ("Roll and move" stays as the designer wrote it). Never the raw id. */
export function ruleTitle(def: GameDefinition, id: string): string {
  const r = (def.rules ?? []).find(x => x.id === id)
  const s = r && ruleStem(def, r)
  return s ? (s.n ? `${s.stem} ${s.n}` : s.stem) : humanName(id)
}

/** The rule with a title that follows its new event, unless the designer gave it a name of their own. */
export function retitled(def: GameDefinition, rule: RuleDef, was: EventChoice | null, now: EventChoice): RuleDef {
  if (!was || was.id === 'other') return rule
  const old = ruleIdFor(def, was)
  if (rule.id !== old && !new RegExp(`^${old}\\d+$`).test(rule.id)) return rule
  const base = ruleIdFor(def, now)
  const taken = new Set((def.rules ?? []).filter(r => r !== rule && r.id !== rule.id).map(r => r.id))
  let id = base
  for (let n = 2; taken.has(id); n++) id = `${base}${n}`
  return id === rule.id ? rule : { ...rule, id }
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
    case 'other': return 'This rule has a trigger the menu does not list. Change it in the rule text (More menu).'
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

type Lead = { id: 'arrives' | 'leaves'; place: string } | { id: 'lands'; prop: string } | { id: 'lands'; board: string } | { id: 'moves'; piece: string }

const isShared = (def: GameDefinition, id: string): boolean => def.zones.some(z => z.id === id && z.scope === 'shared')
const QUOTED = '"([^"]+)"'

function leadOfText(def: GameDefinition, parts: Part[]): { lead: Lead; used: number } | null {
  const a = /^to\s*==\s*([A-Za-z_]\w*)$/.exec(parts[0].text)
  if (a && isShared(def, a[1])) return { lead: { id: 'arrives', place: a[1] }, used: 1 }
  const l = /^from\s*==\s*([A-Za-z_]\w*)$/.exec(parts[0].text)
  if (l && isShared(def, l[1])) return { lead: { id: 'leaves', place: l[1] }, used: 1 }
  if (parts.length >= 3 && /^to\s*!=\s*null$/.test(parts[0].text)) {
    const b = /^to\.board\s*==\s*([A-Za-z_]\w*)$/.exec(parts[1].text)
    const sp = new RegExp(`^to\\.id\\s*==\\s*${QUOTED}$`).exec(parts[2].text)
    if (b && sp) return { lead: { id: 'arrives', place: `${b[1]}@${sp[1]}` }, used: 3 }
  }
  const at = new RegExp(`^to\\.id\\s*==\\s*${QUOTED}$`).exec(parts[0].text)
  if (at) return { lead: { id: 'arrives', place: at[1] }, used: 1 }
  const from = new RegExp(`^from\\.id\\s*==\\s*${QUOTED}$`).exec(parts[0].text)
  if (from) return { lead: { id: 'leaves', place: from[1] }, used: 1 }
  const set = new RegExp(`^piece\\.kind\\s*==\\s*${QUOTED}$`).exec(parts[0].text)
  if (set) return { lead: { id: 'moves', piece: set[1] }, used: 1 }
  if (parts.length >= 3 && /^to\s*!=\s*null$/.test(parts[0].text) && /^to\.kind\s*==\s*"space"$/.test(parts[1].text)) {
    const p = /^to\.([A-Za-z_]\w*)\s*!=\s*null$/.exec(parts[2].text)
    if (p) return { lead: { id: 'lands', prop: p[1] }, used: 3 }
    const b = new RegExp(`^to\\.board\\s*==\\s*${QUOTED}$`).exec(parts[2].text)
    if (b) return { lead: { id: 'lands', board: b[1] }, used: 3 }
    const r = /^to\.board\s*==\s*([A-Za-z_]\w*)$/.exec(parts[2].text)
    if (r) return { lead: { id: 'lands', board: r[1] }, used: 3 }
  }
  return null
}

function leadOfNodes(def: GameDefinition, nodes: Expr[]): { lead: Lead; used: number } | null {
  const n0 = nodes[0]
  if (isBin(n0, '==') && isRef(n0.right) && isShared(def, n0.right.name)) {
    if (isRef(n0.left, 'to')) return { lead: { id: 'arrives', place: n0.right.name }, used: 1 }
    if (isRef(n0.left, 'from')) return { lead: { id: 'leaves', place: n0.right.name }, used: 1 }
  }
  if (isBin(n0, '==') && isGet(n0.left) && isLit(n0.right) && typeof n0.right.value === 'string') {
    if (isRef(n0.left.target, 'to') && n0.left.prop === 'id') return { lead: { id: 'arrives', place: n0.right.value }, used: 1 }
    if (isRef(n0.left.target, 'from') && n0.left.prop === 'id') return { lead: { id: 'leaves', place: n0.right.value }, used: 1 }
    if (isRef(n0.left.target, 'piece') && n0.left.prop === 'kind') return { lead: { id: 'moves', piece: n0.right.value }, used: 1 }
  }
  if (nodes.length >= 3 && isBin(n0, '!=') && isRef(n0.left, 'to') && n0.right === null) {
    const n1 = nodes[1]
    const n2 = nodes[2]
    if (isBin(n1, '==') && isGet(n1.left) && isRef(n1.left.target, 'to') && n1.left.prop === 'board' && isRef(n1.right)
      && isBin(n2, '==') && isGet(n2.left) && isRef(n2.left.target, 'to') && n2.left.prop === 'id' && isLit(n2.right) && typeof n2.right.value === 'string') return { lead: { id: 'arrives', place: `${n1.right.name}@${n2.right.value}` }, used: 3 }
    if (isBin(n1, '==') && isGet(n1.left) && isRef(n1.left.target, 'to') && n1.left.prop === 'kind' && isLit(n1.right) && n1.right.value === 'space') {
      if (isBin(n2, '!=') && isGet(n2.left) && isRef(n2.left.target, 'to') && n2.right === null) return { lead: { id: 'lands', prop: n2.left.prop }, used: 3 }
      if (isBin(n2, '==') && isGet(n2.left) && isRef(n2.left.target, 'to') && n2.left.prop === 'board' && isLit(n2.right) && typeof n2.right.value === 'string') return { lead: { id: 'lands', board: n2.right.value }, used: 3 }
      if (isBin(n2, '==') && isGet(n2.left) && isRef(n2.left.target, 'to') && n2.left.prop === 'board' && isRef(n2.right)) return { lead: { id: 'lands', board: n2.right.name }, used: 3 }
    }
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

/** `current == null` (the turn has passed to nobody), as a test or as the text of one. */
const nobodyLeft = (c: unknown): boolean => (isBin(c, '==') && isRef(c.left, 'current') && c.right === null) || (typeof c === 'string' && /^current\s*==\s*null$/.test(c.trim()))

/** A turn rule's `if` split into "everyone is finished" (the event's own words) and the rest; null when it does not start with it. */
function splitNobody(c: Expr | undefined): { rest: Expr | undefined } | null {
  if (nobodyLeft(c)) return { rest: undefined }
  if (isBin(c, '&&') && nobodyLeft(c.left)) return { rest: c.right }
  if (typeof c === 'string') { const m = /^current\s*==\s*null\s+and\s+([\s\S]+)$/.exec(c.trim()); if (m) return { rest: m[1] } }
  return null
}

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
      if (lead.id === 'lands') return 'board' in lead ? { id: 'lands', board: lead.board, rest } : { id: 'lands', prop: lead.prop, rest }
      return lead.id === 'moves' ? { id: 'moves', piece: lead.piece, rest } : { id: lead.id, place: lead.place, rest }
    }
    case 'changed':
      if (extra('action', 'timer')) return other
      return { id: 'changes', ...(r.of !== undefined ? { of: r.of } : {}), rest: r.if }
    case 'acted': return extra('of', 'timer') ? other : { id: 'done', action: r.action ?? '', rest: r.if }
    case 'turn': {
      if (extra('of', 'action', 'timer')) return other
      const n = splitNobody(r.if)
      return n ? { id: 'turn', none: true, rest: n.rest } : { id: 'turn', rest: r.if }
    }
    case 'timer': return extra('of', 'action') ? other : { id: 'clock', timer: r.timer ?? '', rest: r.if }
    case 'always': return extra('of', 'action', 'timer') ? other : { id: 'always', rest: r.if }
    case 'check': return extra('of', 'timer') ? other : { id: 'refuse', action: r.action ?? '', rest: r.if }
    default: return other
  }
}

// ── Writing an event ─────────────────────────────────────────────────────────

const needsParens = (text: string): boolean => splitAnd(text) === null

/** A shared place is named in a test as itself (`to == discard`); any other place, and a space, by its id (`to.id == "hand"`). */
const byName = (def: GameDefinition | undefined, place: string): boolean => def === undefined || isShared(def, place)

function leadText(c: EventChoice, def?: GameDefinition): string | null {
  // A space of a board ("board@9"): the engine's space id is its own ("9"), so the board is named too.
  if (c.id === 'arrives' && c.place?.includes('@')) { const [b, sp] = c.place.split('@'); return `to != null and to.board == ${b} and to.id == "${sp}"` }
  if (c.id === 'arrives' && c.place) return byName(def, c.place) ? `to == ${c.place}` : `to.id == "${c.place}"`
  if (c.id === 'leaves' && c.place) return byName(def, c.place) ? `from == ${c.place}` : `from.id == "${c.place}"`
  if (c.id === 'lands' && c.board) return `to != null and to.kind == "space" and to.board == ${c.board}`
  if (c.id === 'lands' && c.prop) return `to != null and to.kind == "space" and to.${c.prop} != null`
  if (c.id === 'moves' && c.piece) return `piece.kind == "${c.piece}"`
  if (c.id === 'turn' && c.none) return 'current == null'
  return null
}

function leadNodes(c: EventChoice, def?: GameDefinition): Expr[] {
  if (c.id === 'arrives' && c.place?.includes('@')) { const [b, sp] = c.place.split('@'); return [bin('!=', ref('to'), null), bin('==', get(ref('to'), 'board'), ref(b)), bin('==', get(ref('to'), 'id'), lit(sp))] }
  if (c.id === 'arrives' && c.place) return [byName(def, c.place) ? bin('==', ref('to'), ref(c.place)) : bin('==', get(ref('to'), 'id'), lit(c.place))]
  if (c.id === 'leaves' && c.place) return [byName(def, c.place) ? bin('==', ref('from'), ref(c.place)) : bin('==', get(ref('from'), 'id'), lit(c.place))]
  if (c.id === 'lands' && c.board) return [bin('!=', ref('to'), null), bin('==', get(ref('to'), 'kind'), lit('space')), bin('==', get(ref('to'), 'board'), ref(c.board))]
  if (c.id === 'lands' && c.prop) return [bin('!=', ref('to'), null), bin('==', get(ref('to'), 'kind'), lit('space')), bin('!=', get(ref('to'), c.prop), null)]
  if (c.id === 'moves' && c.piece) return [bin('==', get(ref('piece'), 'kind'), lit(c.piece))]
  if (c.id === 'turn' && c.none) return [bin('==', ref('current'), null)]
  return []
}

/** The `if` for an event and the rest of the condition. A text rest gives text, an AST rest gives an AST; with no rest the form of the rule's current `if` is kept. */
function composeIf(c: EventChoice, rest: Expr | undefined, wasAst: boolean, def?: GameDefinition): Expr | undefined {
  const empty = rest === undefined || rest === ''
  const text = leadText(c, def)
  if (text === null) return empty ? undefined : rest
  const ast = typeof rest === 'object' && rest !== null ? true : empty ? wasAst : false
  if (ast) return andJoin([...leadNodes(c, def), ...(empty ? [] : [rest as Expr])])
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
export function writeEvent(rule: RuleDef, c: EventChoice, rest: Expr | undefined, def?: GameDefinition): RuleDef {
  const out: RuleDef = { ...rule }
  delete out.of; delete out.action; delete out.timer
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
  const cond = composeIf(c, rest, wasAst, def)
  if (cond === undefined) { if (c.id === 'always' || c.id === 'refuse') out.if = ''; else delete out.if } else out.if = cond
  return out
}

/** The choice that reads back to this rule (what writeEvent needs to write it again). */
export const choiceOf = (e: EventRead): EventChoice => { const { rest: _rest, ...c } = e; return c }

/** Space properties that can tell kinds of space apart (a ladder has `jump`), from the board's spaces. */
export function spaceProps(def: GameDefinition): string[] {
  const out = new Set<string>()
  for (const b of def.boards ?? []) {
    for (const s of b.spaces ?? []) for (const k of Object.keys(s.props ?? {})) if (k !== 'index') out.add(k)
    for (const k of valueIds(b.vars, 'space')) out.add(k)
  }
  return [...out]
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
