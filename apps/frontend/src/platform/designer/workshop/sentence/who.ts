// Whose a per-player thing is. A player's own place or value is one entry in a list ("Goods"), and a "your / the next player's / the previous
// player's" chip in the sentence says whose, instead of one list entry for each.
import type { Expr } from '../../../../engine/types'
import { call, get, isCall, isGet, isRef, ref } from './ast'

export type Who = 'me' | 'next' | 'prev'
export const WHO_WORDS: Record<Who, string> = { me: 'your', next: 'the next player\u2019s', prev: 'the previous player\u2019s' }
export const WHO_ORDER: Who[] = ['me', 'next', 'prev']

const ownerNode = (w: Who): Expr => (w === 'me' ? ref('me') : call(w, ref('me')))
function whoOfOwner(o: unknown): Who | null {
  if (isRef(o, 'me')) return 'me'
  if (isCall(o, 'next') && isRef(o.args[0], 'me')) return 'next'
  if (isCall(o, 'prev') && isRef(o.args[0], 'me')) return 'prev'
  return null
}

/** The owner of a node that is "a player's own X": `get(owner, X)` itself, or the top / first / count of it (or a column of that top). */
export function whoOf(n: Expr): Who | null {
  if (isGet(n)) return whoOfOwner(n.target) ?? (isCall(n.target) ? whoOf(n.target) : null)
  if (isCall(n) && n.args.length === 1 && ['last', 'first', 'count'].includes(n.fn)) return whoOf(n.args[0] as Expr)
  return null
}

/** The same thing owned by someone else. */
export function withWho(n: Expr, who: Who): Expr {
  if (isGet(n) && whoOfOwner(n.target) !== null) return get(ownerNode(who), n.prop)
  if (isGet(n) && isCall(n.target)) return { ...n, target: withWho(n.target, who) }
  if (isCall(n) && n.args.length === 1 && ['last', 'first', 'count'].includes(n.fn)) return { ...n, args: [withWho(n.args[0] as Expr, who)] }
  return n
}

/** A thing's words without whose it is ("your goods" → "Goods"), when the chip says whose. */
export function bareWords(text: string): string {
  const t = text.replace(/^(your|the next player\u2019s|the previous player\u2019s)\s+/i, '')
  return t === text ? text : `${t.charAt(0).toUpperCase()}${t.slice(1)}`
}

/** The owner of a node that is a player's own thing as it stands ("your Goods"), the case where the chip replaces the possessive. */
export const directWho = (n: Expr): Who | null => (isGet(n) ? whoOfOwner(n.target) : null)
