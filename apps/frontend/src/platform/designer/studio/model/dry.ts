// Where a rule asks a place for more pieces than it holds. A copy of the game is replayed in which each such move first
// writes a line saying so; the game itself is never changed.
import type { GameDefinition } from '../../../../engine/types'
import { bin, call, cmd, isNode, lit, litOf, pathOf, type Expr, type Stmt } from './ast'
import { setParts } from './events'
import { readRuleset } from './lines'
import { places } from './boards'
import { placeName, rulesetName, whereIs, type Def, type ObjRef, type RulesetRef } from './objects'

/** `many`: it asked for more than one, not for "the next one, if there is one". */
export interface Dry { place: string; line: number; object: ObjRef; ruleset: RulesetRef; many: boolean }

const MARK = 'dry '

/** The set a move takes from, and how many it takes: the top so many, or the one at an end. */
function taken(e: Expr): { set: Expr; n: Expr } | null {
  if (!isNode(e) || e.op !== 'call') return null
  const [a, n] = e.args as Expr[]
  if (e.fn === 'take' && isNode(a!) && a!.op === 'call' && a!.fn === 'reverse') return { set: a!.args[0] as Expr, n: n! }
  return (e.fn === 'last' || e.fn === 'first') && a !== undefined && (setParts(a) || pathOf(a)) ? { set: a, n: 1 } : null
}

/** The copy to replay (null: nothing in the game could run dry), and what each line it may write stands for. */
export function probe(def: Def): { content: GameDefinition; found: Dry[] } | null {
  const found: Dry[] = []
  const walk = (v: unknown, path: string, top?: { list: Stmt[]; i: number; path: string }): unknown => {
    if (Array.isArray(v)) return v.flatMap((x, i) => {
      const s = x as Stmt & { fn?: string; args?: Expr[] }
      const here = top ?? { list: v as Stmt[], i, path }
      const from = s?.op === 'do' && s.fn === 'move' ? taken(s.args![0]!) : null
      const at = from && whereIs(def, here.path)
      const made = walk(x, `${path}[${i}]`, s?.op ? here : top)
      if (!from || !at?.ruleset) return [made]
      const zone = pathOf(setParts(from.set)?.place ?? from.set)?.at(-1) ?? ''
      found.push({ place: places(def).some(z => z.id === zone) ? placeName(def, zone) : 'A place', line: readRuleset(here.list.slice(0, here.i)).length + 1, object: at.object, ruleset: at.ruleset, many: litOf(from.n) !== 1 })
      return [{ op: 'if', cond: bin('<', call('count', from.set), from.n), then: [cmd('log', lit(`${MARK}${found.length - 1}`))] }, made]
    })
    if (typeof v !== 'object' || v === null) return v
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, path ? `${path}.${k}` : k, top)]))
  }
  const { builder: _builder, ...game } = def
  const content = walk(game, '') as GameDefinition
  return found.length ? { content, found } : null
}

/** The first move a replay found short, from the lines it wrote. */
export function firstDry(found: Dry[], log: string[]): Dry | undefined {
  const line = log.find(l => l.startsWith(MARK))
  return line === undefined ? undefined : found[Number(line.slice(MARK.length))]
}

export const sayDry = (def: Def, d: Dry, players: number): string => `${d.place} ran out at ${players} players — ${rulesetName(def, d.ruleset)}, line ${d.line}`
