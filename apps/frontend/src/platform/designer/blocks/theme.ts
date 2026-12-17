// Builds a Blockly theme from the platform CSS tokens (dark and light).
// Base colours are read at runtime so both [data-theme] variants work.
import * as Blockly from 'blockly/core'
import type { StyleName } from './blockDefs'
import { STYLE_NAMES } from './blockDefs'

type Rgb = [number, number, number]

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

function parseColour(value: string): Rgb {
  const v = value.trim()
  if (v.startsWith('#')) {
    let h = v.slice(1)
    if (h.length === 3 || h.length === 4) h = h.split('').map(c => c + c).join('')
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
  }
  const m = v.match(/(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)/)
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])]
  return [128, 128, 128]
}

function toCss([r, g, b]: Rgb): string {
  const p = (n: number): string => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
  return `#${p(r)}${p(g)}${p(b)}`
}

/** Mix a colour toward white (amount > 0) or black (amount < 0). */
function shift(rgb: Rgb, amount: number): Rgb {
  const target = amount > 0 ? 255 : 0
  const a = Math.abs(amount)
  return [rgb[0] + (target - rgb[0]) * a, rgb[1] + (target - rgb[1]) * a, rgb[2] + (target - rgb[2]) * a]
}

const STYLE_TOKEN: Record<StyleName, string> = {
  root_blocks: '--text-primary',
  values_blocks: '--accent',
  logic_blocks: '--neon-magenta',
  math_blocks: '--neon-cyan',
  lists_blocks: '--status-success',
  queries_blocks: '--status-success',
  zones_blocks: '--neon-orange',
  players_blocks: '--status-info',
  statements_blocks: '--text-primary',
  commands_blocks: '--neon-magenta',
  game_blocks: '--accent',
}

export function categoryColour(style: StyleName): string {
  return toCss(parseColour(token(STYLE_TOKEN[style])))
}

export function buildTheme(): Blockly.Theme {
  const blockStyles: Record<string, { colourPrimary: string; colourSecondary: string; colourTertiary: string }> = {}
  const categoryStyles: Record<string, { colour: string }> = {}
  for (const name of STYLE_NAMES) {
    const base = parseColour(token(STYLE_TOKEN[name]))
    blockStyles[name] = {
      colourPrimary: toCss(base),
      colourSecondary: toCss(shift(base, 0.25)),
      colourTertiary: toCss(shift(base, -0.35)),
    }
    categoryStyles[name.replace('_blocks', '_category')] = { colour: toCss(base) }
  }
  const surfaceFloat = token('--surface-float')
  const overlay = token('--surface-overlay')
  return Blockly.Theme.defineTheme(`meepliton-${Date.now()}`, {
    name: 'meepliton',
    blockStyles,
    categoryStyles,
    componentStyles: {
      workspaceBackgroundColour: surfaceFloat,
      toolboxBackgroundColour: overlay,
      toolboxForegroundColour: token('--text-bright'),
      flyoutBackgroundColour: overlay,
      flyoutForegroundColour: token('--text-bright'),
      flyoutOpacity: 1,
      scrollbarColour: token('--edge-strong'),
      scrollbarOpacity: 0.8,
      insertionMarkerColour: token('--accent'),
      insertionMarkerOpacity: 0.4,
      markerColour: token('--accent'),
      cursorColour: token('--accent'),
      selectedGlowColour: token('--accent'),
      selectedGlowOpacity: 0.6,
    },
    fontStyle: { family: token('--font-mono') || 'monospace', weight: 'normal', size: 11 },
  })
}

export function gridColour(): string {
  return token('--edge-subtle')
}
