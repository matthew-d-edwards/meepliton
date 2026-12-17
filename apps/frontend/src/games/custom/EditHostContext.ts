import { createContext, useContext } from 'react'

export type EditKind = 'place' | 'board' | 'space' | 'piece'

/**
 * Optional, platform-owned context used only by the game designer's live table.
 * It is absent in every real game, so the renderer behaves exactly as before.
 * `attrs` returns data attributes (selection, problem badge, kind and id) to spread on an element.
 */
export interface EditHost {
  attrs: (kind: EditKind, id: string) => Record<string, string | number | undefined> | undefined
}

export const EditHostContext = createContext<EditHost | null>(null)
export const useEditHost = (): EditHost | null => useContext(EditHostContext)
