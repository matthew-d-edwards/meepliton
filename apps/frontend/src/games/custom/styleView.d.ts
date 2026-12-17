// Stopgap: engine/types.ts references `StyleView` (spec section 8) but does not declare it, which
// breaks `tsc`. Declared globally here until the type is added to engine/types.ts; then delete this file.
interface StyleView {
  theme: {
    background?: string; surface?: string; text?: string; accent?: string
    cardFace?: string; cardText?: string; cardBack?: string
    font?: 'sans' | 'serif' | 'mono' | 'display'
  }
  /** Asset id. */
  backgroundImage: string | null
  /** Asset id. */
  cardBackImage: string | null
  boards: Record<string, { image: string | null; showGrid: boolean }>
}
