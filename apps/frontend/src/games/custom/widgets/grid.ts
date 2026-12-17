// Section 23 / plan 3.1 and 4.1: the two grids and the small maths every layout function shares. Pure.
import type { WidgetDef, WidgetPlacement, WidgetRect } from '../../../engine/types'

export type LayoutName = 'wide' | 'phone'

export const WIDE_COLUMNS = 24
export const PHONE_COLUMNS = 8
export const MAX_ROW = { wide: 400, phone: 600 } as const
export const MAX_HEIGHT = 80
export const MAX_WIDGETS = 150

/** The stage is a phone layout when narrower than this (rem, so text zoom moves the line). */
export const PHONE_BREAKPOINT_REM = 43.75
/** Widest the wide grid is drawn, in px. */
export const WIDE_MAX_PX = 1400

export const columnsOf = (layout: LayoutName): number => (layout === 'wide' ? WIDE_COLUMNS : PHONE_COLUMNS)

/** Plan 4.1: phone layout when the stage is narrower than 43.75rem. `remPx` is the root font size. */
export function layoutForStage(stageWidthPx: number, remPx = 16): LayoutName {
  return stageWidthPx < PHONE_BREAKPOINT_REM * remPx ? 'phone' : 'wide'
}

/** Plan 4.1: `--cell`. Wide: min(stage, 1400) / 24. Phone: stage / 8. Cells are square. */
export function cellSize(layout: LayoutName, stageWidthPx: number): number {
  return layout === 'wide' ? Math.min(stageWidthPx, WIDE_MAX_PX) / WIDE_COLUMNS : stageWidthPx / PHONE_COLUMNS
}

export const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))

export const isRect = (p: WidgetPlacement | undefined): p is WidgetRect => typeof p === 'object' && p !== null

/** Every value a whole number inside the grid (x 1-24, w 1-24, x+w-1 ≤ 24, y 1-400, h 1-80; phone 8 and 600). */
export function inGrid(r: WidgetRect, layout: LayoutName): boolean {
  const cols = columnsOf(layout)
  return [r.x, r.y, r.w, r.h].every(Number.isInteger)
    && r.x >= 1 && r.w >= 1 && r.x + r.w - 1 <= cols
    && r.y >= 1 && r.y <= MAX_ROW[layout] && r.h >= 1 && r.h <= MAX_HEIGHT
}

/** Pull a rect into the grid (plan 3.4 "rect fixed"). Non-finite values fall back to 1. */
export function clampRect(r: WidgetRect, layout: LayoutName): WidgetRect {
  const cols = columnsOf(layout)
  const whole = (n: number) => (Number.isFinite(n) ? Math.round(n) : 1)
  const w = clamp(whole(r.w), 1, cols)
  const h = clamp(whole(r.h), 1, MAX_HEIGHT)
  return { x: clamp(whole(r.x), 1, cols - w + 1), y: clamp(whole(r.y), 1, MAX_ROW[layout]), w, h }
}

export const bottomOf = (r: WidgetRect): number => r.y + r.h - 1
export const rightOf = (r: WidgetRect): number => r.x + r.w - 1

export function overlaps(a: WidgetRect, b: WidgetRect): boolean {
  return a.x <= rightOf(b) && b.x <= rightOf(a) && a.y <= bottomOf(b) && b.y <= bottomOf(a)
}

/** Normal-layer widgets take part in overlap checks and pushing; `back` and `front` ones do not. */
export const isNormalLayer = (w: Pick<WidgetDef, 'layer'>): boolean => w.layer === undefined

/** Plan 4.1 sorting: top edge, then left edge, then id (plain code-unit order: the same everywhere). */
export function byReading(a: { rect: WidgetRect; id: string }, b: { rect: WidgetRect; id: string }): number {
  return a.rect.y - b.rect.y || a.rect.x - b.rect.x || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}
