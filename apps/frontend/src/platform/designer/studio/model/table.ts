// The table's arrangement (format reference, section 23): what the Table view writes into `table.widgets`.
import type { GameDefinition, WidgetDef, WidgetRect } from '../../../../engine/types'
import { deriveWidgets } from '../../../../games/custom/widgets/derive'
import { inventoryFromDefinition } from '../../../../games/custom/widgets/inventory'
import type { Def } from './objects'

export type Screen = 'wide' | 'phone'
const COLS = { wide: 24, phone: 8 } as const

/** The written arrangement; none while the table arranges itself. */
export const written = (def: Def): WidgetDef[] | undefined => def.table?.widgets
const withWidgets = (def: Def, widgets: WidgetDef[]): Def => ({ ...def, table: { ...def.table, widgets } })
const isRect = (p: unknown): p is WidgetRect => typeof p === 'object' && p !== null
const under = (widgets: readonly WidgetDef[], screen: Screen): number => Math.max(0, ...widgets.map(w => (isRect(w[screen]) ? w[screen].y + w[screen].h - 1 : 0))) + 1

/**
 * The table reported where everything is on one screen after a widget was moved, resized or hidden. The first time, what
 * the table drew by itself becomes the written arrangement; after that only the places on that screen change.
 */
export function arranged(def: Def, screen: Screen, reported: readonly WidgetDef[]): Def {
  const own = written(def)
  return withWidgets(def, reported.map(r => {
    const mine = own?.find(w => w.id === r.id)
    return mine ? { ...mine, [screen]: r[screen] } : { ...r, id: r.id.replace(/[^A-Za-z0-9_-]/g, '-') }
  }))
}

/** Back to the automatic arrangement: on the wide screen all of it, on the phone only the phone's own places. */
export function automatic(def: Def, screen: Screen): Def {
  const own = written(def)
  if (!own) return def
  if (screen === 'phone') return withWidgets(def, own.map(({ phone: _, ...w }) => w))
  const { widgets: _, ...rest } = def.table!
  const { table: __, ...bare } = def
  return Object.keys(rest).length ? { ...bare, table: rest } as Def : bare as Def
}

/** True when this screen has an arrangement of its own to give up. */
export const isArranged = (def: Def, screen: Screen): boolean => (screen === 'wide' ? !!written(def) : !!written(def)?.some(w => w.phone !== undefined))

export const hiddenOn = (def: Def, screen: Screen): WidgetDef[] => (written(def) ?? []).filter(w => w[screen] === 'hide')

/** Puts a hidden widget back, under everything else. */
export function shown(def: Def, screen: Screen, id: string): Def {
  const own = written(def) ?? []
  return withWidgets(def, own.map(w => (w.id === id ? { ...w, [screen]: { x: 1, y: under(own, screen), w: Math.min(8, COLS[screen]), h: 3 } } : w)))
}

/** Places each player has that the other players' copies of are not yet on the table by themselves. */
export function othersToAdd(def: Def): { id: string; name: string }[] {
  const own = written(def) ?? []
  return def.zones.filter(z => z.scope === 'player' && !own.some(w => w.type === 'zone' && w.of === z.id && (w.seat === 'others' || w.seat === 'all')))
    .map(z => ({ id: z.id, name: z.label ?? z.id }))
}

/** The other players' copies of a place, as one widget of its own (they leave the seats). */
export function addOthers(def: Def, place: string): Def {
  const own = written(def) ?? deriveWidgets(inventoryFromDefinition(def as unknown as GameDefinition))
  let id = `${place}-others`
  while (own.some(w => w.id === id)) id += '-'
  return withWidgets(def, [...own, { id, type: 'zone', of: place, seat: 'others', wide: { x: 1, y: under(own, 'wide'), w: 12, h: 3 } }])
}
