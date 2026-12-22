// Moving everything that works with one board over to another before the first is deleted: the pieces set up on it, and the rules and moves that name it.
import type { GameDefinition } from '../../../../engine/types'
import { blocksOf, changeSettings } from '../blocks/blockModel'
import type { CmdResult } from '../commands'
import * as C from '../commands'
import { choiceOf, lastSpaceOf, readEvent, retitled, writeEvent } from '../rules/events'
import { renameRefs } from '../rename'
import { reconcilePlacing } from './placing'
import { resolveSpaces } from './tools'

/** The boards another board's things could move to. */
export const otherBoards = (def: GameDefinition, from: string): { id: string; label: string }[] =>
  (def.boards ?? []).filter(b => b.id !== from).map(b => ({ id: b.id, label: b.label || b.id }))

/** Pieces, rules and moves that used `from` now use `to`, and `from` is deleted. A rule about the last space follows to the last space of `to`. One edit. */
export function moveToBoard(def: GameDefinition, from: string, to: string): CmdResult | null {
  const target = (def.boards ?? []).find(b => b.id === to)
  if (!target || !(def.boards ?? []).some(b => b.id === from)) return null
  const ids = new Set(resolveSpaces(target).spaces.map(s => s.id))
  const lastFrom = lastSpaceOf(def, from)
  const lastTo = lastSpaceOf(def, to)
  let cur = def
  // Pieces set up on it (and any other block that names it) are made again for the new board.
  for (const b of blocksOf(def)) {
    if (b.set.board !== from) continue
    const at = Array.isArray(b.set.at) ? (b.set.at as string[]).filter(x => ids.has(x)) : undefined
    const set = { ...b.set, board: to, ...(at ? { at: at.length > 0 ? at : [...ids].slice(0, 1) } : {}) }
    const r = changeSettings(cur, b.id, set)
    if (!('error' in r)) cur = r.def
  }
  // "Reaches the last space" follows to the last space of the new board.
  if (lastFrom !== undefined && lastTo !== undefined) {
    cur = { ...cur, rules: (cur.rules ?? []).map(r => {
      const e = readEvent(cur, r)
      if (e.id !== 'arrives' || e.place !== `${from}@${lastFrom}`) return r
      const c = { ...choiceOf(e), place: `${to}@${lastTo}` }
      return retitled(cur, writeEvent(r, c, e.rest, cur), choiceOf(e), c)
    }) }
  }
  // The old board goes first, with its place on the table; what still names it is then pointed at the new one.
  const gone = C.deleteThing(cur, { kind: 'board', id: from })
  return gone ? { ...gone, def: reconcilePlacing(renameRefs(gone.def, 'board', from, to).def), select: { kind: 'board', id: to }, message: `Moved to ${target.label || to}.` } : null
}
