import { useMemo, useRef } from 'react'
import type { CustomView, WidgetDef } from '../../../engine/types'
import { deriveTable } from './derive'
import { defaultSize, inventoryFromView, timersSeen } from './inventory'
import type { Inventory } from './inventory'
import type { LiveWidget } from './context'

/** The same value (by content) as last time, so a new view that changes nothing here changes nothing on screen. */
function useStableJson<T>(value: T): T {
  const ref = useRef<{ key: string; value: T } | null>(null)
  const key = JSON.stringify(value)
  if (!ref.current || ref.current.key !== key) ref.current = { key, value }
  return ref.current.value
}

export interface TableWidgets {
  widgets: LiveWidget[]
  /** Old section 18 phone order, as widget ids, while the phone layout is derived. */
  phonePreferred: string[] | undefined
  sizeOf: (w: WidgetDef) => { w: number; h: number }
  inventory: Inventory
  /** True when no `table.widgets` was written: the table is derived and hugs its content (plan 4.6). */
  derived?: boolean
}

/**
 * What the table draws: the view's `table.widgets` when it has any, else a layout derived from the view (plan 6.1).
 * The clock is latched: once a timer has been seen in this room the clock widget stays, so a running timer never
 * reshuffles the table mid-game.
 */
export function useWidgets(view: CustomView): TableWidgets {
  const seen = useRef(false)
  seen.current = timersSeen(seen.current, view)
  const inventory = useStableJson(inventoryFromView(view, seen.current))
  const written = useStableJson(view.table?.widgets)
  return useMemo(() => {
    const sizeOf = (w: WidgetDef) => {
      const board = inventory.boards.find(b => b.id === w.of)
      const zone = inventory.zones.find(z => z.id === w.of)
      return defaultSize(w.type, { aspect: board?.aspect, zoneLayout: zone?.layout, display: (board ?? zone)?.display })
    }
    if (written) {
      return { widgets: written.map(({ image, ...rest }): LiveWidget => ({ ...rest, imageRef: image })), phonePreferred: undefined, sizeOf, inventory, derived: false }
    }
    const d = deriveTable(inventory)
    return { widgets: d.widgets, phonePreferred: d.phonePreferred, sizeOf, inventory, derived: true }
  }, [inventory, written])
}
