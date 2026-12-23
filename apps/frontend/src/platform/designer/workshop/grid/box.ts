// What the Box holds (free-table plan 5.1): things that are in the game but not on the table. Pure.
import type { GameDefinition, WidgetDef } from '../../../../engine/types'
import type { LayoutName } from '../../../../games/custom/widgets/grid'
import { setCount } from '../../tabs/PiecesTab'

export type BoxChip =
  /** A widget that is hidden in this layout. */
  | { key: string; kind: 'widget'; id: string; label: string; hint: string }
  /** A shared board, place or value that is off the table, or a per-player place nothing shows. */
  | { key: string; kind: 'thing'; type: 'board' | 'zone' | 'value'; of: string; label: string; hint: string }
  /** A kind of piece: it lives in a place, so it is selected, not placed. */
  | { key: string; kind: 'piece'; id: string; label: string; hint: string }

const layoutWord = (l: LayoutName): string => (l === 'wide' ? 'Desktop' : 'Phone')

/** The name a widget goes by on screen: its label, else its thing's label, else the plain word for its type. */
export function widgetName(def: GameDefinition, w: WidgetDef): string {
  if (typeof w.label === 'string' && w.label !== '') return w.label
  if (w.of !== undefined) {
    const t = w.type === 'board' ? (def.boards ?? []).find(b => b.id === w.of)
      : w.type === 'zone' ? def.zones.find(z => z.id === w.of)
      : w.type === 'value' ? def.vars.find(v => v.id === w.of)
      : undefined
    const label = (t as { label?: string } | undefined)?.label
    if (label) return label
    if (w.type === 'button') return w.of === '$undo' ? 'Undo' : w.of === '$endTurn' ? 'End turn' : (def.actions.find(a => a.id === w.of)?.label ?? w.of)
    return w.of
  }
  return TYPE_WORD[w.type] ?? w.type
}

const TYPE_WORD: Record<string, string> = {
  title: 'Title', turn: 'Turn', players: 'Players', me: 'You', log: 'Log', actions: 'Actions', clock: 'Clock', values: 'Scoreboard',
  text: 'Text', picture: 'Picture', tabs: 'Tabs', button: 'Button', board: 'Board', zone: 'Place', value: 'Value',
}

export function boxChips(def: GameDefinition, layout: LayoutName): BoxChip[] {
  const out: BoxChip[] = []
  const list = Array.isArray(def.table?.widgets) ? def.table.widgets : null
  const has = (type: string, of: string): boolean => (list ?? []).some(w => w.type === type && w.of === of)
  if (list) {
    for (const w of list) {
      if ((layout === 'wide' ? w.wide : w.phone) === 'hide') out.push({ key: `w:${w.id}`, kind: 'widget', id: w.id, label: widgetName(def, w), hint: `Hidden on ${layoutWord(layout)}. Put it back.` })
    }
  }
  for (const b of def.boards ?? []) {
    if (b.display === 'none' && !has('board', b.id)) out.push({ key: `b:${b.id}`, kind: 'thing', type: 'board', of: b.id, label: b.label ?? b.id, hint: 'Off the table. Put it back.' })
  }
  for (const z of def.zones) {
    if (has('zone', z.id)) continue
    if (z.scope === 'shared' ? z.display === 'none' : list !== null && !(list ?? []).some(w => (w.type === 'me' || w.type === 'players') && (w.show === undefined || w.show.includes(z.id)))) {
      out.push({ key: `z:${z.id}`, kind: 'thing', type: 'zone', of: z.id, label: z.label ?? z.id, hint: z.scope === 'shared' ? 'Off the table. Put it back.' : 'Nothing shows this yet. Put it on the table.' })
    }
  }
  for (const v of def.vars) {
    if (v.scope === 'shared' && v.display === 'none' && v.show !== false && !has('value', v.id)) out.push({ key: `v:${v.id}`, kind: 'thing', type: 'value', of: v.id, label: v.label ?? v.id, hint: 'Off the table. Put it back.' })
  }
  for (const c of def.components) out.push({ key: `p:${c.id}`, kind: 'piece', id: c.id, label: `${setCount(c)} ${c.id}`, hint: 'A kind of piece. Select it to edit its sheet.' })
  return out
}
