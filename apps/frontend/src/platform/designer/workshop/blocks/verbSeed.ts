// The settings a board's verb block (Move, Promote) starts with when it is made from a thing: the thing fills its own slot.
import type { GameDefinition } from '../../../../engine/types'
import { togglesOf } from './mech/verbs'
import { kindOf } from './registry'
import { MOVE } from './mech/move'
import type { Settings } from './types'

export type SeedFor = { kind: 'piece' | 'place' | 'board'; id: string; /** A board: the piece kind that moves on it. */ piece?: string }

/** Starting settings for a verb block aimed at a thing. A string is why it cannot be made. */
export function seedVerb(def: GameDefinition, kind: string, who: SeedFor): Settings | string {
  const k = kindOf(kind)
  if (!k || kind === MOVE) return 'Asked'
  const start = k.start(def)
  if ('reason' in start) return start.reason
  const set: Settings = { ...start.set }
  if (who.kind === 'board') {
    const board = (def.boards ?? []).find(b => b.id === who.id)
    const comp = (def.components ?? []).find(c => c.id === who.piece)
    if (kind !== 'verb.move' || !board || !comp) return 'Pieces move on boards'
    return { ...seedVerb(def, kind, { kind: 'piece', id: comp.id }) as Settings, board: board.id }
  }
  if (who.kind === 'piece') {
    const comp = (def.components ?? []).find(c => c.id === who.id)
    if (!comp) return 'Removed'
    if (kind === 'verb.move' || kind === 'verb.promote') {
      if (kind === 'verb.promote' && (comp.scope !== 'player' || togglesOf(comp).length === 0)) return 'Give the piece a yes/no value first'
      set.piece = comp.id
      if (kind === 'verb.move') {
        set.mirror = comp.scope === 'player'
        if (comp.scope !== 'player') { set.onto = 'empty'; set.capture = 'none' }
      } else set.flag = togglesOf(comp)[0]
    }
  } else {
    const zone = (def.zones ?? []).find(z => z.id === who.id)
    if (!zone) return 'Removed'
    if (kind === 'verb.move' || kind === 'verb.promote') return 'Pieces move, places do not'
  }
  return set
}
