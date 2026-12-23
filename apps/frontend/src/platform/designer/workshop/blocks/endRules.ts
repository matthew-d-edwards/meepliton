// A rule written by hand that says "someone gets 3 in a row" names its number and board twice (the condition and the winners): kept the same.
// The "In a row" and "Is full" endings themselves are blocks (`mech/end.ts`).
import type { GameDefinition, RuleDef } from '../../../../engine/types'
import { isRef, ref } from '../sentence/ast'
import { baseEnv } from '../sentence/env'
import { readPattern, writePattern } from '../sentence/patterns'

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
