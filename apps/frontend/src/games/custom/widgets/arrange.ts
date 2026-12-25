// Arranging the table by hand (section 23): where everything lands when one widget is moved or resized. Pure.
import type { WidgetDef, WidgetRect } from '../../../engine/types'
import { clamp, columnsOf, isNormalLayer, MAX_HEIGHT, MAX_ROW, overlaps } from './grid'
import type { LayoutName } from './grid'
import type { Inventory } from './inventory'
import type { Placed } from './order'

/** What a designer arranges with: the table calls this with the whole list, every widget carrying its place in `layout`. */
export interface Arrange { onChange: (layout: LayoutName, widgets: WidgetDef[]) => void }

/**
 * The rectangles after `id` is put at `rect`: it is kept inside the grid. Whatever it lands on takes the place it left when
 * that is free (two neighbours swap), and otherwise moves straight down until it is clear, pushing what is under it in
 * turn. Nothing ever overlaps and nothing moves sideways.
 */
export function settle(placed: readonly Placed[], id: string, rect: WidgetRect, layout: LayoutName): Map<string, WidgetRect> {
  const cols = columnsOf(layout)
  const w = clamp(rect.w, 1, cols)
  const h = clamp(rect.h, 1, MAX_HEIGHT)
  const mine = { x: clamp(rect.x, 1, cols - w + 1), y: clamp(rect.y, 1, MAX_ROW[layout] - h + 1), w, h }
  const out = new Map(placed.map(p => [p.widget.id, p.rect]))
  out.set(id, mine)
  const moved = placed.find(p => p.widget.id === id)
  if (moved && !isNormalLayer(moved.widget)) return out
  const fixed = [mine]
  const rest = placed.filter(p => p.widget.id !== id && isNormalLayer(p.widget)).sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x)
  for (const p of rest) {
    let r = p.rect
    const up = moved && overlaps(mine, r) && moved.rect.y < r.y ? { ...r, y: moved.rect.y } : null
    if (up && !fixed.some(f => overlaps(f, up)) && !rest.some(q => q !== p && overlaps(q.rect, up))) r = up
    for (let hit = fixed.find(f => overlaps(f, r)); hit; hit = fixed.find(f => overlaps(f, r))) r = { ...r, y: hit.y + hit.h }
    fixed.push(r)
    out.set(p.widget.id, r)
  }
  return out
}

const TYPE_NAMES: Record<string, string> = {
  me: 'You', players: 'Other players', actions: 'Moves', log: 'Log', values: 'Shared values', turn: 'Turn', title: 'Title', clock: 'Clock', tabs: 'Tabs', text: 'Text', picture: 'Picture', button: 'Button',
}

/** What a widget is called while arranging: its own label, else the place or value it shows (with whose), else its kind. */
export function nameOf(w: WidgetDef, inv: Inventory, labels: ReadonlyMap<string, string>): string {
  if (typeof w.label === 'string' && w.label) return w.label
  const thing = w.of ? inv.boards.find(b => b.id === w.of)?.label ?? inv.zones.find(z => z.id === w.of)?.label ?? labels.get(w.of) ?? w.of : null
  if (!thing) return TYPE_NAMES[w.type] ?? w.type
  return w.seat === 'me' ? `${thing} (mine)` : w.seat === 'others' ? `${thing} (others')` : thing
}
