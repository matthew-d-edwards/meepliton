// Which moves (actions) touch a piece type or a place, whether a verb tile made them or somebody wrote them by hand.
// Read-only: it never changes the definition. Rules in the example games are stored as source text and rules from the editor as trees,
// so both forms are read. A move touches a thing when its picks, its "allowed if" tests, its effect or its drag mapping name the thing,
// directly or through a calculation or routine it calls.
import type { ActionDef, GameDefinition, RuleDef } from '../../../../engine/types'
import { validBlocks } from './blockRead'
import { blocksOf } from './blockModel'
import { readPlace } from './mech/place'
import type { Thing } from '../model'
import { EventRead, readEvent, spaceProps } from '../rules/events'

const NOISE = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g
const WORD = /[A-Za-z_][A-Za-z0-9_]*/g
/** Words of the rule language itself, never the name of a thing. */
const KEYWORDS = new Set(['not', 'and', 'or', 'if', 'else', 'var', 'true', 'false', 'null', 'foreach', 'in', 'for', 'while', 'return'])

/** Every name used in a piece of rule text or rule tree. Quoted text and comments never count. */
export function namesIn(v: unknown, out: Set<string> = new Set()): Set<string> {
  if (typeof v === 'string') { for (const m of v.replace(NOISE, ' ').matchAll(WORD)) if (!KEYWORDS.has(m[0])) out.add(m[0]) }
  else if (Array.isArray(v)) for (const x of v) namesIn(x, out)
  else if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    if (o.op === 'lit') return out
    // `op` and `operator` name the kind of node, not a thing.
    for (const [k, x] of Object.entries(o)) if (k !== 'note' && k !== 'op' && k !== 'operator') namesIn(x, out)
  }
  return out
}

/** The parts of a move that say what it works on (its button text and messages are words, not names). */
function partsOf(a: ActionDef): unknown[] {
  return [a.params?.map(p => p.from), a.require?.map(r => r.when), a.effect, a.input?.drag, a.when]
}

/** Names reachable from some parts of a move or rule: its own, and those of every calculation, routine and calculated value it uses. */
function reachableFrom(def: GameDefinition, parts: unknown): Set<string> {
  const fns = new Map<string, unknown>()
  for (const f of def.functions ?? []) fns.set(f.id, [f.body, f.when])
  for (const p of def.procedures ?? []) fns.set(p.id, [p.body, p.when])
  for (const v of def.vars ?? []) if (v.compute !== undefined) fns.set(v.id, v.compute)
  const seen = new Set<string>()
  const todo = [...namesIn(parts)]
  while (todo.length > 0) {
    const n = todo.pop() as string
    if (seen.has(n)) continue
    seen.add(n)
    const body = fns.get(n)
    if (body !== undefined) for (const x of namesIn(body)) if (!seen.has(x)) todo.push(x)
  }
  return seen
}

const reachable = (def: GameDefinition, a: ActionDef): Set<string> => reachableFrom(def, partsOf(a))

/** The values a piece type declares itself (a yes/no, a column, a fixed value), as names. */
function ownNames(c: { vars?: { id: string }[]; props?: object; product?: object; items?: { props?: object }[] }): Set<string> {
  const out = new Set<string>([...(c.vars ?? []).map(v => v.id), ...Object.keys(c.props ?? {}), ...Object.keys(c.product ?? {})])
  for (const it of c.items ?? []) for (const k of Object.keys(it.props ?? {})) out.add(k)
  return out
}

/**
 * The names that mean "this thing" in rule text: a piece type is its own name, the place it starts in, a value of it that no other
 * type has (a rule that says `piece.king` is about the pieces that can be a king), and, when it is the only kind of its sort, the
 * places no piece starts in (a hand, a discard pile).
 */
function aliasesOf(def: GameDefinition, who: Thing): string[] {
  if (who.kind !== 'piece') return [who.id]
  const comps = def.components ?? []
  const comp = comps.find(c => c.id === who.id)
  const out = [who.id]
  if (!comp) return out
  if (comp.zone && comp.zone !== 'table') out.push(comp.zone)
  const others = comps.filter(o => o !== comp)
  const taken = new Set<string>()
  for (const o of others) for (const k of ownNames(o)) taken.add(k)
  for (const k of ownNames(comp)) if (!taken.has(k)) out.push(k)
  for (const v of def.vars ?? []) if (v.type === 'piece' && v.kind === who.id) out.push(v.id)
  // The boards it is set up on: a move along one is a move of the piece.
  out.push(...boardsOf(def, who.id))
  if (!others.some(o => (o.scope === 'player') === (comp.scope === 'player'))) {
    for (const z of def.zones ?? []) if (z.id !== 'table' && !comps.some(c => c.zone === z.id)) out.push(z.id)
  }
  return out
}

