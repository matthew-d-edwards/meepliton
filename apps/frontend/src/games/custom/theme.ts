import type { CSSProperties } from 'react'
import type { CustomView } from '../../engine/types'

type StyleView = CustomView['style']

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
const FONTS: Record<string, string> = {
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", Times, serif',
  mono: 'var(--font-mono)',
  display: 'var(--font-display)',
}

/** URL of an uploaded asset. The id is encoded so it can never break out of a path or CSS url(). */
export function assetUrl(id: string): string {
  return `/api/assets/${encodeURIComponent(id)}`
}

/** A `#rgb` / `#rrggbb` colour, else null. Only values passing this may reach a CSS custom property. */
export function validHex(v: string | null | undefined): string | null {
  return v != null && HEX.test(v) ? v : null
}

function valid(v: string | undefined): string | null {
  return v !== undefined && HEX.test(v) ? v : null
}

/** Black or near-white, whichever reads better on the given colour (WCAG relative luminance). */
export function readableOn(hex: string): string {
  let h = hex.slice(1)
  if (h.length === 3) h = h.split('').map(c => c + c).join('')
  const lin = (i: number) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const lum = 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4)
  return lum > 0.35 ? '#161616' : '#f6f6f6'
}

export interface StageTheme {
  has: string
  vars: CSSProperties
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
  if (accent) set('accent', '--t-accent', accent)
  if (cardFace) set('cardFace', '--t-card-face', cardFace)
  if (cardText) set('cardText', '--t-card-text', cardText)
  else if (cardFace) { cardText = readableOn(cardFace); set('cardText', '--t-card-text', cardText) }
  if (cardBack) { set('cardBack', '--t-card-back', cardBack); out['--t-back-text'] = readableOn(cardBack) }
  const font = t.font ? FONTS[t.font] : undefined
  if (font) set('font', '--t-font', font)
  if (style.backgroundImage) set('bgImage', '--t-bg-image', `url("${assetUrl(style.backgroundImage)}")`)
  return { has: has.join(' '), vars: out as CSSProperties }
}
