import { createContext, useContext, useState } from 'react'
import type { CardView } from '../../engine/types'
import { assetUrl } from './theme'

/** Game-wide art that deep components need (currently the card back). */
export interface ArtContext { cardBackImage: string | null }
export const StyleContext = createContext<ArtContext>({ cardBackImage: null })
export const useArtContext = () => useContext(StyleContext)

export interface Art { src: string | null; onError: () => void }

/** Image source for an asset id with per-image error tracking: a failed id falls back to text. */
export function useAsset(id: string | null): Art {
  const [failed, setFailed] = useState<string | null>(null)
  return { src: id && failed !== id ? assetUrl(id) : null, onError: () => setFailed(id) }
}

export const useCardArt = (card: CardView): Art => useAsset(card.image)
