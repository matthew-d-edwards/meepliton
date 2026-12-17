import { createContext, useContext } from 'react'
import type { ImageRef, ZoneStyleView } from '../../engine/types'

/** Game-wide art that deep components need: the default card back, the `:word:` icons and zone mats. */
export interface ArtContext {
  cardBackImage: ImageRef | null
  icons: Readonly<Record<string, ImageRef>>
  zones: Readonly<Record<string, ZoneStyleView>>
}
const NONE: Readonly<Record<string, never>> = {}
export const NO_ART: ArtContext = { cardBackImage: null, icons: NONE, zones: NONE }
export const StyleContext = createContext<ArtContext>(NO_ART)
export const useArtContext = () => useContext(StyleContext)
