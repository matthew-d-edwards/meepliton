// Plan 3.1 and 6: the widget catalogue (types, default sizes, what each replaces) and the inventory the derivation reads.
// The inventory is built from a view or from a definition and gives the same layout either way. Pure.
import type {
  CustomView, DisplayMode, GameDefinition, TableDef, TableView, WidgetDef, WidgetFit, WidgetType, ZoneLayout,
} from '../../../engine/types'
import { clamp } from './grid'

export const WIDGET_TYPES: readonly WidgetType[] = [
  'board', 'zone', 'tabs', 'me', 'players', 'value', 'values', 'turn', 'title', 'clock', 'log', 'actions', 'button', 'text', 'picture',
]

/** Default `fit` by type (plan 3.1). */
export const DEFAULT_FIT: Readonly<Record<WidgetType, WidgetFit>> = {
  board: 'fit', zone: 'scroll', tabs: 'scroll', me: 'scroll', players: 'scroll', value: 'fit', values: 'fit', turn: 'fit',
  title: 'fit', clock: 'fit', log: 'scroll', actions: 'scroll', button: 'fit', text: 'scroll', picture: 'fit',
}

/** The fit a widget has: its own, else its type's default (an unknown type scrolls). */
export const fitOf = (w: Pick<WidgetDef, 'type' | 'fit'>): WidgetFit => w.fit ?? (DEFAULT_FIT as Readonly<Record<string, WidgetFit>>)[w.type] ?? 'scroll'

/** Which part the table draws today each widget type replaces (plan 2.1). A zone or board widget replaces a layout area. */
export const REPLACES: Readonly<Record<WidgetType, readonly string[]>> = {
  board: ['shared board area (TableLayout items)'],
  zone: ['shared zone area (TableLayout items)', 'per-player zone inside MyArea / OpponentPanel'],
  tabs: ['GroupBlock (table.group)'],
  me: ['MyArea (PlayerPanels, PlayerBody)'],
  players: ['OpponentPanel list (PlayerPanels)'],
  value: ['one chip of the shared values (GameHeader)', 'one player value'],
  values: ['shared values chips (GameHeader)'],
  turn: ['turn line, phase pill, status line (GameHeader)', 'RoundStatus'],
  title: ['game title (GameHeader)'],
  clock: ['Clocks'],
  log: ['LogPanel'],
  actions: ['ActionBar', 'InputForm', 'PromptPanel', 'TurnControls (Undo, End turn)', 'waiting lines', 'GameOverPanel'],
  button: ['one action button, Undo or End turn'],
  text: ['nothing (new)'],
  picture: ['nothing (new)'],
}

export interface SizeOptions {
  /** Width ÷ height of the board (boards). */
  aspect?: number
  /** Zones: shape of the thing, and how it is drawn. */
  zoneLayout?: ZoneLayout
  display?: DisplayMode
}

/** Plan 6.1 heights: board clamp(round(w ÷ aspect), 3, 24) (a wide strip of a board stays a strip); zone pieces 5, count 2; tabs 8; me 7; players 10; log 8; actions 4; 2 for the rest. */
export function heightFor(type: string, w: number, o: SizeOptions = {}): number {
  switch (type) {
    case 'board': return clamp(Math.round(w / safeAspect(o.aspect)), MIN_BOARD_ROWS, 24)
    case 'zone': return o.display === 'count' ? 2 : 5
    case 'tabs': return 8
    case 'me': return 7
    case 'players': return 10
    case 'log': return 8
    case 'actions': return 4
    case 'picture': return 6
    case 'text': return 2
    default: return 2 // title, turn, values, value, clock, button
  }
}

/** Plan 3.1 default wide size. */
export function defaultSize(type: string, o: SizeOptions = {}): { w: number; h: number } {
  let w: number
  switch (type) {
    case 'board': w = 14; break
    case 'zone': w = o.display === 'count' ? 4 : o.zoneLayout === 'row' ? 12 : o.zoneLayout === 'fan' ? 16 : 4; break
    case 'tabs': w = 12; break
    case 'me': w = 14; break
    case 'players': w = 8; break
    case 'value': case 'clock': case 'button': w = 4; break
    case 'values': case 'turn': w = 12; break
    case 'title': w = 8; break
    case 'log': w = 8; break
    case 'actions': w = 14; break
    case 'text': case 'picture': w = 6; break
    default: w = 6 // an unknown type: draws nothing, any size will do
  }
  return { w, h: heightFor(type, w, o) }
}

/** A board is never shorter than this (a 3:1 strip at 8 wide is 3 rows, not 8). */
export const MIN_BOARD_ROWS = 3

const safeAspect = (a: number | undefined): number => (typeof a === 'number' && Number.isFinite(a) && a > 0 ? a : 1)

// ── The inventory ────────────────────────────────────────────────────────────

export interface InvBoard { id: string; label: string; aspect: number; display: DisplayMode }
export interface InvZone { id: string; label: string; layout: ZoneLayout; display: DisplayMode }

/** A zone that is a heap of cards or pieces (a deck, a discard): about one card wide, not a slab. Rows and fans stay wide. */
export const isPileLike = (z: Pick<InvZone, 'layout' | 'display'>): boolean => z.layout === 'pile' && z.display !== 'count'

