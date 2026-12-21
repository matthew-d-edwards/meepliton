// The two game-end tiles that are only rules: "In a line" and "Board full". A click adds one ordinary standing rule written
// from the same pattern rows the sentence editor uses, so the rule card reads "any player has 3 in a line on Board".
import type { GameDefinition, RuleDef, Stmt } from '../../../../engine/types'
import { uniqueId } from '../../fields'
import { call, cmd, get, lambda, lit, ref, bin, type Arg } from '../sentence/ast'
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

/** The stored rule for a tile, or null. */
export function lineRule(def: GameDefinition, n: number): RuleDef | null {
  const b = lineBoard(def)
  if (!b) return null
  const env = baseEnv(def)
  const test = writePattern('anyLine', { n, board: ref(b.id) }, env)
  const who = writePattern('line', { who: ref('p'), n, board: ref(b.id) }, env)
  const lined = call('filter', ref('players'), lambda('p', who) as Arg)
  const steps: Stmt[] = [
    { op: 'var', name: 'lined', value: lined },
    cmd('log', bin('+', get(call('first', ref('lined')), 'name'), lit(` has ${n} in a line.`))),
    cmd('endGame', ref('lined')),
  ]
  return { id: '', on: 'always', if: test, do: steps }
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
