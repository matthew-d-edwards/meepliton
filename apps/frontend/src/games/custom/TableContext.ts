import { createContext, useContext } from 'react'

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
  /** "your card", "Bob's card": where a part sits, for accessible names. */
  whose: (owner: string | null) => string
}

export const TableContext = createContext<TableState>({
  selectable: new Map<string, string>(), selectedIds: new Set<string>(), actionNames: new Map<string, string[]>(), badges: new Map<string, number>(), dimUnselectable: false, keepOpen: false,
  onPick: () => undefined, whose: () => 'the card',
})
export const useTable = () => useContext(TableContext)
