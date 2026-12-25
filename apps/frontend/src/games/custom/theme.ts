import type { CSSProperties } from 'react'
import type { CustomView, ImageRef } from '../../engine/types'
import { assetUrl, toImageRef } from './images'

type StyleView = CustomView['style']

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
/** The typefaces a game may pick (section 40.3). The files of the last five are bundled (`fonts.css`) and fetched only when used. */
export const FONTS: Record<string, string> = {
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", Times, serif',
  mono: 'var(--font-mono)',
  display: 'var(--font-display)',
  rounded: '"Nunito", ui-rounded, system-ui, sans-serif',
  slab: '"Zilla Slab", Rockwell, Georgia, serif',
  hand: '"Patrick Hand", "Comic Sans MS", cursive',
  poster: '"Oswald", "Arial Narrow", Impact, sans-serif',
  classic: '"Cormorant Garamond", Garamond, Georgia, serif',
}

/** A `#rgb` / `#rrggbb` colour, else null. Only values passing this may reach a CSS custom property. */
export function validHex(v: string | null | undefined): string | null {
  return v != null && HEX.test(v) ? v : null
}

function valid(v: string | undefined): string | null {
  return v !== undefined && HEX.test(v) ? v : null
}

function luminance(hex: string): number {
  let h = hex.slice(1)
  if (h.length === 3) h = h.split('').map(c => c + c).join('')
  const lin = (i: number) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4)
}

/** WCAG contrast ratio (1 to 21) between two `#rgb` / `#rrggbb` colours. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/**
 * Black or white, whichever has the higher contrast on the given colour. Pure black and white are
 * used because anything softer cannot reach 4.5:1 on mid-tone colours (the worst case is 4.58:1).
 */
export function readableOn(hex: string): string {
  return contrastRatio(hex, '#000000') >= contrastRatio(hex, '#ffffff') ? '#000000' : '#ffffff'
}

/** `wanted` when it reads at 4.5:1 on `bg`, else the better of black and white. */
export function readableOrFix(wanted: string, bg: string): string {
  return contrastRatio(wanted, bg) >= 4.5 ? wanted : readableOn(bg)
}

export interface StageTheme {
  /** Section 40.3: how the table and the backs of pieces are drawn; absent = plain. */
  pattern?: string
  backPattern?: string
  has: string
  vars: CSSProperties
  /** A table background that is one cell of a sheet: drawn as a picture layer, not a CSS url(). */
  bgCell: ImageRef | null
}

/**
 * Turns a validated theme into the --t-* inputs read by the stylesheet. Only keys that are present
 * and well-formed produce anything, so an unthemed game gets no overrides at all.
 */
export function stageTheme(style: StyleView): StageTheme {
  const t = style.theme
  const out: Record<string, string> = {}
  const has: string[] = []
  const set = (key: string, cssVar: string, value: string) => { out[cssVar] = value; has.push(key) }

  const bg = valid(t.background)
  const surface = valid(t.surface)
  let text = valid(t.text)
  const accent = valid(t.accent)
  const cardFace = valid(t.cardFace)
  let cardText = valid(t.cardText)
  const cardBack = valid(t.cardBack)

  if (bg) set('bg', '--t-bg', bg)
  if (surface) set('surface', '--t-surface', surface)
  else if (bg) set('surface', '--t-surface', `color-mix(in srgb, ${bg} 88%, ${readableOn(bg)})`)
  const textBase = surface ?? bg
  if (text) set('text', '--t-text', text)
  else if (textBase) { text = readableOn(textBase); set('text', '--t-text', text) }
  // The accent is used as text and as a fill behind small badges: it must read on the game's own background,
  // and the text on it must read on the accent. A game with colours but no accent gets one derived from them.
  if (bg || surface) {
    let a = accent ?? '#f0c040'
    for (const base of [bg, surface]) if (base) a = readableOrFix(a, base)
    set('accent', '--t-accent', a)
    out['--t-on-accent'] = readableOn(a)
  } else if (accent) {
    set('accent', '--t-accent', accent)
    out['--t-on-accent'] = readableOn(accent)
  }
  if (cardFace) set('cardFace', '--t-card-face', cardFace)
  if (cardText) set('cardText', '--t-card-text', cardFace ? readableOrFix(cardText, cardFace) : cardText)
  else if (cardFace) { cardText = readableOn(cardFace); set('cardText', '--t-card-text', cardText) }
  if (cardBack) { set('cardBack', '--t-card-back', cardBack); out['--t-back-text'] = readableOn(cardBack) }
  const font = t.font ? FONTS[t.font] : undefined
  if (font) set('font', '--t-font', font)
  const bgRef = toImageRef(style.backgroundImage)
  if (bgRef && !bgRef.cell) set('bgImage', '--t-bg-image', `url("${assetUrl(bgRef.id)}")`)
  else if (bgRef) has.push('bgCell')
  return { has: has.join(' '), vars: out as CSSProperties, bgCell: bgRef?.cell ? bgRef : null,
    ...(t.pattern && t.pattern !== 'plain' ? { pattern: t.pattern } : {}), ...(t.backPattern && t.backPattern !== 'plain' ? { backPattern: t.backPattern } : {}) }
}

/** The game's colours and typeface for the bars the room draws around its table; null when the game gives none. */
export function roomChrome(view: unknown): CSSProperties | null {
  const style = (view as Partial<CustomView> | null)?.style
  if (!style?.theme) return null
  const t = stageTheme(style)
  return t.has.includes('bg') || t.has.includes('surface') ? t.vars : null
}
