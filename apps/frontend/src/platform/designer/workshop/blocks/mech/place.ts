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

export interface PlaceSet { piece: string; owner: OwnerKey; board: string; at: string[] }

export function readPlace(s: Settings): PlaceSet {
  return {
    piece: String(s.piece ?? ''), owner: String(s.owner ?? 'none'), board: String(s.board ?? ''),
    at: Array.isArray(s.at) ? s.at.filter((x): x is string => typeof x === 'string') : [],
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
      if (!(ctx.def.boards ?? []).some(b => b.id === p.board)) return { error: 'That board is not here any more.' }
      if (p.at.length === 0) return { error: 'Pick at least one space.' }
      const zone = (ctx.def.zones ?? []).find(z => z.id === comp.zone)
      if (!zone) return { error: 'The piece has nowhere to start.' }
      const seat = seatOf(p.owner)
      if (comp.perPlayer === true ? !(seat !== null || p.owner === 'each') : p.owner !== 'none') return { error: 'That owner does not fit this piece.' }

      const source = (who: Expr): Stmt => cmd('move', call('top', get(who, comp.zone)), call('space', ref(p.board), ref('pos')))
      const perSpace = (body: Stmt): Stmt => ({ op: 'foreach', var: 'pos', in: { op: 'list', items: p.at.map(lit) }, do: [body] })

      let stmt: Stmt
      if (seat !== null) {
        const mine = perSpace(source(call('at', ref('players'), seat - 1)))
        // A seat the smallest table does not have is only filled when someone sits there.
        stmt = seat > ctx.def.meta.minPlayers ? { op: 'if', cond: bin('>', call('count', ref('players')), seat - 1), then: [mine] } : mine
      } else if (p.owner === 'each') {
        stmt = { op: 'foreach', var: 'who', in: ref('players'), do: [perSpace(source(ref('who')))] }
      } else {
        stmt = perSpace(cmd('move', call('top', ref(comp.zone)), call('space', ref(p.board), ref('pos'))))
      }
      return { setup: [stmt] }
    },
  }
}

export const PLACE_KINDS: BlockKind[] = [placeKind()]
