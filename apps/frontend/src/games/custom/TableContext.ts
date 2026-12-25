import { createContext, useContext } from 'react'
import type { PlayerView } from '../../engine/types'
import type { DragBind } from './useDragInput'

/** What every piece on the table needs to know about the choice being made. */
export interface TableState {
  selectable: ReadonlyMap<string, string>
  selectedIds: ReadonlySet<string>
  /** target key -> labels of the actions it could take part in. */
  actionNames: ReadonlyMap<string, string[]>
  /** target key -> 1-based position in an `order` input being filled. */
  badges: ReadonlyMap<string, number>
  dimUnselectable: boolean
  /** True while several picks are being collected: a stack panel stays open between them. */
  keepOpen: boolean
  onPick: (key: string) => void
  /** A piece whose moves are all refused: what pressing it does (says why). */
  explain: (key: string) => (() => void) | undefined
  /** The reason just asked for, shown on the piece it was asked of. */
  said?: { id: number | string; text: string } | null
  /** Who is at the table, to name a player a value holds. */
  players: readonly PlayerView[]
  /** A place key to the choice its face-down back stands for. */
  backs?: ReadonlyMap<string, string>
  /** What the game's shown values point at: the key of a place, space or link, or the id of a piece or player, to the values' names. */
  marks?: ReadonlyMap<string, readonly string[]>
  /** Ids of the players whose name is on a piece. */
  marked?: ReadonlySet<string>
  /** "your piece", "Bob's piece": where a part sits, for accessible names. */
  whose: (owner: string | null) => string
  /** Section 21.3: the key being dragged, or null. */
  dragging: string | null
  /** While dragging: where it may be dropped (piece ids, zone ids, `board@space` keys). */
  dropTargets: ReadonlySet<string>
  /** A frame that fits its boards to its width: small squares, never a sideways scroll. */
  fit?: boolean
  /** Props that make a piece's button draggable or give it a gesture; undefined when the key has neither. */
  bind: (key: string) => DragBind | undefined
  /** Keys that can be picked up now, so a piece's name can say so. */
  draggable: ReadonlySet<string>
}

export const TableContext = createContext<TableState>({
  selectable: new Map<string, string>(), selectedIds: new Set<string>(), actionNames: new Map<string, string[]>(), badges: new Map<string, number>(), dimUnselectable: false, keepOpen: false, players: [],
  onPick: () => undefined, explain: () => undefined, whose: () => 'the piece',
  dragging: null, dropTargets: new Set<string>(), bind: () => undefined, draggable: new Set<string>(),
})
export const useTable = () => useContext(TableContext)
