// Hand-made recognition for the End and Winner tiles. A game written by hand (or by an older Workshop) may already end when a hand is
// empty or when a score reaches a number; the tile for that should say so, and point at the rule, instead of showing a game with no ending
// and inviting a second one. This reads by shape only, never rewrites anything, and says nothing when it is not sure.
import type { Expr, GameDefinition, Script, Stmt } from '../../../../engine/types'
import type { Thing } from '../model'
import { blocksOf } from './blockModel'
import { readPattern } from '../sentence/patterns'
import { isRef } from '../sentence/ast'

/** A tile that something hand-made already does. */
export interface HandMade {
  /** The tile's kind, such as `end.hand`. */
  tile: 'end.hand' | 'end.reach' | 'end.pile' | 'end.line' | 'end.full' | 'win.most' | 'win.points'
  /** What it points at: the rule, or the value the final score reads. */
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

function stmtText(s: Stmt): string {
  switch (s.op) {
    case 'do': return `${s.fn}(${s.args.map(a => exprText(a)).join(',')});`
    case 'assign': return `${exprText(s.target)}=${exprText(s.value)};`
    case 'var': return `var${s.name}=${exprText(s.value)};`
    case 'if': return `if(${exprText(s.cond)}){${s.then.map(stmtText).join('')}}${s.else ? `else{${s.else.map(stmtText).join('')}}` : ''}`
    case 'foreach': return `foreach(${s.var}in${exprText(s.in)}){${s.do.map(stmtText).join('')}}`
    default: return ''
  }
}

const scriptText = (s: Script | undefined): string => (Array.isArray(s) ? s.map(stmtText).join('') : (s ?? '').replace(/\/\/.*$/gm, '').replace(/\s+/g, ''))

// ── The shapes ───────────────────────────────────────────────────────────────

const HAND_EMPTY = /^any\(players,(\w+)=>count\(\1\.(\w+)\)==0\)$/
const REACHES = /^any\(players,(\w+)=>\1\.(\w+)>=(-?\d+|option\.\w+)\)$/
const PILE_EMPTY = /^count\((\w+)\)==0$/
const FINAL_SCORE = /^player\.(\w+)$/
const FINAL_SUM = /^sum\(player\.(\w+),(\w+)=>\2\.(\w+)\)$/

const labelOf = (list: { id: string; label?: string }[] | undefined, id: string): string => (list ?? []).find(x => x.id === id)?.label || id

/** Which tiles something hand-made already does. Rules a block wrote are the tile itself and are skipped. */
export function handMadeTiles(def: GameDefinition): HandMade[] {
  const owned = new Set(blocksOf(def).flatMap(b => b.owns.rules ?? []))
  const ownsResult = blocksOf(def).some(b => b.owns.result)
  const out: HandMade[] = []
  const add = (h: HandMade): void => { if (!out.some(o => o.tile === h.tile)) out.push(h) }

  for (const r of def.rules ?? []) {
    if (r.on !== 'always' || owned.has(r.id) || r.if === undefined) continue
    if (!scriptText(r.do).includes('endGame(')) continue
    const cond = exprText(r.if as Expr)
    const thing: Thing = { kind: 'rule', id: r.id }
    // The two rules the End tiles write as plain steps: read by the same pattern rows the sentence editor uses.
    const pat = typeof r.if === 'object' ? readPattern(r.if) : null
    const board = pat && isRef(pat.blanks.board) ? labelOf(def.boards, pat.blanks.board.name) : ''
    if (pat?.pattern.id === 'anyLine') add({ tile: 'end.line', thing, note: `${typeof pat.blanks.n === 'number' ? pat.blanks.n : 'Some number'} in a line on ${board}` })
    if (pat?.pattern.id === 'full') add({ tile: 'end.full', thing, note: `${board} is full` })
    const hand = HAND_EMPTY.exec(cond)
    if (hand && def.zones.some(z => z.id === hand[2] && z.scope === 'player')) add({ tile: 'end.hand', thing, note: `Ends when a player's ${labelOf(def.zones, hand[2]).toLowerCase()} is empty` })
    const reach = REACHES.exec(cond)
    if (reach && def.vars.some(v => v.id === reach[2] && v.scope === 'player')) {
      add({ tile: 'end.reach', thing, note: `Ends when ${labelOf(def.vars, reach[2]).toLowerCase()} reaches ${reach[3].startsWith('option.') ? 'a number chosen at the table' : reach[3]}` })
    }
    const pile = PILE_EMPTY.exec(cond)
    if (pile && def.zones.some(z => z.id === pile[1] && z.scope === 'shared')) add({ tile: 'end.pile', thing, note: `Ends when ${labelOf(def.zones, pile[1]).toLowerCase()} is empty` })
  }

  if (def.result?.score !== undefined && !ownsResult) {
    const score = exprText(def.result.score as Expr)
    const v = FINAL_SCORE.exec(score)
    if (v && def.vars.some(x => x.id === v[1] && x.scope === 'player')) add({ tile: 'win.most', thing: { kind: 'value', id: v[1] }, note: `The final score is ${labelOf(def.vars, v[1]).toLowerCase()}, so the most wins` })
    const s = FINAL_SUM.exec(score)
    if (s && def.zones.some(z => z.id === s[1] && z.scope === 'player')) add({ tile: 'win.points', thing: { kind: 'place', id: s[1] }, note: `The final score adds up ${s[3]} on pieces in ${labelOf(def.zones, s[1]).toLowerCase()}` })
  }
  return out
}
