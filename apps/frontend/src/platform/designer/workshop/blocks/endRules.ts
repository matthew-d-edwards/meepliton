// The two game-end tiles that are only rules: "In a line" and "Board full". A click adds one ordinary standing rule written
// from the same pattern rows the sentence editor uses, so the rule card reads "any player has 3 in a line on Board".
import type { GameDefinition, RuleDef } from '../../../../engine/types'
import { uniqueId } from '../../fields'
import { cmd, isRef, lit, ref } from '../sentence/ast'
import { baseEnv } from '../sentence/env'
import { readPattern, writePattern } from '../sentence/patterns'
import type { CmdResult } from '../commands'

/** The first board that has spaces to line up on. */
export const lineBoard = (def: GameDefinition): { id: string; label: string } | null => {
  const b = (def.boards ?? []).find(x => x.generate?.kind === 'grid' || x.generate?.kind === 'hex')
  return b ? { id: b.id, label: b.label || b.id } : null
}

/** Why a tile cannot be used yet (worded for `needOf`), or null. */
export function lineReason(def: GameDefinition, tile: 'end.line' | 'end.full'): string | null {
  if (!lineBoard(def)) return 'Add a grid or hex board first'
  if (tile === 'end.line' && !def.components.some(c => c.scope === 'player')) return 'Add a piece each player has first'
  return null
}

const isFull = (r: RuleDef): boolean => typeof r.if === 'object' && r.if !== null && readPattern(r.if)?.pattern.id === 'full'

/** The stored rule for the tile: when any player has n in a line, the game ends and whoever has the line wins. */
export function lineRule(def: GameDefinition, n: number): RuleDef | null {
  const b = lineBoard(def)
  if (!b) return null
  const env = baseEnv(def)
  const blanks = { n, board: ref(b.id) }
  return { id: '', on: 'always', if: writePattern('anyLine', blanks, env), do: [cmd('endGame', writePattern('lineWinners', blanks, env))] }
}

/** The number and board of a rule the tile wrote (or any rule whose condition is "any player has n in a line on a board"). */
export function readLineRule(r: RuleDef): { n: number; board: string } | null {
  const p = typeof r.if === 'object' && r.if !== null ? readPattern(r.if) : null
  return p?.pattern.id === 'anyLine' && typeof p.blanks.n === 'number' && isRef(p.blanks.board) ? { n: p.blanks.n, board: p.blanks.board.name } : null
}

/** The number and board are said once, in the condition. The winners ("whoever has the line") are written from it, so a rule is never left saying two numbers. */
export function syncLineRule(r: RuleDef, def: GameDefinition): RuleDef {
  const cur = readLineRule(r)
  if (!cur || !Array.isArray(r.do)) return r
  const env = baseEnv(def)
  let changed = false
  const steps = r.do.map(s => {
    if (s.op !== 'do' || s.fn !== 'endGame' || s.args.length !== 1) return s
    const w = readPattern(s.args[0])
    if (w?.pattern.id !== 'lineWinners' || (w.blanks.n === cur.n && isRef(w.blanks.board, cur.board))) return s
    changed = true
    return { ...s, args: [writePattern('lineWinners', { n: cur.n, board: ref(cur.board) }, env)] }
  })
  return changed ? { ...r, do: steps } : r
}

/** Change the number or board of that rule, in its one condition. */
export function setLineRule(def: GameDefinition, ruleId: string, change: { n?: number; board?: string }): GameDefinition | null {
  const r = (def.rules ?? []).find(x => x.id === ruleId)
  const cur = r ? readLineRule(r) : null
  if (!r || !cur) return null
  const test = writePattern('anyLine', { n: Math.max(2, change.n ?? cur.n), board: ref(change.board ?? cur.board) }, baseEnv(def))
  return { ...def, rules: (def.rules ?? []).map(x => (x.id === ruleId ? syncLineRule({ ...x, if: test }, def) : x)) }
}

export function fullRule(def: GameDefinition): RuleDef | null {
  const b = lineBoard(def)
  if (!b) return null
  return { id: '', on: 'always', if: writePattern('full', { board: ref(b.id) }, baseEnv(def)), do: [cmd('log', lit('Board is full.')), cmd('endGame', { op: 'list', items: [] })] }
}

/** Add the rule. A line rule goes before a Board full rule, so a last move that fills the board and makes a line is a win. */
export function addEndRule(def: GameDefinition, tile: 'end.line' | 'end.full'): CmdResult | null {
  const rule = tile === 'end.line' ? lineRule(def, 3) : fullRule(def)
  if (!rule) return null
  const id = uniqueId(tile === 'end.line' ? 'inALine' : 'boardFull', (def.rules ?? []).map(r => r.id))
  const rules = [...(def.rules ?? [])]
  const at = tile === 'end.line' ? rules.findIndex(isFull) : -1
  rules.splice(at < 0 ? rules.length : at, 0, { ...rule, id })
  return { def: { ...def, rules }, select: { kind: 'rule', id }, message: tile === 'end.line' ? 'Added: the game ends when a player has 3 in a line.' : 'Added: the game ends when the board is full.' }
}
