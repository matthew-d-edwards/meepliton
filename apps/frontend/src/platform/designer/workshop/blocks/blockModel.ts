// Block model: generate, regenerate, detach and "edited by hand". Pure functions, definition in and definition out.
//
// A block owns whole things only: whole rules, functions, values, actions, and tagged setup statements. It never edits
// inside something the designer wrote. Regenerating replaces exactly what the block owns, in place, in one definition
// (so one undo step). Setup statements are tagged with an `id` of `bld:{block}:{n}` in the JSON form; those ids do not
// survive rule text, so a tagged statement is never taken through text here.
import type { ActionDef, BuilderBlock, BuilderMeta, GameDefinition, Json, Stmt } from '../../../../engine/types'
import { uniqueId } from '../../fields'
import { relabelTotals } from '../total'
import { scopeLimits, tableAfterWho } from '../drawer/placeModel'
import { deleteWidget } from '../grid/gridModel'
import { validBlocks } from './blockRead'
import { MOVE } from './mech/move'
import { ensureDone } from './turn'
import { kindOf } from './registry'
import type { BlockKind, BlockStatus, GenCtx, Output, Settings } from './types'

export type Owns = BuilderBlock['owns']
/** What `addBlock` says when the start steps are text: they have to be read into steps first (see `commitBlock`). */
export const SETUP_TEXT = 'The start steps are written as text, so a block cannot add to them.'
export const isSetupTextError = (r: ModelResult): boolean => 'error' in r && r.error === SETUP_TEXT
export type ModelResult = { def: GameDefinition; message: string; blockId?: string } | { error: string }
type ListKey = 'rules' | 'functions' | 'vars' | 'actions'
const LISTS: ListKey[] = ['rules', 'functions', 'vars', 'actions']

export const blocksOf = (def: GameDefinition): BuilderBlock[] => validBlocks(def)
export const blockById = (def: GameDefinition, id: string): BuilderBlock | undefined => blocksOf(def).find(b => b.id === id)
/** The block that made a rule, function, value or action, so the Rules page shows the block\u2019s card for it. */
export const ownerOf = (def: GameDefinition, list: ListKey, id: string): BuilderBlock | undefined => blocksOf(def).find(b => ((b.owns ?? {})[list] ?? []).includes(id))
/** A block's main move is the first one a player does something with: a "Roll" that comes before it is not. */
export const mainAction = <T extends { input?: unknown }>(list: T[]): T | undefined => list.find(a => a.input !== undefined) ?? list[0]
export const moveOfBlock = (def: GameDefinition, b: BuilderBlock): ActionDef | undefined => mainAction(def.actions.filter(a => b.owns.actions?.includes(a.id)))
const tag = (blockId: string): string => `bld:${blockId}:`

// ── Hash ──────────────────────────────────────────────────────────────────────