export interface Inventory {
  /** In definition order. Boards with `display: none` are left out. */
  boards: InvBoard[]
  /** Shared zones in definition order; `display: none` left out. */
  zones: InvZone[]
  /** Ids of the per-player zones (shown inside `me` and `players`). */
  playerZones: string[]
  /** Ids of the shown per-player vars. */
  playerVars: string[]
  /** Ids of the shown shared vars. */
  globals: string[]
  timers: boolean
  prompts: boolean
  undo: boolean
  endTurn: boolean
  maxPlayers: number
  /** The section 18 table, normalised as the view carries it. Null = no `table` at all (case A). */
  table: TableView | null
}

/** A definition's section 18 `table` as the projection would send it (plan 6.1 case B input). Null when there is none. */
export function tableViewOf(t: TableDef | undefined | null): TableView | null {
  if (!t) return null
  const hasOld = Array.isArray(t.areas) || Array.isArray(t.phone) || Array.isArray(t.playerPanel) || Array.isArray(t.group)
  if (!hasOld) return null
  return {
    areas: (t.areas ?? []).map(a => ({ show: a.show, col: a.col, row: a.row, w: a.w ?? 12, h: a.h ?? 1 })),
    phone: t.phone ?? null,
    playerPanel: t.playerPanel ?? null,
    groups: (t.group ?? []).map(g => ({ id: g.id, label: g.label, show: g.show, tabs: g.tabs === true })),
  }
}

const mode = (d: DisplayMode | undefined): DisplayMode => d ?? 'pieces'

/**
 * A view only shows a clock while one is running, which is no basis for a layout (the clock would appear and vanish as
 * the game goes on). So the view alone never adds a clock: pass `timers` (from the definition, via
 * inventoryFromDefinition, or latched true by the caller for the life of the room once any timer was ever seen, see
 * `timersSeen`) to give the game its clock widget.
 */
export function inventoryFromView(view: CustomView, timers = false): Inventory {
  const seen = new Set<string>()
  const zones: InvZone[] = []
  const playerZones: string[] = []
  for (const z of view.zones) {
    if (z.owner !== null) { if (!playerZones.includes(z.id)) playerZones.push(z.id); continue }
    if (seen.has(z.id) || mode(z.display) === 'none') continue
    seen.add(z.id)
    zones.push({ id: z.id, label: z.label, layout: z.layout, display: mode(z.display) })
  }
  const me = view.players[0]
  return {
    boards: view.boards.filter((b, i) => mode(b.display) !== 'none' && view.boards.findIndex(x => x.id === b.id) === i).map(b => ({ id: b.id, label: b.label, aspect: b.aspect, display: mode(b.display) })),
    zones,
    playerZones,
    playerVars: (me?.vars ?? []).filter(v => v.display !== 'none').map(v => v.id),
    globals: view.globals.filter(v => v.display !== 'none').map(v => v.id),
    timers,
    prompts: view.prompts !== undefined,
    undo: view.undo !== undefined && view.undo !== null,
    endTurn: view.legalActions.some(a => a.type === '$endTurn'),
    maxPlayers: view.players.length,
    table: view.table ?? null,
  }
}

/** The latch for a caller that has only views: true once any view of this room has carried a running timer. */
export const timersSeen = (before: boolean, view: Pick<CustomView, 'timers' | 'phaseDueAt'>): boolean =>
  before || (view.timers?.length ?? 0) > 0 || !!view.phaseDueAt

export function inventoryFromDefinition(def: GameDefinition): Inventory {
  const boards: InvBoard[] = (def.boards ?? []).filter(b => mode(b.display) !== 'none').map(b => ({
    id: b.id,
    label: b.label ?? b.id,
    aspect: b.aspect ?? (b.generate && b.generate.kind !== 'track' && b.generate.rows > 0 ? b.generate.cols / b.generate.rows : 1.5),
    display: mode(b.display),
  }))
  const zones: InvZone[] = (def.zones ?? []).filter(z => z.scope === 'shared' && mode(z.display) !== 'none')
    .map(z => ({ id: z.id, label: z.label ?? z.id, layout: z.layout ?? 'pile', display: mode(z.display) }))
  const shown = (v: { show?: boolean; display?: string; visibility?: string }) => v.show !== false && v.display !== 'none' && v.visibility !== 'hidden'
  return {
    boards,
    zones,
    playerZones: (def.zones ?? []).filter(z => z.scope === 'player').map(z => z.id),
    playerVars: (def.vars ?? []).filter(v => v.scope === 'player' && shown(v)).map(v => v.id),
    globals: (def.vars ?? []).filter(v => v.scope === 'shared' && shown(v)).map(v => v.id),
    timers: (def.phases ?? []).some(p => p.timeLimit !== undefined) || (def.rules ?? []).some(r => r.on === 'timer'),
    prompts: (def.prompts ?? []).length > 0,
    undo: def.meta?.undo !== undefined && def.meta?.undo !== 'none',
    endTurn: (def.phases ?? []).some(p => p.endTurn !== undefined),
    maxPlayers: def.meta.maxPlayers,
    table: tableViewOf(def.table),
  }
}
