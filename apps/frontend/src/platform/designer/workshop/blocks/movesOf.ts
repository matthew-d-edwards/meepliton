// Which moves (actions) touch a piece type or a place, whether a verb tile made them or somebody wrote them by hand.
// Read-only: it never changes the definition. Rules in the example games are stored as source text and rules from the editor as trees,
// so both forms are read. A move touches a thing when its picks, its "allowed if" tests, its effect or its drag mapping name the thing,
// directly or through a calculation or routine it calls.
import type { ActionDef, GameDefinition } from '../../../../engine/types'
import { validBlocks } from './blockRead'
import { usesOf } from '../model'

export type Subject = { kind: 'piece' | 'place'; id: string }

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

/** Names reachable from a move: its own, and those of every calculation, routine and calculated value it uses. */
function reachable(def: GameDefinition, a: ActionDef): Set<string> {
  const fns = new Map<string, unknown>()
  for (const f of def.functions ?? []) fns.set(f.id, [f.body, f.when])
  for (const p of def.procedures ?? []) fns.set(p.id, [p.body, p.when])
  for (const v of def.vars ?? []) if (v.compute !== undefined) fns.set(v.id, v.compute)
  const seen = new Set<string>()
  const todo = [...namesIn(partsOf(a))]
  while (todo.length > 0) {
    const n = todo.pop() as string
    if (seen.has(n)) continue
    seen.add(n)
    const body = fns.get(n)
    if (body !== undefined) for (const x of namesIn(body)) if (!seen.has(x)) todo.push(x)
  }
  return seen
}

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
function aliasesOf(def: GameDefinition, who: Subject): string[] {
  if (who.kind === 'place') return [who.id]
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
  if (!others.some(o => (o.scope === 'player') === (comp.scope === 'player'))) {
    for (const z of def.zones ?? []) if (z.id !== 'table' && !comps.some(c => c.zone === z.id)) out.push(z.id)
  }
  return out
}

export function movesTouching(def: GameDefinition, who: Subject): ActionDef[] {
  const names = aliasesOf(def, who)
  return (def.actions ?? []).filter(a => { const r = reachable(def, a); return names.some(n => r.has(n)) })
}

/** The moves a builder block wrote, by block id (any kind of block). */
export function ownerOf(def: GameDefinition, actionId: string): { blockId: string; kind: string } | null {
  const b = validBlocks(def).find(x => (x.owns.actions ?? []).includes(actionId))
  return b ? { blockId: b.id, kind: b.kind } : null
}

/** Moves that touch the thing and that no verb tile of the Can do tab shows already. `hand` is true when no block wrote them. */
export function otherMoves(def: GameDefinition, who: Subject): { action: ActionDef; hand: boolean }[] {
  const out: { action: ActionDef; hand: boolean }[] = []
  for (const a of movesTouching(def, who)) {
    const o = ownerOf(def, a.id)
    if (o && o.kind.startsWith('verb.')) continue
    out.push({ action: a, hand: o === null })
  }
  return out
}

/** Which verb a hand-made move does, going by what it is called and what it does; null when it is none of them. */
export function verbOf(a: ActionDef): 'verb.move' | 'verb.play' | 'verb.draw' | null {
  const label = (a.label || a.id).toLowerCase()
  const effect = JSON.stringify(a.effect ?? '')
  if (/^(play|put|lay|discard)/.test(label)) return 'verb.play'
  if (/^(draw|take|pick up)/.test(label) || (/take\(reverse\(/.test(effect) && (a.params ?? []).length === 0)) return 'verb.draw'
  if (/^(move|jump|slide|step|go|walk|capture)/.test(label)) return 'verb.move'
  return null
}

/**
 * May a hand-made move be swapped for a block? Only when it plays no part in the flow of the game (it never changes the stage, the
 * turn or the end) and nothing else reads it: replacing it would otherwise break what the designer built around it.
 */
export function canReplace(def: GameDefinition, a: ActionDef): boolean {
  const e = typeof a.effect === 'string' ? a.effect : JSON.stringify(a.effect ?? '')
  if (/\b(goto|enter|endGame)\b|"fn":"(goto|enter|endGame)"|(^|[^\w.])current\s*=(?!=)|"target":\{"op":"ref","name":"current"\}/.test(e)) return false
  const uses = usesOf(def, { kind: 'action', id: a.id }).filter(u => !/^phases\[\d+\]\.actions\[\d+\]$/.test(u.path))
  return uses.length === 0
}
