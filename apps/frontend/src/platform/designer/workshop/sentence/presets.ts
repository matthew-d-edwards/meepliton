// The shapes the Move… presets write (deal to each player, draw from a pile), read back so they read the way they were chosen.
// Both are ordinary steps (`for p in players { move(take(reverse(pile), n), p.hand) }`, `move(take(reverse(pile), n), me.hand)`):
// nothing new is stored, and a step written by hand in the same shape reads the same way.
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { dealFromTop, get, isCall, isGet, isRef, keyOf, readTop, ref } from './ast'

export interface Deal { v: string; pile: Expr; hand: string; n: Expr }
export interface Draw { who: Expr; hand: string; pile: Expr; n: Expr }

const playerZone = (def: GameDefinition, id: string): boolean => def.zones.some(z => z.id === id && z.scope === 'player')

/** "Deal n from a pile to each hand": a loop over the players that moves the top n of a pile to that player's own place. */
export function readDeal(s: Stmt, def: GameDefinition): Deal | null {
  if (s.op !== 'foreach' || !isRef(s.in, 'players') || s.do.length !== 1) return null
  const m = s.do[0]
  if (m.op !== 'do' || m.fn !== 'move' || m.args.length !== 2) return null
  const top = readTop(m.args[0])
  const to = m.args[1]
  if (!top || !isGet(to) || !isRef(to.target, s.var) || !playerZone(def, to.prop)) return null
  if (keyOf([top.from, top.n]).includes(`"name":${JSON.stringify(s.var)}`)) return null
  return { v: s.var, pile: top.from, hand: to.prop, n: top.n }
}
export const writeDeal = (d: Deal): Stmt => ({ op: 'foreach', var: d.v, in: ref('players'), do: [dealFromTop(d.pile, get(ref(d.v), d.hand), d.n)] })

const isWho = (e: unknown): boolean => isRef(e, 'me') || isRef(e, 'current') || ((isCall(e, 'next') || isCall(e, 'prev')) && e.args.length === 1 && isRef(e.args[0], 'me'))

/** "You draw n from a pile": the top n of a pile moved to a player's own place. */
export function readDraw(args: Expr[], def: GameDefinition): Draw | null {
  if (args.length !== 2) return null
  const top = readTop(args[0])
  const to = args[1]
  if (!top || !isGet(to) || !isWho(to.target) || !playerZone(def, to.prop)) return null
  return { who: to.target, hand: to.prop, pile: top.from, n: top.n }
}
export const writeDraw = (d: Draw): Stmt => dealFromTop(d.pile, get(d.who, d.hand), d.n)
