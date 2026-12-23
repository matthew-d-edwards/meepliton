// The palette's items and what dropping each one does (free-table plan 5.2). Pure: a definition in, a definition out.
// A game thing (board, place, value, pieces) is created and its widget is put on the table in the one edit, so one undo
// step takes both back. A table part (title, turn, log...) is only a widget.
import { deckMade, placeMade, thingMade, trackMade, withTotals, type MadeAnswer } from '../makeModel'
import type { GameDefinition, WidgetDef } from '../../../../engine/types'
import { namesIn } from '../blocks/movesOf'
import { neverDealt } from '../boardEdit/placing'
import * as C from '../commands'
import * as G from '../grid/gridModel'
import type { LayoutName } from '../grid/gridModel'
import type { Thing } from '../model'
import { defaultSize } from '../../../../games/custom/widgets/inventory'
import { buildPreset } from '../sheet/presets'
import { readSheet, writeSheet } from '../sheet/sheetModel'
import { FACE } from '../sentence/dice'
import { writeLabel } from '../sheet/faceModel'

export type PaletteGroup = 'Table' | 'Game'

export interface PaletteItem {
  id: string
  group: PaletteGroup
  /** One or two words. */
  label: string
  /** A short tooltip, never shown as text on the tile. */
  hint: string
  /** An outline icon (24 by 24, stroke only). */
  icon: string
}

