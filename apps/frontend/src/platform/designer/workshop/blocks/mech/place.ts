// "Start on the board": pieces put on spaces by clicking them. One block per piece type, owner and board; it owns one tagged
// setup statement (`bld:{block}:0`) that moves pieces out of the type's start place onto each listed space.
// Plan: docs/ui-plans/workshop-make-by-doing.md, 2.2. The table (boardEdit/placing.ts) is the only thing that makes these.
import type { Expr, Stmt } from '../../../../../engine/types'
import { bin, call, cmd, get, lit, ref } from '../../sentence/ast'
import type { BlockKind, GenCtx, Output, Settings } from '../types'

/** Who the pieces come from: `seat:N` (seat N's own set), `each` (every player's), or `none` (a shared set). */
export type OwnerKey = string
export const seatOwner = (seat: number): OwnerKey => `seat:${seat}`
export const seatOf = (owner: OwnerKey): number | null => { const m = /^seat:(\d+)$/.exec(owner); return m ? Number(m[1]) : null }

/** The id a generated side has: two corner ids (section 27.2). */
export const isSide = (id: string): boolean => /^v\d+,\d+-v\d+,\d+$/.test(id)

/** `whole`: every one of the owner's pieces goes on the space (however many there are), not one for each space listed. */
export interface PlaceSet { piece: string; owner: OwnerKey; board: string; at: string[]; whole?: boolean }

export function readPlace(s: Settings): PlaceSet {
  return {
    piece: String(s.piece ?? ''), owner: String(s.owner ?? 'none'), board: String(s.board ?? ''),
    at: Array.isArray(s.at) ? s.at.filter((x): x is string => typeof x === 'string') : [],
    ...(s.whole === true ? { whole: true } : {}),
  }
}

export function placeKind(): BlockKind {
  return {
    kind: 'place', group: 'place', title: 'Start on the board', icon: '\u25CF', tip: 'Pieces that begin on spaces of a board',
    start: () => ({ set: { piece: '', owner: 'none', board: '', at: [] } }),
    controls: () => [],
    generate(ctx: GenCtx, s: Settings): Output | { error: string } {
      const p = readPlace(s)
      const comp = (ctx.def.components ?? []).find(c => c.id === p.piece)
      if (!comp) return { error: 'That piece is not here any more.' }
      const board = (ctx.def.boards ?? []).find(b => b.id === p.board)
      if (!board) return { error: 'That board is not here any more.' }
      if (p.at.length === 0) return { error: 'Pick at least one space.' }
      const zone = (ctx.def.zones ?? []).find(z => z.id === comp.zone)
      if (!zone) return { error: 'The piece has nowhere to start.' }
      const seat = seatOf(p.owner)
      if (comp.scope === 'player' ? !(seat !== null || p.owner === 'each') : p.owner !== 'none') return { error: 'That owner does not fit this piece.' }

      // A side (section 27) is a link, found with `link`; every other place is a space.
      const sides = p.at.filter(isSide)
      const spaces = p.at.filter(id => !isSide(id))
      // A board each player has is that player's own copy (`who.mat`): the pieces of a seat go on that seat's.
      const mats = board.scope === 'player'
      if (mats && comp.scope !== 'player') return { error: 'A board each player has takes pieces each player has.' }
      const find = (fn: 'space' | 'link', who?: Expr) => call(fn, mats && who ? get(who, p.board) : ref(p.board), ref('pos'))
      const take = (from: Expr): Expr => (p.whole ? from : call('last', from))
      const source = (who: Expr, fn: 'space' | 'link'): Stmt => cmd('move', take(get(who, comp.zone)), find(fn, who))
      const perSpace = (ids: string[], body: Stmt): Stmt => ({ op: 'foreach', var: 'pos', in: { op: 'list', items: ids.map(lit) }, do: [body] })
      const all: { fn: 'space' | 'link'; ids: string[] }[] = [{ fn: 'space', ids: spaces }, { fn: 'link', ids: sides }]
      const groups = all.filter(g => g.ids.length > 0)

      const make = (g: { fn: 'space' | 'link'; ids: string[] }): Stmt => {
        if (seat !== null) {
          const mine = perSpace(g.ids, source(call('at', ref('players'), seat - 1), g.fn))
          // A seat the smallest table does not have is only filled when someone sits there.
          return seat > ctx.def.meta.minPlayers ? { op: 'if', cond: bin('>', call('count', ref('players')), seat - 1), then: [mine] } : mine
        }
        if (p.owner === 'each') return { op: 'foreach', var: 'who', in: ref('players'), do: [perSpace(g.ids, source(ref('who'), g.fn))] }
        return perSpace(g.ids, cmd('move', take(ref(comp.zone)), find(g.fn)))
      }
      const stmts = groups.map(make)
      return { setup: stmts }
    },
  }
}

export const PLACE_KINDS: BlockKind[] = [placeKind()]
