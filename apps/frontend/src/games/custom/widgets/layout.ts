// Plan 3.1 ("derived vs customised") and 6.3: which rect each widget has in a layout. Pure.
import type { WidgetDef, WidgetRect } from '../../../engine/types'
import { bottomOf, clampRect, columnsOf, isNormalLayer, isRect, MAX_ROW, overlaps } from './grid'
import type { LayoutName } from './grid'
import { defaultSize } from './inventory'
import type { Placed } from './order'
import { derivePhone, placeNewOnPhone } from './phone'

export interface ResolveOptions {
  /** Size of a widget that has no wide rect (default: the type's default size). */
  sizeOf?: (w: WidgetDef) => { w: number; h: number }
  /** Old `table.phone` order as widget ids, used only while the phone layout is derived. */
  phonePreferred?: readonly string[]
}

export interface ResolvedLayout {
  layout: LayoutName
  /** Phone only: true when at least one widget has a `phone` key. */
  custom: boolean
  /** Widgets that are drawn in this layout, in the order of the list. */
  placed: Placed[]
}

/** Plan 6.3: first position, scanning y from 1 then x from 1, where the rect overlaps no normal widget; else at the bottom. */
export function placeNewOnWide(size: { w: number; h: number }, existing: readonly Placed[]): WidgetRect {
  const w = Math.min(size.w, columnsOf('wide'))
  const normal = existing.filter(p => isNormalLayer(p.widget)).map(p => p.rect)
  const bottom = normal.reduce((m, r) => Math.max(m, bottomOf(r)), 0)
  for (let y = 1; y <= bottom; y++) {
    for (let x = 1; x + w - 1 <= columnsOf('wide'); x++) {
      const r = { x, y, w, h: size.h }
      if (!normal.some(n => overlaps(n, r))) return r
    }
  }
  return { x: 1, y: Math.min(bottom + 1, MAX_ROW.wide), w, h: size.h }
}

const wideOf = (widgets: readonly WidgetDef[], sizeOf: NonNullable<ResolveOptions['sizeOf']>): Placed[] => {
  const placed: Placed[] = []
  const pending: WidgetDef[] = []
  for (const widget of widgets) {
    if (widget.wide === 'hide') continue
    if (isRect(widget.wide)) placed.push({ widget, rect: clampRect(widget.wide, 'wide') })
    else pending.push(widget)
  }
  for (const widget of pending) placed.push({ widget, rect: placeNewOnWide(sizeOf(widget), placed) })
  // Keep list order.
  return widgets.flatMap(w => placed.filter(p => p.widget === w))
}

export function resolveLayout(widgets: readonly WidgetDef[], layout: LayoutName, o: ResolveOptions = {}): ResolvedLayout {
  const sizeOf = o.sizeOf ?? (w => defaultSize(w.type))
  const wide = wideOf(widgets, sizeOf)
  if (layout === 'wide') return { layout, custom: false, placed: wide }

  const custom = widgets.some(w => w.phone !== undefined)
  const wideRects = new Map(wide.map(p => [p.widget.id, p.rect]))
  if (!custom) {
    const derived = derivePhone(wide, widgets, o.phonePreferred)
    return { layout, custom, placed: widgets.flatMap(widget => { const r = derived[widget.id]; return isRect(r) ? [{ widget, rect: r }] : [] }) }
  }
  const placed: Placed[] = []
  const pending: WidgetDef[] = []
  for (const widget of widgets) {
    if (widget.phone === 'hide') continue
    if (isRect(widget.phone)) placed.push({ widget, rect: clampRect(widget.phone, 'phone') })
    else pending.push(widget)
  }
  for (const widget of pending) {
    const wr = wideRects.get(widget.id)
    if (!wr) continue // hidden on wide and no phone rect: nothing to size it from; stays hidden
    placed.push({ widget, rect: placeNewOnPhone(widget, wr, placed.map(p => p.rect)) })
  }
  return { layout, custom, placed: widgets.flatMap(w => placed.filter(p => p.widget === w)) }
}