export const PALETTE_ITEMS: readonly PaletteItem[] = [
  { id: 'title', group: 'Table', label: 'Title', hint: 'The name of the game.', icon: 'M5 6h14M12 6v12M9 18h6' },
  { id: 'turn', group: 'Table', label: 'Turn', hint: 'Whose turn it is, and the stage.', icon: 'M7 4l12 8-12 8z' },
  { id: 'players', group: 'Table', label: 'Players', hint: 'Everyone at the table.', icon: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 11a3 3 0 1 0 0-6M17 14c2.8.3 5 2.6 5 6' },
  { id: 'me', group: 'Table', label: 'You', hint: 'The viewer\u2019s own things.', icon: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 21c0-4 3-7 7-7s7 3 7 7' },
  { id: 'log', group: 'Table', label: 'Log', hint: 'What has happened.', icon: 'M5 5h14M5 10h14M5 15h9M5 20h12' },
  { id: 'actions', group: 'Table', label: 'Actions', hint: 'What the player can do now, questions and results.', icon: 'M3 6h18v5H3zM3 14h8v4H3z' },
  { id: 'clock', group: 'Table', label: 'Clock', hint: 'Timers.', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2' },
  { id: 'values', group: 'Table', label: 'Scoreboard', hint: 'Every shared value.', icon: 'M4 8h6v8H4zM14 8h6v8h-6z' },
  { id: 'button', group: 'Table', label: 'Button', hint: 'One action as a button.', icon: 'M3 8h18v8H3zM9 12h6' },
  { id: 'text', group: 'Table', label: 'Text', hint: 'A note on the table.', icon: 'M6 19l6-14 6 14M8.5 14h7' },
  { id: 'picture', group: 'Table', label: 'Picture', hint: 'A picture on the table.', icon: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M16 9h.01' },
  { id: 'tabs', group: 'Table', label: 'Tabs', hint: 'Several places or boards in one box, one tab each.', icon: 'M3 8V5h7v3M3 8h18v11H3z' },

  { id: 'board', group: 'Game', label: 'Board', hint: 'Spaces to move over. Pick its shape in the details.', icon: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18' },
  { id: 'track', group: 'Game', label: 'Track', hint: 'A path of spaces from start to finish.', icon: 'M2 9h5v6H2zM9.5 9h5v6h-5zM17 9h5v6h-5z' },
  { id: 'pile', group: 'Game', label: 'Pile', hint: 'A stack of pieces.', icon: 'M5 8h10v12H5zM9 4h10v12' },
  { id: 'hand', group: 'Game', label: 'Hand', hint: 'One for each player, seen only by its owner.', icon: 'M12 20L5 8M12 20l7-12M12 20V5' },
  { id: 'row', group: 'Game', label: 'Row', hint: 'A line of pieces everyone can see.', icon: 'M2 8h6v8H2zM9 8h6v8H9zM16 8h6v8h-6z' },
  { id: 'area', group: 'Game', label: 'Area', hint: 'A place for each player, seen by everyone.', icon: 'M3 5h18v14H3zM3 12h18' },
  { id: 'deck', group: 'Game', label: 'Deck', hint: 'A deck of 52 playing cards in a draw pile.', icon: 'M5 4h14v16H5zM12 8l3 4-3 4-3-4z' },
  { id: 'tokens', group: 'Game', label: 'Tokens', hint: 'A handful of identical tokens.', icon: 'M8 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM16 12a4 4 0 1 0 0 8 4 4 0 0 0 0-8z' },
  { id: 'dice', group: 'Game', label: 'Dice', hint: 'Dice to roll.', icon: 'M5 5h14v14H5zM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01' },
  { id: 'piece', group: 'Game', label: 'Pieces', hint: 'A new kind of piece to fill in.', icon: 'M12 3l7 9-7 9-7-9z' },
  { id: 'value', group: 'Game', label: 'Value', hint: 'A number everyone shares, such as the round.', icon: 'M9 4L7 20M17 4l-2 16M4 9h16M3 15h16' },
]

export const itemById = (id: string): PaletteItem | undefined => PALETTE_ITEMS.find(i => i.id === id)

export interface AddOk {
  ok: true
  def: GameDefinition
  message: string
  /** The widget to select on the canvas. */
  widgetId: string
  /** The thing to open in the details drawer (game things only). */
  select?: Thing
  pushed: string[]
}
export interface AddErr { ok: false; message: string }
export type AddResult = AddOk | AddErr

export interface AddWhere {
  layout?: LayoutName
  /** The cell dropped on. Absent = the first free spot. */
  at?: { x: number; y: number }
  /** A button: what it does (a move, or take back / end turn). */
  of?: string
  fresh?: boolean // new even when an unused one like it is there
}

type Spec = Omit<WidgetDef, 'id' | 'wide' | 'phone' | 'when'>

/** The widget a table part makes. Null when the game has nothing for it to point at. */
function tableSpec(id: string, of?: string): Spec | null {
  switch (id) {
    case 'title': case 'turn': case 'players': case 'me': case 'log': case 'actions': case 'clock': case 'values': case 'text': case 'picture':
      return { type: id }
    case 'button': return { type: 'button', of: of ?? '$undo' }
    default: return null
  }
}

/** Dice: a blank piece with the dice sheet, one die, and a face that shows what was rolled. */
function addDice(def: GameDefinition): C.CmdResult {
  const made = C.addPiece(def, 'dice')
  const sel = made.select
  if (!sel) return made
  const res = buildPreset('dice', { n: 1 })
  let d: GameDefinition = { ...made.def, components: made.def.components.map(c => (c.id === sel.id ? { ...writeSheet(c, res.model), vars: [{ id: FACE, initial: 0 }] } : c)) }
  if (res.face) d = writeLabel(d, sel.id, res.face.shows, [])
  return { ...made, def: d, message: 'Added a die.' }
}

function thingCmd(def: GameDefinition, id: string): C.CmdResult | null {
  switch (id) {
    case 'board': return C.addPlace(def, 'grid')
    case 'track': return C.addPlace(def, 'track')
    case 'pile': return C.addPlace(def, 'pile')
    case 'hand': return C.addPlace(def, 'hand')
    case 'row': return C.addPlace(def, 'row')
    case 'area': return C.addPlace(def, 'tableau')
    case 'deck': return C.addPiece(def, 'cards')
    case 'tokens': return C.addPiece(def, 'tokens')
    case 'dice': return addDice(def)
    case 'piece': return C.addPiece(def, 'blank')
    case 'value': return C.addValue(def, 'shared')
    default: return null
  }
}

/** Key order is not part of how a thing looks (a saved game comes back with its keys re-ordered). */
const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canon(x)])) : v
const look = (x: object): string => {
  const props = (x as { props?: Record<string, unknown> }).props
  const rest = props ? Object.fromEntries(Object.entries(props).filter(([k]) => k !== 'kind')) : undefined
  return JSON.stringify(canon({ ...x, id: undefined, label: undefined, zone: undefined, ...(props ? { props: Object.keys(rest ?? {}).length > 0 ? rest : undefined } : {}) }))
}

/** What a tile would add, when the game already has one just like it that nothing uses (no rule, move or start step names it, nothing starts in it). */
function untouched(before: GameDefinition, after: GameDefinition, itemId: string): { thing: Thing; widgetId: string } | null {
  const widgetOf = (type: string, of: string): string => (before.table?.widgets ?? []).find(w => w.type === type && w.of === of)?.id ?? ''
  if (itemId === 'deck') {
    const c = before.components.find(x => x.product !== undefined && neverDealt(before).includes(x.zone))
    return c ? { thing: { kind: 'piece', id: c.id }, widgetId: widgetOf('zone', c.zone) } : null
  }
  const used = namesIn([before.setup, before.actions, before.rules, before.procedures, before.functions, before.phases, before.builder])
  const free = (id: string): boolean => !used.has(id) && !before.components.some(c => c.zone === id)
  const c = fresh(after.components, before.components)[0]
  if (c) { const e = before.components.find(x => free(x.id) && look(x) === look(c)); return e ? { thing: { kind: 'piece', id: e.id }, widgetId: '' } : null }
  const z = fresh(after.zones, before.zones)[0]
  if (z) { const e = before.zones.find(x => free(x.id) && look(x) === look(z)); return e ? { thing: { kind: 'place', id: e.id }, widgetId: widgetOf('zone', e.id) } : null }
  const b = fresh(after.boards, before.boards)[0]
  if (b) { const e = (before.boards ?? []).find(x => free(x.id) && look(x) === look(b)); return e ? { thing: { kind: 'board', id: e.id }, widgetId: widgetOf('board', e.id) } : null }
  const v = fresh(after.vars, before.vars)[0]
  if (v) { const e = before.vars.find(x => free(x.id) && look(x) === look(v)); return e ? { thing: { kind: 'value', id: e.id }, widgetId: widgetOf('value', e.id) } : null }
  return null
}

/** Table parts there is one of. */
export const SINGLE: readonly string[] = ['title', 'turn', 'players', 'me', 'log', 'actions', 'clock', 'values']

const idsOf = (l: readonly { id: string }[] | undefined): Set<string> => new Set((l ?? []).map(x => x.id))
const fresh = <T extends { id: string }>(after: readonly T[] | undefined, before: readonly T[] | undefined): T[] => {
  const known = idsOf(before)
  return (after ?? []).filter(x => !known.has(x.id))
}

/**
 * Tabs: one box with a tab for each shared place or board. It takes the ones nothing shows yet; when there are fewer than
 * two of those it takes the ones already on the table (their own widgets go, so nothing is drawn twice). One undo step.
 */
function addTabs(d: GameDefinition, where: AddWhere): AddResult {
  const layout = where.layout ?? 'wide'
  const widgets = d.table?.widgets ?? []
  const shown = (x: { display?: string }): boolean => x.display !== 'none'
  const tabbed = new Set(widgets.filter(w => w.type === 'tabs').flatMap(w => w.show ?? []))
  const things = [
    ...(d.boards ?? []).filter(shown).map(b => ({ type: 'board' as const, id: b.id })),
    ...d.zones.filter(z => z.scope === 'shared' && shown(z)).map(z => ({ type: 'zone' as const, id: z.id })),
  ].filter(t => !tabbed.has(t.id))
  const widgetOf = (t: { type: string; id: string }): WidgetDef | undefined => widgets.find(w => w.type === t.type && w.of === t.id)
  const loose = things.filter(t => widgetOf(t) === undefined)
  const members = loose.length >= 2 ? loose : things
  if (members.length < 2) return { ok: false, message: 'Tabs need two places or boards. Add them first.' }
  let out = d
  let at = where.at
  for (const m of members) {
    const w = widgetOf(m)
    if (!w) continue
    const rect = layout === 'wide' ? w.wide : w.phone
    if (at === undefined && layout === 'wide' && typeof rect === 'object') at = { x: rect.x, y: rect.y }
    const r = G.deleteWidget(out, w.id)
    if (r.ok) out = r.def
  }
  const r = G.addWidget(out, { type: 'tabs', show: members.map(m => m.id) }, { layout, ...(at ? { at } : {}) })
  if (!r.ok) return { ok: false, message: r.message }
  return { ok: true, def: r.def, message: 'Added Tabs.', widgetId: r.id ?? '', pushed: r.pushed }
}

/**
 * Put an item on the table. The first edit on a game that has no `table.widgets` writes the derived list first (plan 6.4),
 * so the thing being added does not arrive twice. A game thing that is already on the table is selected, not added again.
 */
export function addItem(def: GameDefinition, itemId: string, where: AddWhere = {}): AddResult {
  const item = itemById(itemId)
  if (!item) return { ok: false, message: 'That is not something to add.' }
  const layout = where.layout ?? 'wide'
  let d = def
  if (!Array.isArray(d.table?.widgets)) {
    const m = G.materialise(d)
    if (m.ok) d = m.def
  }
  const first = (spec: Spec, base: GameDefinition, at?: { x: number; y: number }): G.GridResult => G.addWidget(base, spec, { layout, ...(at ? { at } : {}) })

  if (item.group === 'Table') {
    // A table part that is already there is selected, not added twice (one that is hidden in this layout comes back).
    const twin = SINGLE.includes(itemId) ? (d.table?.widgets ?? []).find(w => w.type === itemId) : undefined
    if (twin) {
      if (G.layoutOf(d, layout).some(p => p.widget.id === twin.id)) return { ok: true, def, message: `${item.label} is already on the table.`, widgetId: twin.id, pushed: [] }
      const back = G.setVisible(d, twin.id, layout, true)
      return back.ok ? { ok: true, def: back.def, message: `${item.label} is back on the table.`, widgetId: twin.id, pushed: [] } : { ok: false, message: back.message }
    }
    if (itemId === 'tabs') return addTabs(d, where)
    const spec = tableSpec(itemId, where.of)
    if (!spec) return { ok: false, message: 'That does not fit the game yet.' }
    const r = first(spec, d, where.at)
    if (!r.ok) return { ok: false, message: r.message }
    return { ok: true, def: r.def, message: `Added ${item.label}.`, widgetId: r.id ?? '', pushed: r.pushed }
  }

  const made = thingCmd(d, itemId)
  if (!made) return { ok: false, message: 'That is not something to add.' }
  // One of these already there and nothing done to it yet: it is selected, not added again.
  const same = where.fresh ? null : untouched(d, made.def, itemId)
  if (same) return { ok: true, def, message: `${item.label} is already there.`, widgetId: same.widgetId, select: same.thing, pushed: [] }
  let out = made.def
  const specs: Spec[] = [
    ...fresh(out.boards, d.boards).map((b): Spec => ({ type: 'board', of: b.id })),
    // A place each player has shows in each player's own panel; only a shared place gets a box.
    ...fresh(out.zones, d.zones).filter(z => z.scope === 'shared').map((z): Spec => ({ type: 'zone', of: z.id })),
    ...fresh(out.vars, d.vars).map((v): Spec => ({ type: 'value', of: v.id })),
  ]
  let widgetId = ''
  let pushed: string[] = []
  let at = where.at
  for (const spec of specs) {
    const r = first(spec, out, at)
    if (!r.ok) {
      if (r.reason === 'already' && r.id) { widgetId = widgetId || r.id; continue }
      return { ok: false, message: r.message }
    }
    out = r.def
    widgetId = widgetId || (r.id ?? '')
    pushed = [...pushed, ...r.pushed]
    at = undefined
  }
  if (!widgetId) {
    // Nothing new needed a spot (a second deck of cards goes into the first deck): select the place it went to.
    const zone = made.select?.kind === 'piece' ? out.components.find(c => c.id === made.select?.id)?.zone : undefined
    const w = zone ? (out.table?.widgets ?? []).find(x => x.type === 'zone' && x.of === zone) : undefined
    widgetId = w?.id ?? ''
  }
  return { ok: true, def: G.growPanels(out), message: made.message, widgetId, ...(made.select ? { select: made.select } : {}), pushed }
}

const cardsIn = (d: GameDefinition, id: string): number => { const c = d.components.find(x => x.id === id); const m = c && readSheet(c); return m ? m.rows.reduce((n, r) => n + (r.count ?? m.count), 0) : 0 }

/** A tile with its answers, and what is written beside the thing itself: said in the prompt before Yes, and in the message after. */
export function buildItem(d: GameDefinition, itemId: string, where: AddWhere, answer?: MadeAnswer): { ok: false; message: string } | { ok: true; def: GameDefinition; message: string; also: string[]; made: AddOk } {
  const r = addItem(d, itemId, { ...where, fresh: answer?.kind === 'thing' })
  if (!r.ok) return r
  let out = r.def
  let pid = r.select?.id ?? ''
  let extra: string[] = []
  if (answer?.kind === 'thing' && r.select) {
    const m = thingMade(out, r.select.kind, pid, answer.a)
    out = m.def; pid = m.id; extra = m.also; r.select = { ...r.select, id: m.id }
  }
  if (answer?.kind === 'deck' && r.select?.kind === 'piece') out = deckMade(out, pid, answer.a).def
  if (answer?.kind === 'place' && r.select?.kind === 'place') out = placeMade(out, pid, answer.a)
  if (answer?.kind === 'track' && r.select?.kind === 'board') out = trackMade(out, pid, answer.a)
  // Every place the numbered pieces can reach shows its total.
  const t = withTotals(out)
  const zone = answer?.kind === 'place' ? t.def.zones.find(z => z.id === pid) : undefined
  const message = zone ? `Added ${zone.label || zone.id}.` : answer?.kind === 'thing' && answer.a.name.trim() ? `Added ${answer.a.name.trim()}.` : answer?.kind === 'deck' ? `Added ${cardsIn(t.def, pid)} cards.` : r.message
  const shuffled = answer?.kind === 'deck' && JSON.stringify(t.def.setup) !== JSON.stringify(d.setup) ? ['Shuffled at the start'] : []
  return { ok: true, def: t.def, message, also: [...extra, ...shuffled, ...t.added], made: r }
}

/** The same edit as a command, for the command palette (the thing it adds is selected afterwards). */
export function addCmd(itemId: string, where: AddWhere = {}, answer?: MadeAnswer): C.Cmd {
  return d => {
    const r = buildItem(d, itemId, where, answer)
    return r.ok ? { def: r.def, message: r.also.length > 0 ? `${r.message} \u00B7 Also: ${r.also.join(' \u00B7 ')}` : r.message, ...(r.made.select ? { select: r.made.select } : {}) } : null
  }
}

/** How much room an item takes when it lands (for the dashed "Here" shown while dragging). */
export function ghostSize(itemId: string): { w: number; h: number } {
  switch (itemId) {
    case 'board': case 'track': return defaultSize('board', { aspect: 1 })
    case 'pile': case 'deck': case 'tokens': case 'dice': case 'piece': return defaultSize('zone', { zoneLayout: 'pile' })
    case 'hand': return defaultSize('zone', { zoneLayout: 'fan' })
    case 'row': case 'area': return defaultSize('zone', { zoneLayout: 'row' })
    default: return defaultSize(itemId)
  }
}