const escaped = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Does the rule text or tree say `space(board, "name")`? That is how a move names a space of a board. */
function namesSpace(v: unknown, board: string, name: string): boolean {
  if (typeof v === 'string') return new RegExp(`\\bspace\\(\\s*${escaped(board)}\\s*,\\s*["']${escaped(name)}["']`).test(v)
  if (Array.isArray(v)) return v.some(x => namesSpace(x, board, name))
  if (!v || typeof v !== 'object') return false
  const o = v as { op?: string; fn?: string; args?: { op?: string; name?: string; value?: unknown }[] }
  if (o.op === 'call' && o.fn === 'space' && o.args?.[0]?.name === board && o.args[1]?.op === 'lit' && o.args[1].value === name) return true
  return Object.values(o).some(x => namesSpace(x, board, name))
}

/** The moves that name the thing. */
export function movesTouching(def: GameDefinition, who: Thing): ActionDef[] {
  if (who.kind === 'space') { const [b, s] = who.id.split('@'); return (def.actions ?? []).filter(a => namesSpace(partsOf(a), b, s)) }
  const names = aliasesOf(def, who)
  return (def.actions ?? []).filter(a => { const r = reachable(def, a); return names.some(n => r.has(n)) })
}

/** The boards a piece type is set up on. */
function boardsOf(def: GameDefinition, piece: string): Set<string> {
  const out = new Set<string>()
  for (const b of blocksOf(def)) if (b.kind === 'place') { const p = readPlace(b.set); if (p.piece === piece) out.add(p.board) }
  return out
}

/** Does a rule's event happen to this thing? */
function eventTouches(def: GameDefinition, ev: EventRead, t: Thing): boolean {
  const mine = (x: string | undefined): boolean => x !== undefined && x.startsWith(`${t.id}.`)
  switch (t.kind) {
    case 'place': return ev.place === t.id || ev.of === `count(${t.id})` || mine(ev.of) || (ev.id === 'always' && reachableFrom(def, ev.rest).has(t.id))
    case 'space': return ev.place === t.id
    case 'board': {
      const b = (def.boards ?? []).find(x => x.id === t.id)
      return ev.board === t.id || !!ev.place?.startsWith(`${t.id}@`) || mine(ev.of) || (ev.prop !== undefined && !!b && spaceProps({ ...def, boards: [b] }).includes(ev.prop))
    }
    // A piece is touched by what happens on a board it is placed on (reaching its last space, landing on it).
    case 'piece': { const on = boardsOf(def, t.id); return ev.piece === t.id || mine(ev.of) || (ev.board !== undefined && on.has(ev.board)) || (ev.place !== undefined && on.has(ev.place.split('@')[0])) }
    case 'value': return ev.of === t.id || ev.of === `player.${t.id}`
    default: return false
  }
}

/** The rules that react to this thing, and the moves that use it: what the thing's two lists show. Read-only. */
export function touching(def: GameDefinition, t: Thing): { moves: ActionDef[]; rules: RuleDef[] } {
  return { moves: movesTouching(def, t), rules: (def.rules ?? []).filter(r => eventTouches(def, readEvent(def, r), t) || (t.kind === 'place' && r.on === 'turn' && namesIn(r.do).has(t.id))) }
}

/** The moves a builder block wrote, by block id (any kind of block). */
export function ownerOf(def: GameDefinition, actionId: string): { blockId: string; kind: string } | null {
  const b = validBlocks(def).find(x => (x.owns.actions ?? []).includes(actionId))
  return b ? { blockId: b.id, kind: b.kind } : null
}

/** The things (places, piece kinds, boards, values) a move or rule works with: the inverse of `touching`. A rule also names the thing its event is about. */
export function thingsIn(def: GameDefinition, x: ActionDef | RuleDef): Thing[] {
  let names: Set<string>
  if ('on' in x) {
    const ev = readEvent(def, x)
    names = reachableFrom(def, [x.do, x.if, x.of])
    for (const n of [ev.place?.split('@')[0], ev.board, ev.piece, ev.of?.replace(/^player\./, '').replace(/^count\((.*)\)$/, '$1').split('.')[0]]) if (n) names.add(n)
  } else names = reachable(def, x)
  const kinds: [Thing['kind'], { id: string }[]][] = [['place', def.zones ?? []], ['piece', def.components ?? []], ['board', def.boards ?? []], ['value', (def.vars ?? []).filter(v => v.compute === undefined)]]
  return kinds.flatMap(([kind, list]) => list.filter(t => t.id && names.has(t.id)).map(t => ({ kind, id: t.id })))
}
