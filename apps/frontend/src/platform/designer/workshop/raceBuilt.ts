// A roll-and-move race built the way a newcomer builds it, from the palette and the thing panels. Used by tests only.
import type { GameDefinition } from '../../../engine/types'
import { addItem } from './palette/items'
import { placeOn } from './boardEdit/placing'
import { endsOf } from './sentence/objectMenu'

export const BLANK = { schemaVersion: 5, meta: { name: 'T', minPlayers: 2, maxPlayers: 4 }, vars: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }], rules: [], zones: [], components: [], actions: [] } as unknown as GameDefinition

const must = <T,>(r: T | { ok: false; error?: string }): T => { if ((r as { ok?: boolean }).ok === false) throw new Error(String((r as { error?: string }).error)); return r as T }

/** Blank, a Track, a piece on its first space, and the "reaches the last space" rule added from the piece's When "+". */
export function builtRace(): GameDefinition {
  let d = must(addItem(BLANK, 'track') as { ok: true; def: GameDefinition }).def
  d = must(addItem(d, 'piece') as { ok: true; def: GameDefinition }).def
  const board = d.boards![0].id
  const piece = d.components[0].id
  const placed = placeOn(d, { piece, owner: 'none', board, ids: ['0'] })
  if ('error' in placed) throw new Error(placed.error)
  d = placed.def
  const end = endsOf(d, { kind: 'piece', id: piece }).find(e => e.id === 'reaches-last')
  if (!end) throw new Error('no end entry')
  const r = end.run(d)
  if (!r) throw new Error('end failed')
  return r.def
}