function stable(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null'
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  const o = v as Record<string, unknown>
  return `{${Object.keys(o).filter(k => o[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${stable(o[k])}`).join(',')}}`
}

/** A short hash (FNV-1a, 32 bit) of any JSON, independent of key order. */
export function hashOf(v: unknown): string {
  const s = stable(v)
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return (h >>> 0).toString(16).padStart(8, '0')
}

// ── What a block owns, as it stands in the definition ────────────────────────

const tagged = (def: GameDefinition, blockId: string): Stmt[] =>
  (Array.isArray(def.setup) ? def.setup : []).filter(s => typeof s.id === 'string' && s.id.startsWith(tag(blockId)))

/** The owned things as they are now, plus how many were not found. */
function snapshot(def: GameDefinition, block: BuilderBlock): { snap: Json; missing: number; stmtsMissing: boolean } {
  let missing = 0
  const out: Record<string, Json> = {}
  for (const k of LISTS) {
    const ids = block.owns[k] ?? []
    const list = (def[k] ?? []) as { id: string }[]
    out[k] = ids.map(id => { const f = list.find(x => x.id === id); if (!f) missing++; return (f ?? null) as Json })
  }
  const stmts = tagged(def, block.id)
  out.stmts = stmts as unknown as Json
  if (block.owns.result) out.score = (def.result?.score ?? null) as Json
  return { snap: out, missing, stmtsMissing: stmts.length !== (block.owns.stmts?.length ?? 0) }
}

export function statusOf(def: GameDefinition, block: BuilderBlock): BlockStatus {
  if (!kindOf(block.kind)) return 'unknown'
  const { snap, missing, stmtsMissing } = snapshot(def, block)
  if (missing > 0) return 'broken'
  if (stmtsMissing || hashOf(snap) !== block.sig) return 'edited'
  return 'ok'
}

// ── Taking output out and putting it in, in place ────────────────────────────

/** Where an action stood before its block took it out: the stage and its place in that stage's list. */
type WasIn = { stage: string; index: number }

/** Removes the owned things and says where the first of each list was, so the new output can go back there. */
function removeOwned(def: GameDefinition, owns: Owns, blockId: string): { def: GameDefinition; at: Partial<Record<ListKey | 'setup', number>>; stages: Record<string, WasIn> } {
  const at: Partial<Record<ListKey | 'setup', number>> = {}
  const stages: Record<string, WasIn> = {}
  const next: GameDefinition = { ...def }
  // An action the block made is taken out of the stages that allow it; it goes back to the same stage when made again.
  if ((owns.actions ?? []).length > 0) {
    next.phases = (def.phases ?? []).map(p => {
      if (!Array.isArray(p.actions) || !p.actions.some(a => (owns.actions ?? []).includes(a))) return p
      p.actions.forEach((a, i) => { if ((owns.actions ?? []).includes(a)) stages[a] = { stage: p.id, index: i } })
      return { ...p, actions: p.actions.filter(a => !(owns.actions ?? []).includes(a)) }
    })
  }
  for (const k of LISTS) {
    const ids = owns[k] ?? []
    const list = (def[k] ?? []) as { id: string }[]
    if (list.length === 0) continue
    const first = list.findIndex(x => ids.includes(x.id))
    if (first >= 0) at[k] = first
    const kept = list.filter(x => !ids.includes(x.id))
    if (kept.length !== list.length) (next as unknown as Record<string, unknown>)[k] = kept
  }
  if (Array.isArray(def.setup)) {
    const first = def.setup.findIndex(s => typeof s.id === 'string' && s.id.startsWith(tag(blockId)))
    if (first >= 0) at.setup = first
    const kept = def.setup.filter(s => !(typeof s.id === 'string' && s.id.startsWith(tag(blockId))))
    // With nothing left the start steps are empty text again, as a new game has them.
    next.setup = kept.length === 0 && kept.length !== def.setup.length ? '' : kept
  }
  if (owns.result && def.result) {
    const { score: _score, ...rest } = def.result
    void _score
    if (Object.keys(rest).length > 0) next.result = rest
    else delete next.result
  }
  return { def: next, at, stages }
}

function insertAt<T>(list: T[], items: T[], at: number | undefined): T[] {
  const i = at === undefined ? list.length : Math.min(at, list.length)
  return [...list.slice(0, i), ...items, ...list.slice(i)]
}

function writeOutput(base: GameDefinition, out: Output, blockId: string, at: Partial<Record<ListKey | 'setup', number>>, hadResult: boolean, stage: string | undefined, stages: Record<string, WasIn>): { def: GameDefinition; owns: Owns } | { error: string } {
  const def: GameDefinition = { ...base }
  const owns: Owns = {}
  for (const k of LISTS) {
    const items = (out[k] ?? []) as { id: string }[]
    if (items.length === 0) continue
    ;(def as unknown as Record<string, unknown>)[k] = insertAt((def[k] ?? []) as { id: string }[], items, at[k])
    owns[k] = items.map(x => x.id)
  }
  // Actions the block made are allowed in a stage: the one they were in, else the one asked for, else the first (made if there is none).
  if (owns.actions && owns.actions.length > 0) {
    let phases = (def.phases ?? []).map(p => ({ ...p }))
    if (phases.length === 0) phases = [{ id: 'play', label: 'Play', active: 'current', actions: [] }]
    for (const a of owns.actions) {
      const target = phases.find(p => p.id === stages[a]?.stage) ?? phases.find(p => p.id === stage) ?? phases[0]
      if (Array.isArray(target.actions) || target.actions === undefined) target.actions = insertAt(target.actions ?? [], [a], target.id === stages[a]?.stage ? stages[a].index : undefined)
    }
    def.phases = phases
  }
  if (out.setup && out.setup.length > 0) {
    if (typeof def.setup === 'string' && def.setup.trim() !== '') return { error: SETUP_TEXT }
    const stmts = out.setup.map((s, i) => ({ ...s, id: `${tag(blockId)}${i}` }))
    const cur = Array.isArray(def.setup) ? def.setup : []
    def.setup = insertAt(cur, stmts, at.setup)
    owns.stmts = stmts.map(s => s.id as string)
  }
  // The score is only written when the game has none of its own (or the block wrote the one it has).
  if (out.score !== undefined && (def.result?.score === undefined || hadResult)) {
    def.result = { ...(def.result ?? {}), score: out.score }
    owns.result = true
  }
  return { def, owns }
}

function allocator(def: GameDefinition): GenCtx['id'] {
  const taken: Record<ListKey, string[]> = {
    rules: (def.rules ?? []).map(x => x.id), functions: (def.functions ?? []).map(x => x.id),
    vars: (def.vars ?? []).map(x => x.id), actions: (def.actions ?? []).map(x => x.id),
  }
  // A function, value or zone may not share a name with another of them (format 2).
  const shared = (): string[] => [...taken.functions, ...taken.vars, ...(def.zones ?? []).map(z => z.id), ...(def.boards ?? []).map(b => b.id)]
  return (list, base) => {
    const id = uniqueId(base, list === 'functions' || list === 'vars' ? shared() : taken[list])
    taken[list].push(id)
    return id
  }
}

/** The function the end rules call, when a winner block has written one. By convention it is the first function of the block. */
export function winnerFnOf(def: GameDefinition): string | null {
  for (const b of blocksOf(def)) if (kindOf(b.kind)?.group === 'winner') return b.owns.functions?.[0] ?? null
  return null
}

/** An end rule that cannot say who wins is in the game and the designer has not chosen yet. */
export const winnerUnset = (def: GameDefinition): boolean => {
  const bs = blocksOf(def)
  return def.result?.score === undefined && !bs.some(b => kindOf(b.kind)?.group === 'winner') && bs.some(b => kindOf(b.kind)?.askWinner || b.set.all === true)
}

function withBlocks(def: GameDefinition, blocks: BuilderBlock[]): GameDefinition {
  const builder: BuilderMeta = { ...(def.builder ?? { v: 1 }), v: 1, blocks }
  return { ...def, builder }
}

/** Generate one block's output into `def` (which has the block's old output already out). Returns the definition and the block entry. */
function build(def: GameDefinition, id: string, k: BlockKind, set: Settings, at: Partial<Record<ListKey | 'setup', number>>, hadResult: boolean, stages: Record<string, WasIn> = {}, was?: string): { def: GameDefinition; block: BuilderBlock } | { error: string } {
  const ctx: GenCtx = { def, blockId: id, winnerFn: winnerFnOf(def), id: allocator(def), was }
  const made = k.generate(ctx, set)
  if ('error' in made) return made
  // A move's name is the designer's to change: it is a setting of the block, so making the block again keeps it.
  const name = typeof set.name === 'string' ? set.name.trim() : ''
  // So are its "Only if" tests (`only`): kept beside the ones the block writes, whatever it is made again with.
  const only = Array.isArray(set.only) ? (set.only as unknown as NonNullable<ActionDef['require']>) : []
  const main = mainAction(made.actions ?? [])
  // "Only if" is asked of every way of making the move (a wild card, a jump): the actions taken from the table as the main one is.
  const same = (a: ActionDef): boolean => a === main || (!!main?.input && a.input === main.input)
  const out: Output = made.actions?.length && (name || only.length > 0)
    ? { ...made, actions: made.actions.map(a => (same(a) ? { ...a, ...(name && a === main ? { label: name } : {}), ...(only.length > 0 ? { require: [...(a.require ?? []), ...only] } : {}) } : a)) } : made
  const w = writeOutput(def, out, id, at, hadResult, typeof set.stage === 'string' ? set.stage : undefined, stages)
  if ('error' in w) return w
  const block: BuilderBlock = { id, kind: k.kind, set, owns: w.owns, sig: '' }
  block.sig = hashOf(snapshot(w.def, block).snap)
  return { def: w.def, block }
}

// ── Operations ────────────────────────────────────────────────────────────────

/** After any change, the blocks that read the game (counts, limits, the winner) are made again, unless the designer has taken them over. */
export function reconcile(def: GameDefinition): GameDefinition {
  let cur = def
  for (const b of blocksOf(def)) {
    const k = kindOf(b.kind)
    if (!k?.derived || statusOf(cur, b) !== 'ok') continue
    const r = regenerate(cur, b.id, b.set, true)
    if (!('error' in r) && blockById(r.def, b.id)?.sig !== b.sig) cur = r.def
  }
  return cur
}

/** The one thing every change to the definition goes through: names that follow a rename, the derived blocks, then the limits. */
export const settle = (prev: GameDefinition, next: GameDefinition): GameDefinition => scopeLimits(boxNumbers(prev, reconcile(dropGone(prev, relabelTotals(prev, next)))))

/** A shared number that appears (the round) gets its box on the table, and one that goes takes it along. */
function boxNumbers(prev: GameDefinition, next: GameDefinition): GameDefinition {
  const only = (a: GameDefinition, b: GameDefinition) => (a.vars ?? []).filter(v => v.scope === 'shared' && v.show && !(b.vars ?? []).some(x => x.id === v.id))
  const boxed = only(next, prev).reduce((d, v) => tableAfterWho(d, v.id, 'shared', 'value'), next)
  return only(prev, next).reduce((d, v) => { let out = d; for (const w of d.table?.widgets ?? []) if (w.type === 'value' && w.of === v.id) { const r = deleteWidget(out, w.id); if (r.ok) out = r.def } return out }, boxed)
}

/** A block's move, or every rule it made, was deleted by hand: the block goes too, so nothing asks to "rebuild" what was thrown away. */
function dropGone(prev: GameDefinition, next: GameDefinition): GameDefinition {
  const things = (d: GameDefinition): Set<string> => new Set([...(d.actions ?? []).map(a => `a:${a.id}`), ...(d.rules ?? []).map(r => `r:${r.id}`)])
  const before = things(prev)
  const after = things(next)
  if (after.size >= before.size) return next
  return blocksOf(next).reduce((cur, b) => {
    const made = [...(b.owns.actions ?? []).map(id => `a:${id}`), ...(b.owns.rules ?? []).map(id => `r:${id}`)]
    const move = moveOfBlock(prev, b)?.id
    const thrown = move ? before.has(`a:${move}`) && !after.has(`a:${move}`) : made.length > 0 && !made.some(id => after.has(id)) && made.some(id => before.has(id))
    if (!thrown) return cur
    const r = removeBlock(cur, b.id)
    return 'error' in r ? cur : r.def
  }, next)
}

/** Make a regenerated copy of one block. `force` skips the check that nothing was edited by hand (used by Reset). */
function regenerate(def: GameDefinition, blockId: string, set: Settings, force: boolean): ModelResult {
  const b = blockById(def, blockId)
  const k = b ? kindOf(b.kind) : undefined
  if (!b || !k) return { error: 'That block is not here any more.' }
  if (!force && statusOf(def, b) !== 'ok') return { error: 'This block was changed by hand.' }
  const removed = removeOwned(def, b.owns, b.id)
  const r = build(removed.def, b.id, k, set, removed.at, !!b.owns.result, removed.stages, moveOfBlock(def, b)?.id)
  if ('error' in r) return r
  return { def: withBlocks(r.def, blocksOf(r.def).map(x => (x.id === b.id ? r.block : x))), message: `Changed ${k.title}.`, blockId: b.id }
}

export function addBlock(def: GameDefinition, kind: string, set?: Settings): ModelResult {
  const k = kindOf(kind)
  if (!k) return { error: 'Unknown block.' }
  const start = set ? { set } : k.start(def)
  if ('reason' in start) return { error: start.reason }
  const fresh = nextId(def)
  const r = build(withDone(def, start.set), fresh, k, start.set, {}, false)
  if ('error' in r) return r
  const next = withBlocks(r.def, [...blocksOf(r.def), r.block])
  return { def: reconcile(next), message: `Added ${k.line?.(def, start.set) ?? k.title}.`, blockId: fresh }
}

function nextId(def: GameDefinition): string {
  const used = blocksOf(def).map(b => b.id)
  let n = used.length + 1
  while (used.includes(`b${n}`)) n++
  return `b${n}`
}

/** "Is finished for this round" needs the value and the rule that skips whoever is. */
const withDone = (def: GameDefinition, set: Settings): GameDefinition => (set.turn === 'done' ? ensureDone(def) : def)

export function changeSettings(def: GameDefinition, blockId: string, set: Settings): ModelResult {
  const r = regenerate(withDone(def, set), blockId, set, false)
  if ('error' in r) return r
  // A draw that keeps the turn may not take from an empty place: that test is written for the designer, so it is named.
  const was = blockById(def, blockId)
  const from = typeof set.from === 'string' ? (def.zones ?? []).find(z => z.id === set.from) : undefined
  const also = was?.kind === MOVE && was.set.turn !== 'on' && set.turn === 'on' && from?.scope === 'shared' ? ` Also: Only if ${from.label || from.id} is not empty.` : ''
  return { ...r, def: reconcile(r.def), message: r.message + also }
}

/** Reset: drop what is there and make it again from the block's settings. Also the way to rebuild a broken block. */
export function resetBlock(def: GameDefinition, blockId: string): ModelResult {
  const b = blockById(def, blockId)
  if (!b) return { error: 'That block is not here any more.' }
  const r = regenerate(def, blockId, b.set, true)
  if ('error' in r) return r
  return { ...r, def: reconcile(r.def), message: `Reset ${kindOf(b.kind)?.title ?? 'the block'}.` }
}

/** Detach: forget the block and keep the ordinary rules it made. */
export function detachBlock(def: GameDefinition, blockId: string): ModelResult {
  const b = blockById(def, blockId)
  if (!b) return { error: 'That block is not here any more.' }
  const rest = blocksOf(def).filter(x => x.id !== blockId)
  return { def: withBlocks(def, rest), message: `Kept your edits. ${kindOf(b.kind)?.title ?? 'The block'} is now plain rules.` }
}

/** Names used by anything that is not made by a block, as whole words. */
function handWrittenWords(def: GameDefinition): Set<string> {
  const words = new Set<string>()
  const WORD = /[A-Za-z_][A-Za-z0-9_]*/g
  const walk = (v: unknown): void => {
    if (typeof v === 'string') { for (const m of v.matchAll(WORD)) words.add(m[0]) }
    else if (Array.isArray(v)) v.forEach(walk)
    else if (v !== null && typeof v === 'object') for (const x of Object.values(v)) walk(x)
  }
  const madeByBlock = (list: ListKey, id: unknown): boolean => typeof id === 'string' && blocksOf(def).some(b => (b.owns[list] ?? []).includes(id))
  for (const [k, v] of Object.entries(def)) {
    if (k === 'meta' || k === 'schemaVersion' || k === 'builder') continue
    if (k === 'phases' && Array.isArray(v)) { for (const p of v as Record<string, unknown>[]) { const { actions: _a, ...rest } = p; void _a; walk(rest) } continue }
    if ((k === 'rules' || k === 'functions' || k === 'vars' || k === 'actions') && Array.isArray(v)) {
      for (const x of v as { id?: unknown }[]) if (!madeByBlock(k, x?.id)) walk(x)
      continue
    }
    if (k === 'setup' && Array.isArray(v)) { for (const st of v as Stmt[]) if (!(typeof st.id === 'string' && st.id.startsWith('bld:'))) walk(st); continue }
    if (k === 'result' && blocksOf(def).some(b => b.owns.result)) continue
    walk(v)
  }
  return words
}

/**
 * Why removing a block in one tap would lose something: `edited` (it was changed by hand, or its start steps were turned into text,
 * so removing it would drop or leave behind work) or `used` (rules written by hand read what it made). Null when it is safe.
 */
export function removalRisk(def: GameDefinition, b: BuilderBlock): 'edited' | 'used' | null {
  if (statusOf(def, b) === 'edited') return 'edited'
  const owned = new Set<string>([...(b.owns.vars ?? []), ...(b.owns.functions ?? []), ...(b.owns.actions ?? [])])
  if (owned.size === 0) return null
  const used = handWrittenWords(def)
  return [...owned].some(id => used.has(id)) ? 'used' : null
}

/** Remove the block and everything it made. */
export function removeBlock(def: GameDefinition, blockId: string): ModelResult {
  const b = blockById(def, blockId)
  if (!b) return { error: 'That block is not here any more.' }
  const removed = removeOwned(def, b.owns, b.id)
  const rest = blocksOf(def).filter(x => x.id !== blockId)
  const title = kindOf(b.kind)?.title ?? 'the block'
  // The start steps it wrote were turned into text, so the tags that find them are gone and they stay as they are.
  const stays = (b.owns.stmts ?? []).length > 0 && typeof def.setup === 'string'
  return { def: reconcile(withBlocks(removed.def, rest)), message: stays ? `Removed ${title}. Its start steps were edited as text, so they stay in the start steps.` : `Removed ${title}.` }
}

/** Choose the winner block: any old one goes, and the new one (or none) takes its place. */
export function setWinner(def: GameDefinition, set: Settings | null): ModelResult {
  let cur = def
  for (const b of blocksOf(def)) {
    if (kindOf(b.kind)?.group !== 'winner') continue
    const r = removeBlock(cur, b.id)
    if ('error' in r) return r
    cur = r.def
  }
  if (set === null) return { def: reconcile(cur), message: 'The winner is whoever ends the game.' }
  const start = kindOf('win')?.start(cur)
  // "Most" with nothing named takes the game's usual score.
  return addBlock(cur, 'win', set.who === 'best' && start && 'set' in start ? { ...start.set, ...set } : set)
}
