// Hand-made recognition for the Winner tiles. A game written by hand may already have a final score that is a player's value or the points on
// the pieces in a place; the tile for that should say so, and point at it, instead of inviting a second one. This reads by shape only, never rewrites anything, and says nothing when it is not sure.
import type { Expr, GameDefinition } from '../../../../engine/types'
import type { Thing } from '../model'
import { blocksOf } from './blockModel'

/** A tile that something hand-made already does. */
export interface HandMade {
  /** The tile's kind, `win.most` or `win.points`. */
  tile: 'win.most' | 'win.points'
  /** What it points at: the value or place the final score reads. */
  thing: Thing
  /** One plain line, shown under the lit tile. */
  note: string
}

// ── Reading scripts and conditions as compact text, whatever form they are stored in ─────

const lit = (v: unknown): string => JSON.stringify(v ?? null)

function exprText(e: Expr | { op: 'lambda'; param: string; body: Expr } | undefined): string {
  if (e === undefined || e === null) return 'null'
  if (typeof e === 'string') return e.replace(/\bnot\b/g, '!').replace(/\s+/g, '')
  if (typeof e !== 'object') return String(e)
  const n = e as Record<string, unknown> & { op: string }
  const x = (v: unknown): string => exprText(v as Expr)
  switch (n.op) {
    case 'ref': return String(n.name)
    case 'lit': return lit(n.value)
    case 'get': return `${x(n.target)}.${String(n.prop)}`
    case 'call': return `${String(n.fn)}(${(n.args as unknown[]).map(x).join(',')})`
    case 'binary': return `${x(n.left)}${String(n.operator)}${x(n.right)}`
    case 'unary': return `${String(n.operator)}${x(n.operand)}`
    case 'lambda': return `${String(n.param)}=>${x(n.body)}`
    case 'list': return `[${(n.items as unknown[]).map(x).join(',')}]`
    default: return `?${n.op}`
  }
}

// ── The shapes ───────────────────────────────────────────────────────────────

const FINAL_SCORE = /^player\.(\w+)$/
const FINAL_SUM = /^sum\(player\.(\w+),(\w+)=>\2\.(\w+)\)$/

const labelOf = (list: { id: string; label?: string }[] | undefined, id: string): string => (list ?? []).find(x => x.id === id)?.label || id

/** Which winner tiles something hand-made already does. A final score a block wrote is the tile itself and is skipped. */
export function handMadeTiles(def: GameDefinition): HandMade[] {
  const ownsResult = blocksOf(def).some(b => b.owns.result)
  const out: HandMade[] = []
  const add = (h: HandMade): void => { if (!out.some(o => o.tile === h.tile)) out.push(h) }

  if (def.result?.score !== undefined && !ownsResult) {
    const score = exprText(def.result.score as Expr)
    const v = FINAL_SCORE.exec(score)
    if (v && def.vars.some(x => x.id === v[1] && x.scope === 'player')) add({ tile: 'win.most', thing: { kind: 'value', id: v[1] }, note: `The final score is ${labelOf(def.vars, v[1]).toLowerCase()}, so the most wins` })
    const s = FINAL_SUM.exec(score)
    if (s && def.zones.some(z => z.id === s[1] && z.scope === 'player')) add({ tile: 'win.points', thing: { kind: 'place', id: s[1] }, note: `The final score adds up ${s[3]} on pieces in ${labelOf(def.zones, s[1]).toLowerCase()}` })
  }
  return out
}
