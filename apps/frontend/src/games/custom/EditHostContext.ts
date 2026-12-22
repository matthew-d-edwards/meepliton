import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

export type EditKind = 'place' | 'board' | 'space' | 'piece' | 'action' | 'value'

/**
 * Optional, platform-owned context used only by the game designer's live table.
 * It is absent in every real game, so the renderer behaves exactly as before.
 * `attrs` returns data attributes (selection, problem badge, kind and id) to spread on an element.
 */
export interface EditHost {
  attrs: (kind: EditKind, id: string) => Record<string, string | number | undefined> | undefined
  /** True in "Try it": the table is played for real inside the Workshop, so announcements and focus work as in play, but the lobby links are not shown. */
  playing?: boolean
  /** Shown after the action buttons (the Workshop's "+ action" while Edit is on). */
  afterActions?: ReactNode
  /** Shown beside the name of a player's place whose cards this seat is not shown (the Workshop's "who sees?"). */
  whoSees?: (zoneId: string) => ReactNode
}

export const EditHostContext = createContext<EditHost | null>(null)
export const useEditHost = (): EditHost | null => useContext(EditHostContext)
