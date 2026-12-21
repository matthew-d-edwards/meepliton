// The Workshop's pure grid model (free-table plan steps 5.2-5.4, 5.7, 6.3, 6.4; contract section 23).
// Every function takes a definition and returns a new one, or an error value. Nothing is mutated, so each successful
// call is one undoable edit (restore the previous definition object). Only `table.widgets` changes, except where an
// operation is defined to change a thing (takeOff, setCount, deleteWithThing, addWidget bringing a thing back).
import type { BoardDef, DisplayMode, GameDefinition, TableDef, WidgetDef, WidgetRect, WidgetSeat } from '../../../../engine/types'
import {
  bottomOf, byReading, clampRect, columnsOf, inGrid, isNormalLayer, isRect, MAX_ROW, MAX_WIDGETS, overlaps,
} from '../../../../games/custom/widgets/grid'
import type { LayoutName } from '../../../../games/custom/widgets/grid'
import { deriveTable } from '../../../../games/custom/widgets/derive'
import { defaultSize, inventoryFromDefinition, WIDGET_TYPES } from '../../../../games/custom/widgets/inventory'
import { resolveLayout, placeNewOnWide } from '../../../../games/custom/widgets/layout'
import type { Placed } from '../../../../games/custom/widgets/order'
import { phoneSize, placeNewOnPhone } from '../../../../games/custom/widgets/phone'

export type { LayoutName }

// ── Results ──────────────────────────────────────────────────────────────────

export type GridReason =
  | 'unknown-widget' | 'unknown-thing' | 'limit' | 'no-room' | 'out-of-grid' | 'already' | 'invalid'
  | 'unchanged' | 'hidden' | 'unsupported'

export interface GridOk {
  ok: true
  def: GameDefinition
  /** A sentence for the live region and the history list. */
  message: string
  /** The widget the edit was about (select it afterwards); absent after a delete. */
  id?: string
  /** Widgets that were pushed down to make room, in the order they were settled. */
  pushed: string[]
}
export interface GridErr { ok: false; reason: GridReason; message: string; id?: string }
export type GridResult = GridOk | GridErr

const fail = (reason: GridReason, message: string, id?: string): GridErr => ({ ok: false, reason, message, ...(id !== undefined ? { id } : {}) })
const ok = (def: GameDefinition, message: string, id?: string, pushed: string[] = []): GridOk => ({ ok: true, def, message, ...(id !== undefined ? { id } : {}), pushed })

// ── Small helpers ────────────────────────────────────────────────────────────

const WIDGET_KEY_ORDER = ['id', 'type', 'of', 'seat', 'label', 'frame', 'fit', 'layer', 'wide', 'phone', 'show', 'status', 'text', 'image', 'alt', 'when']
const OLD_TABLE_KEYS = ['areas', 'group', 'phone', 'playerPanel']
const THING_TYPES: readonly string[] = ['board', 'zone', 'value']
const SPECIAL_ACTIONS = ['$undo', '$endTurn']

/** Contract 23.3 key order, so an edited widget is written the way the engine writes it. Unknown keys follow. */
function canon(w: WidgetDef): WidgetDef {
  const src = w as unknown as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of WIDGET_KEY_ORDER) if (src[k] !== undefined) out[k] = src[k]
  for (const k of Object.keys(src)) if (!(k in out) && src[k] !== undefined) out[k] = src[k]
  return out as unknown as WidgetDef
}

const nameOf = (w: WidgetDef): string => (typeof w.label === 'string' && w.label !== '' ? w.label : w.of ?? w.id)
const sameRect = (a: WidgetRect, b: WidgetRect): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
const find = (widgets: readonly WidgetDef[], id: string): WidgetDef | undefined => widgets.find(w => w.id === id)
const isCustomPhone = (widgets: readonly WidgetDef[]): boolean => widgets.some(w => w.phone !== undefined)
const layoutWord = (layout: LayoutName): string => (layout === 'wide' ? 'Desktop' : 'Phone')
const replaceWidget = (widgets: readonly WidgetDef[], next: WidgetDef): WidgetDef[] => widgets.map(w => (w.id === next.id ? next : w))
const setPlacement = (w: WidgetDef, layout: LayoutName, p: WidgetRect | 'hide'): WidgetDef =>
  canon(layout === 'wide' ? { ...w, wide: p } : { ...w, phone: p })

function slugId(base: string, taken: ReadonlySet<string>): string {
  const clean = base.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 36) || 'w'
  let id = clean
  for (let n = 2; taken.has(id); n++) id = `${clean}-${n}`
  return id
}

// What the widgets may refer to.
const thingExists = (def: GameDefinition, type: string, of: string): boolean => {
  switch (type) {
    case 'board': return (def.boards ?? []).some(b => b.id === of)
    case 'zone': return def.zones.some(z => z.id === of)
    case 'value': return def.vars.some(v => v.id === of)
    case 'button': return SPECIAL_ACTIONS.includes(of) || def.actions.some(a => a.id === of)
    default: return false
  }
}
const needsOf = (type: string): boolean => THING_TYPES.includes(type) || type === 'button'
const isPerPlayer = (def: GameDefinition, type: string, of: string | undefined): boolean =>
  of !== undefined && ((type === 'zone' && def.zones.some(z => z.id === of && z.scope === 'player')) || (type === 'board' && (def.boards ?? []).some(b => b.id === of && b.scope === 'player')) || (type === 'value' && def.vars.some(v => v.id === of && v.scope === 'player')))
/** A thing the Box can hold: shared, so `display: none` is its way of being off the table. */
const isSharedThing = (def: GameDefinition, w: WidgetDef): boolean =>
  w.of !== undefined && THING_TYPES.includes(w.type) && !isPerPlayer(def, w.type, w.of) && thingExists(def, w.type, w.of)

function showableIds(def: GameDefinition, type: string): Set<string> {
  const ids = new Set<string>()
  if (type === 'tabs') {
    for (const z of def.zones) if (z.scope === 'shared') ids.add(z.id)
    for (const b of def.boards ?? []) ids.add(b.id)
  } else if (type === 'me' || type === 'players') {
    for (const z of def.zones) if (z.scope === 'player') ids.add(z.id)
    for (const v of def.vars) if (v.scope === 'player') ids.add(v.id)
  } else if (type === 'values') {
    for (const v of def.vars) if (v.scope === 'shared') ids.add(v.id)
  }
  return ids
}

function boardAspect(b: BoardDef | undefined): number | undefined {
  if (!b) return undefined
  return b.aspect ?? (b.generate && b.generate.kind !== 'track' && b.generate.rows > 0 ? b.generate.cols / b.generate.rows : 1.5)
}

function sizeOfNew(def: GameDefinition, type: string, of: string | undefined): { w: number; h: number } {
  if (type === 'board') return defaultSize('board', { aspect: boardAspect((def.boards ?? []).find(b => b.id === of)) })
  if (type === 'zone') {
    const z = def.zones.find(x => x.id === of)
    return defaultSize('zone', { zoneLayout: z?.layout ?? 'pile', display: z?.display === 'count' ? 'count' : 'pieces' })
  }
  return defaultSize(type)
}

// ── The working list ─────────────────────────────────────────────────────────

interface Work {
  widgets: WidgetDef[]
  /** Old `table.phone` order, only while the list was just derived (feeds the derived phone layout). */
  preferred: string[]
  /** True when `table.widgets` did not exist: the first edit writes it (plan 6.4). */
  fresh: boolean
}

/** An expansion (`extends`) carries only what it adds, so some lists are missing; the grid code reads them as empty. */
const whole = (def: GameDefinition): GameDefinition =>
  (Array.isArray(def.zones) && Array.isArray(def.vars) && Array.isArray(def.actions) && Array.isArray(def.phases) ? def : { ...def, zones: def.zones ?? [], vars: def.vars ?? [], actions: def.actions ?? [], phases: def.phases ?? [] })

function open(original: GameDefinition): Work {
  const def = whole(original)
  const list = def.table?.widgets
  if (Array.isArray(list)) return { widgets: list, preferred: [], fresh: false }
  const d = deriveTable(inventoryFromDefinition(def))
  return { widgets: compactWide(def, d.widgets), preferred: d.phonePreferred, fresh: true }
}

/**
 * Rows a per-player zone takes inside the You and Players panels: a count is one line, a heap two rows, anything
 * else (a hand, a row) one row of cards. Measured against the played table at 1280 wide (a hand of cards is 3 rows).
 */
const zoneRows = (z: { display?: string; layout?: string }): number => (z.display === 'count' ? 1 : z.layout === 'pile' ? 2 : 3)
/** The name line (with its tag) and one line of values. */
const PANEL_HEAD = 1.5
/** The most opponents a Players panel is sized for; a bigger table scrolls inside it. */
const SIZED_OTHERS = 3
/** A usual table of a game that takes `min` to `max` players: halfway, rounded up (2 to 4 is three at the table). */
const usualSeats = (min: number, max: number): number => Math.ceil((min + max) / 2)
/** The log fills the lane beside a tall board, but is never taller than this. */
const LOG_MAX = 12
const LOG_MIN = 5

/** The rows the You panel and the Players panel need for what each player has (places and shown values). */
function panelSizes(def: GameDefinition): { mine: number; players: number } {
  const perPlayerZones = def.zones.filter(z => z.scope === 'player')
  // Shown values sit in chips, about three to a line.
  const shownVars = def.vars.filter(v => v.scope === 'player' && v.show !== false && v.display !== 'none').length
  const panelRows = Math.ceil(PANEL_HEAD + perPlayerZones.reduce((n, z) => n + zoneRows(z), 0) + 0.6 * Math.ceil(shownVars / 3))
  const others = Math.max(1, Math.min(usualSeats(def.meta.minPlayers, def.meta.maxPlayers), SIZED_OTHERS + 1) - 1)
  return { mine: Math.min(7, Math.max(2, panelRows)), players: Math.min(10, Math.max(2, Math.ceil(others / 2) * panelRows)) }
}

/** After a place or value each player has is added, the You and Players boxes grow to hold it (the ones below move down). */
export function growPanels(def: GameDefinition): GameDefinition {
  if (!Array.isArray(def.table?.widgets)) return def
  const need = panelSizes(def)
  let out = def
  for (const w of def.table?.widgets ?? []) {
    const want = w.type === 'me' ? need.mine : w.type === 'players' ? need.players : 0
    if (want === 0 || !isRect(w.wide) || w.wide.h >= want) continue
    const r = resize(out, w.id, 'wide', { ...w.wide, h: want })
    if (r.ok) out = r.def
  }
  return out
}

/**
 * The grid the designer is about to own, and the one the canvas shows before the first edit, must be tidy: the derived
 * heights are generous (a panel of one line gets several rows), so each box is cut to about what it holds, the wide layout
 * is packed upward again and the log, which grows as the game goes, fills the lane beside a tall board.
 * Only wide rects of normal-layer widgets change; the derivation itself is not touched. Pure and deterministic.
 */
export function compactWide(def: GameDefinition, widgets: WidgetDef[]): WidgetDef[] {
  const sizes = panelSizes(def)
  const heightOf = (w: WidgetDef, h: number): number => {
    switch (w.type) {
      case 'turn': return Math.min(h, 2)
      case 'actions': return Math.min(h, 3)
      case 'me': return Math.min(h, sizes.mine)
      case 'players': return Math.min(h, sizes.players)
      case 'log': return Math.min(h, LOG_MIN)
      default: return h
    }
  }
  const sized = widgets.map(w => (isRect(w.wide) && isNormalLayer(w) && w.wide.h !== heightOf(w, w.wide.h) ? canon({ ...w, wide: { ...w.wide, h: heightOf(w, w.wide.h) } }) : w))
  const items = sized.filter(w => isRect(w.wide) && isNormalLayer(w)).map(w => ({ id: w.id, rect: w.wide as WidgetRect })).sort(byReading)
  const settled: WidgetRect[] = []
  const next = new Map<string, WidgetRect>()
  for (const it of items) {
    const ys = [1, ...settled.map(r => bottomOf(r) + 1)].sort((a, b) => a - b)
    const y = ys.find(c => !settled.some(r => overlaps(r, { ...it.rect, y: c }))) ?? it.rect.y
    const r = { ...it.rect, y }
    settled.push(r)
    next.set(it.id, r)
  }
  // The log fills down to the bottom of whatever stands to its left (a board), when nothing sits under it.
  for (const it of items) {
    const w = sized.find(x => x.id === it.id)
    if (w?.type !== 'log') continue
    const r = next.get(it.id)!
    const left = [...next.entries()].filter(([id, o]) => id !== it.id && o.x + o.w <= r.x && o.y <= r.y && bottomOf(o) >= r.y)
    const target = Math.min(LOG_MAX, left.reduce((m, [, o]) => Math.max(m, bottomOf(o)), 0) - r.y + 1)
    if (target <= r.h) continue
    const grown = { ...r, h: target }
    if ([...next.entries()].some(([id, o]) => id !== it.id && overlaps(o, grown))) continue
    next.set(it.id, grown)
  }
  return sized.map(w => {
    const r = next.get(w.id)
    return r && isRect(w.wide) && (w.wide.y !== r.y || w.wide.h !== r.h) ? canon({ ...w, wide: r }) : w
  })
}

function write(def: GameDefinition, work: Work, widgets: WidgetDef[], patch: Partial<GameDefinition> = {}): GameDefinition {
  const kept = Object.entries(def.table ?? {}).filter(([k]) => !(work.fresh && OLD_TABLE_KEYS.includes(k)))
  const table = { ...Object.fromEntries(kept), widgets } as TableDef
  return { ...def, ...patch, table }
}

/** The turn line on a phone: a pill, the turn text and the status are three rows of a phone cell (the derivation leaves four). */
const PHONE_TURN_ROWS = 3

/**
 * The widgets drawn in a layout with their rects. The derived phone layout is tightened (the turn line is cut to what it
 * holds and everything under it moves up), so the grid shown on Phone and the one written at the first phone edit agree.
 */
export function resolveTidy(widgets: readonly WidgetDef[], layout: LayoutName, preferred: readonly string[]): Placed[] {
  const placed = resolveLayout(widgets, layout, { phonePreferred: preferred }).placed
  if (layout !== 'phone' || isCustomPhone(widgets)) return placed
  const order = [...placed].sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x)
  const moved = new Map<string, WidgetRect>()
  let bottom = 0
  let prev: { old: WidgetRect; now: WidgetRect } | null = null
  for (const p of order) {
    const h = p.widget.type === 'turn' ? Math.min(p.rect.h, PHONE_TURN_ROWS) : p.rect.h
    const pairs = prev !== null && p.rect.x === 5 && prev.old.x === 1 && prev.old.y === p.rect.y && prev.old.w === 4
    const now: WidgetRect = pairs && prev ? { ...p.rect, y: prev.now.y, h } : { ...p.rect, y: bottom + 1, h }
    moved.set(p.widget.id, now)
    bottom = Math.max(bottom, bottomOf(now))
    prev = { old: p.rect, now }
  }
  return placed.map(p => ({ ...p, rect: moved.get(p.widget.id) ?? p.rect }))
}

const rectsOf = (widgets: readonly WidgetDef[], layout: LayoutName, preferred: readonly string[]): Map<string, WidgetRect> =>
  new Map(resolveTidy(widgets, layout, preferred).map(p => [p.widget.id, p.rect]))

/** Write the rects that are new or changed; widgets that already had that exact rect are kept as they are. */
function applyRects(widgets: readonly WidgetDef[], layout: LayoutName, rects: ReadonlyMap<string, WidgetRect>): WidgetDef[] {
  return widgets.map(w => {
    const r = rects.get(w.id)
    if (!r) return w
    const cur = layout === 'wide' ? w.wide : w.phone
    return isRect(cur) && sameRect(cur, r) ? w : setPlacement(w, layout, r)
  })
}

/** Plan 3.1/6.4: the phone layout becomes custom on the first phone edit: every widget gets the rect it has now (or "hide"). */
function customisePhone(work: Work): WidgetDef[] {
  if (isCustomPhone(work.widgets) || work.widgets.length === 0) return work.widgets
  const derived = rectsOf(work.widgets, 'phone', work.preferred)
  return work.widgets.map(w => canon({ ...w, phone: derived.get(w.id) ?? 'hide' }))
}

/**
 * The push rule (plan 5.4). `mover` is now at `rect`; every normal widget it overlaps is pushed straight down, just
 * clear of what is in its way; a pushed widget pushes the ones below it in turn. Widgets are settled in reading order
 * (top edge, left edge, id), so the result is the same every time. Widgets only ever move down. Null when something
 * would end below the last row of the grid.
 */
function settle(mover: WidgetRect, others: readonly { id: string; rect: WidgetRect }[], layout: LayoutName): { rects: Map<string, WidgetRect>; pushed: string[] } | null {
  const sorted = [...others].sort(byReading)
  const settled: WidgetRect[] = [mover]
  const rects = new Map<string, WidgetRect>()
  const pushed: string[] = []
  for (const o of sorted) {
    let r = o.rect
    for (;;) {
      const hit = settled.find(s => overlaps(s, r))
      if (!hit) break
      r = { ...r, y: bottomOf(hit) + 1 }
      if (r.y > MAX_ROW[layout]) return null
    }
    if (r.y !== o.rect.y) { pushed.push(o.id); rects.set(o.id, r) }
    settled.push(r)
  }
  return { rects, pushed }
}

/** Put widget `id` at `target` in `layout` (phone first becomes custom), pushing normal widgets out of the way. */
function placeAt(def: GameDefinition, work: Work, id: string, layout: LayoutName, target: WidgetRect, verb: string): GridResult {
  let widgets = layout === 'phone' ? customisePhone(work) : work.widgets
  const w = find(widgets, id)
  if (!w) return fail('unknown-widget', 'That widget is not on the table.', id)
  if (!inGrid(target, layout)) return fail('out-of-grid', 'That does not fit on the table.', id)
  const rects = rectsOf(widgets, layout, work.preferred)
  const current = rects.get(id)
  if (!current) return fail('hidden', `${nameOf(w)} is off in ${layoutWord(layout)}.`, id)
  const next = new Map(rects)
  next.set(id, target)
  let pushed: string[] = []
  if (isNormalLayer(w)) {
    const others = widgets.filter(o => o.id !== id && isNormalLayer(o) && rects.has(o.id)).map(o => ({ id: o.id, rect: rects.get(o.id)! }))
    const s = settle(target, others, layout)
    if (!s) return fail('no-room', 'There is no room below to push things into.', id)
    for (const [k, v] of s.rects) next.set(k, v)
    pushed = s.pushed
  }
  if (sameRect(current, target) && pushed.length === 0 && (layout === 'wide' ? isRect(w.wide) : isRect(w.phone))) return fail('unchanged', 'Nothing changed.', id)
  widgets = applyRects(widgets, layout, next)
  const tail = pushed.length > 0 ? `, pushed ${pushed.map(p => nameOf(find(widgets, p)!)).join(', ')} down` : ''
  return ok(write(def, work, widgets), `${nameOf(w)}: ${verb} column ${target.x}, row ${target.y}, ${target.w} by ${target.h}${tail}.`, id, pushed)
}

// ── Materialise ──────────────────────────────────────────────────────────────

/** Plan 6.4: write the derived wide list (no phone keys) and drop `areas`, `group`, `phone`, `playerPanel`. */
export function materialise(def: GameDefinition): GridResult {
  if (Array.isArray(def.table?.widgets)) return fail('unchanged', 'The table already has widgets.')
  const work = open(def)
  return ok(write(def, work, work.widgets), 'Table arranged by hand.')
}

// ── Add ──────────────────────────────────────────────────────────────────────

export type AddSpec = Omit<WidgetDef, 'id' | 'wide' | 'phone' | 'when'> & { id?: string }
export interface AddOptions {
  /** The layout the designer is looking at. Default wide. */
  layout?: LayoutName
  /** The cell dropped on (top-left of the new widget). Absent = the first free spot. */
  at?: { x: number; y: number }
}

/**
 * Plan 5.2 and 6.3. A thing that already has a widget on the table (same type, `of` and seat) is not added twice:
 * the result is `already` and carries the existing widget's id, so the canvas can select it instead. A per-player
 * zone or value may have one widget per seat. A shared thing that is off the table (display none) comes back.
 */
export function addWidget(def: GameDefinition, spec: AddSpec, opts: AddOptions = {}): GridResult {
  const layout = opts.layout ?? 'wide'
  if (!(WIDGET_TYPES as readonly string[]).includes(spec.type)) return fail('invalid', `Unknown widget type ${spec.type}.`)
  const type = spec.type
  if (needsOf(type)) {
    if (spec.of === undefined || !thingExists(def, type, spec.of)) return fail('unknown-thing', 'That thing is not in the game.')
  } else if (spec.of !== undefined) return fail('invalid', `A ${type} widget does not point at anything.`)
  if (spec.id !== undefined && !/^[A-Za-z0-9_-]{1,40}$/.test(spec.id)) return fail('invalid', 'That is not a good id.')
  if (spec.show !== undefined && !spec.show.every(s => showableIds(def, type).has(s))) return fail('unknown-thing', 'Something in the list is not in the game.')
  if (spec.text !== undefined && spec.text.length > 1000) return fail('invalid', 'The text is too long.')

  const work = open(def)
  if (work.widgets.length >= MAX_WIDGETS) return fail('limit', `A table holds at most ${MAX_WIDGETS} widgets.`)
  const seat: WidgetSeat | undefined = spec.seat ?? (isPerPlayer(def, type, spec.of) ? 'me' : undefined)
  if ((spec.of !== undefined && THING_TYPES.includes(type)) || type === 'button') {
    const twin = work.widgets.find(w => w.type === type && w.of === spec.of && w.seat === seat)
    if (twin) return fail('already', `${nameOf(twin)} is already on the table.`, twin.id)
  }
  const id = spec.id !== undefined
    ? (work.widgets.some(w => w.id === spec.id) ? null : spec.id)
    : slugId(spec.of ?? type, new Set(work.widgets.map(w => w.id)))
  if (id === null) return fail('invalid', 'That id is already used.')

  const { id: _drop, ...rest } = spec
  void _drop
  const base: WidgetDef = canon({ ...rest, id, seat, ...(type === 'picture' && spec.layer === undefined ? { layer: 'back' as const } : {}) })
  const size = sizeOfNew(def, type, spec.of)

  // A shared thing that was off the table comes back.
  let patch: Partial<GameDefinition> = {}
  if (spec.of !== undefined && isSharedThing(def, base)) patch = showThing(def, type, spec.of)

  let widgets = work.widgets
  let pushed: string[] = []
  let widget = base
  if (layout === 'wide') {
    const placed = resolveLayout(widgets, 'wide').placed
    const rect = opts.at ? clampRect({ ...opts.at, ...size }, 'wide') : placeNewOnWide(size, placed)
    if (!inGrid(rect, 'wide')) return fail('no-room', 'There is no room for that.')
    widget = canon({ ...widget, wide: rect })
    if (opts.at && isNormalLayer(widget)) {
      const rects = new Map(placed.map(p => [p.widget.id, p.rect]))
      const others = widgets.filter(o => isNormalLayer(o) && rects.has(o.id)).map(o => ({ id: o.id, rect: rects.get(o.id)! }))
      const s = settle(rect, others, 'wide')
      if (!s) return fail('no-room', 'There is no room below to push things into.')
      widgets = applyRects(widgets, 'wide', s.rects)
      pushed = s.pushed
    }
    if (isCustomPhone(widgets)) {
      const phoneRects = rectsOf(widgets, 'phone', work.preferred)
      const existing = widgets.filter(o => isNormalLayer(o) && phoneRects.has(o.id)).map(o => phoneRects.get(o.id)!)
      const pr = placeNewOnPhone(widget, size, existing)
      if (!inGrid(pr, 'phone')) return fail('no-room', 'There is no room on the phone layout.')
      widget = canon({ ...widget, phone: pr })
    }
  } else {
    widgets = customisePhone(work)
    const wideRect = placeNewOnWide(size, resolveLayout(widgets, 'wide').placed)
    if (!inGrid(wideRect, 'wide')) return fail('no-room', 'There is no room for that.')
    widget = canon({ ...widget, wide: wideRect })
    const ps = phoneSize(widget, size)
    const phoneRects = rectsOf(widgets, 'phone', work.preferred)
    const existing = widgets.filter(o => isNormalLayer(o) && phoneRects.has(o.id)).map(o => phoneRects.get(o.id)!)
    let pr: WidgetRect
    if (opts.at) pr = clampRect({ ...opts.at, ...ps }, 'phone')
    else pr = placeNewOnPhone(widget, size, existing)
    if (!inGrid(pr, 'phone')) return fail('no-room', 'There is no room on the phone layout.')
    widget = canon({ ...widget, phone: pr })
    if (opts.at && isNormalLayer(widget)) {
      const others = widgets.filter(o => isNormalLayer(o) && phoneRects.has(o.id)).map(o => ({ id: o.id, rect: phoneRects.get(o.id)! }))
      const s = settle(pr, others, 'phone')
      if (!s) return fail('no-room', 'There is no room below to push things into.')
      widgets = applyRects(widgets, 'phone', s.rects)
      pushed = s.pushed
    }
  }
  return ok(write(def, work, [...widgets, widget], patch), `Added ${nameOf(widget)}.`, id, pushed)
}

// ── Move, resize, nudge ──────────────────────────────────────────────────────

function rectOfWidget(work: Work, id: string, layout: LayoutName): { w: WidgetDef; rect: WidgetRect } | GridErr {
  const w = find(work.widgets, id)
  if (!w) return fail('unknown-widget', 'That widget is not on the table.', id)
  const rect = rectsOf(layout === 'phone' ? customisePhone(work) : work.widgets, layout, work.preferred).get(id)
  if (!rect) return fail('hidden', `${nameOf(w)} is off in ${layoutWord(layout)}.`, id)
  return { w, rect }
}

/** Move to a cell; the widget keeps its size. A cell past the edge is pulled back inside the grid. */
export function move(def: GameDefinition, id: string, layout: LayoutName, to: { x: number; y: number }): GridResult {
  const work = open(def)
  const cur = rectOfWidget(work, id, layout)
  if ('ok' in cur) return cur
  return placeAt(def, work, id, layout, clampRect({ ...to, w: cur.rect.w, h: cur.rect.h }, layout), 'now at')
}

/** Give a widget a new rectangle (a handle drag). Out-of-grid values are pulled in; at least 1 by 1. */
export function resize(def: GameDefinition, id: string, layout: LayoutName, rect: WidgetRect): GridResult {
  const work = open(def)
  const cur = rectOfWidget(work, id, layout)
  if ('ok' in cur) return cur
  const target = clampRect({ x: rect.x, y: rect.y, w: Math.max(1, rect.w), h: Math.max(1, rect.h) }, layout)
  return placeAt(def, work, id, layout, target, 'now at')
}

export type Direction = 'left' | 'right' | 'up' | 'down'
const STEP: Record<Direction, { x: number; y: number }> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } }

/** Keyboard: one cell (or `cells`) in a direction. At the edge of the grid it is refused, not clamped. */
export function nudge(def: GameDefinition, id: string, layout: LayoutName, dir: Direction, cells = 1): GridResult {
  const work = open(def)
  const cur = rectOfWidget(work, id, layout)
  if ('ok' in cur) return cur
  const target = { ...cur.rect, x: cur.rect.x + STEP[dir].x * cells, y: cur.rect.y + STEP[dir].y * cells }
  if (!inGrid(target, layout)) return fail('out-of-grid', 'That is the edge of the table.', id)
  return placeAt(def, work, id, layout, target, 'now at')
}

/** Keyboard: grow or shrink from the bottom-right corner by whole cells. Refused when it would leave the grid or vanish. */
export function nudgeSize(def: GameDefinition, id: string, layout: LayoutName, dw: number, dh: number): GridResult {
  const work = open(def)
  const cur = rectOfWidget(work, id, layout)
  if ('ok' in cur) return cur
  const target = { ...cur.rect, w: cur.rect.w + dw, h: cur.rect.h + dh }
  if (!inGrid(target, layout)) return fail('out-of-grid', 'That is as big or small as it goes.', id)
  return placeAt(def, work, id, layout, target, 'now')
}

// ── Off, on, hide, show ──────────────────────────────────────────────────────

/** Strip a thing's id from every `show` list; a `tabs` left with nothing to show goes. */
function forgetThing(widgets: readonly WidgetDef[], thingId: string): WidgetDef[] {
  return widgets.flatMap(w => {
    if (!w.show?.includes(thingId)) return [w]
    const show = w.show.filter(s => s !== thingId)
    if (w.type === 'tabs' && show.length === 0) return []
    return [canon({ ...w, show })]
  })
}

function setDisplay(def: GameDefinition, type: string, of: string, display: DisplayMode | undefined): Partial<GameDefinition> {
  const upd = <T extends { id: string; display?: DisplayMode }>(l: T[]): T[] => l.map(x => {
    if (x.id !== of) return x
    const { display: _d, ...rest } = x
    void _d
    return (display === undefined ? rest : { ...rest, display }) as T
  })
  if (type === 'board') return { boards: upd(def.boards ?? []) }
  if (type === 'zone') return { zones: upd(def.zones) }
  return {
    vars: def.vars.map(v => {
      if (v.id !== of) return v
      const { display: _d, ...rest } = v
      void _d
      return display === 'none' ? { ...rest, display: 'none' as const } : rest
    }),
  }
}
const showThing = (def: GameDefinition, type: string, of: string): Partial<GameDefinition> => {
  const shown = type === 'board' ? (def.boards ?? []).find(b => b.id === of)?.display
    : type === 'zone' ? def.zones.find(z => z.id === of)?.display
    : def.vars.find(v => v.id === of)?.display
  return shown === 'none' ? setDisplay(def, type, of, undefined) : {}
}

/**
 * Plan 5.4 "Off". Phone: the widget is hidden there only. Desktop: a shared board, place or value leaves the table
 * for the Box (its widget goes, the thing gets `display: none`); anything else is hidden on Desktop only.
 */
export function takeOff(def: GameDefinition, id: string, layout: LayoutName): GridResult {
  const work = open(def)
  const w = find(work.widgets, id)
  if (!w) return fail('unknown-widget', 'That widget is not on the table.', id)
  if (layout === 'wide' && w.seat === undefined && isSharedThing(def, w)) {
    const gone = work.widgets.filter(x => x.type === w.type && x.of === w.of).map(x => x.id)
    const widgets = forgetThing(work.widgets.filter(x => !gone.includes(x.id)), w.of!)
    return ok(write(def, work, widgets, setDisplay(def, w.type, w.of!, 'none')), `${nameOf(w)} is off the table.`)
  }
  return setVisible(def, id, layout, false)
}

/** Raw hide / show in one layout. Show puts it at the first free spot at its default size (phone: under everything). */
export function setVisible(def: GameDefinition, id: string, layout: LayoutName, visible: boolean): GridResult {
  const work = open(def)
  let widgets = layout === 'phone' ? customisePhone(work) : work.widgets
  const w = find(widgets, id)
  if (!w) return fail('unknown-widget', 'That widget is not on the table.', id)
  const cur = layout === 'wide' ? w.wide : w.phone
  if (!visible) {
    if (cur === 'hide') return fail('unchanged', 'Nothing changed.', id)
    return ok(write(def, work, replaceWidget(widgets, setPlacement(w, layout, 'hide'))), `${nameOf(w)} is hidden on ${layoutWord(layout)}.`, id)
  }
  if (isRect(cur)) return fail('unchanged', 'Nothing changed.', id)
  const size = sizeOfNew(def, w.type, w.of)
  let rect: WidgetRect
  if (layout === 'wide') {
    rect = placeNewOnWide(size, resolveLayout(widgets.filter(x => x.id !== id), 'wide').placed)
  } else {
    const rects = rectsOf(widgets.filter(x => x.id !== id), 'phone', work.preferred)
    const existing = widgets.filter(o => isNormalLayer(o) && rects.has(o.id)).map(o => rects.get(o.id)!)
    rect = placeNewOnPhone(w, size, existing)
  }
  if (!inGrid(rect, layout)) return fail('no-room', 'There is no room for that.', id)
  widgets = replaceWidget(widgets, setPlacement(w, layout, rect))
  return ok(write(def, work, widgets), `${nameOf(w)} is shown on ${layoutWord(layout)}.`, id)
}

/** Plan 5.4 "Count": a shared board or place is drawn as a count chip, or in full again. Changes the thing. */
export function setCount(def: GameDefinition, id: string, count: boolean): GridResult {
  const work = open(def)
  const w = find(work.widgets, id)
  if (!w) return fail('unknown-widget', 'That widget is not on the table.', id)
  if ((w.type !== 'board' && w.type !== 'zone') || w.of === undefined || !isSharedThing(def, w)) return fail('unsupported', 'Only a shared board or place can be a count.', id)
  const cur = w.type === 'board' ? (def.boards ?? []).find(b => b.id === w.of)?.display : def.zones.find(z => z.id === w.of)?.display
  if ((cur === 'count') === count) return fail('unchanged', 'Nothing changed.', id)
  return ok(write(def, work, work.widgets, setDisplay(def, w.type, w.of, count ? 'count' : undefined)), `${nameOf(w)} is shown as ${count ? 'a count' : 'in full'}.`, id)
}

// ── Delete ───────────────────────────────────────────────────────────────────

/** Remove the widget only. The thing, if any, stays in the game. */
export function deleteWidget(def: GameDefinition, id: string): GridResult {
  const work = open(def)
  const w = find(work.widgets, id)
  if (!w) return fail('unknown-widget', 'That widget is not on the table.', id)
  return ok(write(def, work, work.widgets.filter(x => x.id !== id)), `Deleted ${nameOf(w)}.`)
}

/**
 * Plan 5.4 "Delete" on a board, place or value: the thing leaves the game (same edit as `deleteThing` in `commands.ts`,
 * which is not imported because it pulls in React), with every widget that shows it and every `show` entry for it.
 * Any other widget is only removed. Whether rules still use the thing is the caller's question (`usesOf`).
 */
export function deleteWithThing(def: GameDefinition, id: string): GridResult {
  const work = open(def)
  const w = find(work.widgets, id)
  if (!w) return fail('unknown-widget', 'That widget is not on the table.', id)
  if (!THING_TYPES.includes(w.type) || w.of === undefined || !thingExists(def, w.type, w.of)) return deleteWidget(def, id)
  const of = w.of
  const widgets = forgetThing(work.widgets.filter(x => !(x.type === w.type && x.of === of)), of)
  const patch: Partial<GameDefinition> = w.type === 'board' ? { boards: (def.boards ?? []).filter(b => b.id !== of) }
    : w.type === 'zone' ? { zones: def.zones.filter(z => z.id !== of) }
    : { vars: def.vars.filter(v => v.id !== of) }
  return ok(write(def, work, widgets, patch), `Deleted ${nameOf(w)}.`)
}

/**
 * A thing was deleted somewhere else (`deleteThing` in `commands.ts`): take every widget that shows it off the list and
 * every `show` entry for it. A definition without `table.widgets` is returned as it is (the derived layout follows the
 * inventory by itself).
 */
export function dropWidgetsOf(def: GameDefinition, type: 'board' | 'zone' | 'value', of: string): GameDefinition {
  const list = def.table?.widgets
  if (!Array.isArray(list)) return def
  const widgets = forgetThing(list.filter(x => !(x.type === type && x.of === of)), of)
  if (widgets.length === list.length && widgets.every((w, i) => w === list[i])) return def
  return { ...def, table: { ...def.table, widgets } as TableDef }
}

// ── Properties ───────────────────────────────────────────────────────────────

/** `null` takes the key away. */
export interface WidgetProps {
  of?: string
  seat?: WidgetSeat | null
  label?: string | false | null
  frame?: 'panel' | 'plain' | null
  fit?: 'fit' | 'scroll' | null
  layer?: 'back' | 'front' | null
  show?: string[] | null
  status?: boolean | null
  text?: string | null
  image?: string | null
  alt?: string | null
}

const PROP_TYPES: Record<string, readonly string[] | 'all'> = {
  of: 'all', label: 'all', frame: 'all', fit: 'all', layer: 'all', seat: ['board', 'zone', 'value'],
  show: ['tabs', 'me', 'players', 'values'], status: ['turn'], text: ['text'], image: ['picture'], alt: ['picture'],
}

/** Plan 5.5 table-only details: label, frame, fit, layer, seat, show, status, text, picture. Changing `layer` back to normal re-checks overlaps. */
export function setProps(def: GameDefinition, id: string, props: WidgetProps): GridResult {
  const work = open(def)
  const w = find(work.widgets, id)
  if (!w) return fail('unknown-widget', 'That widget is not on the table.', id)
  const next: Record<string, unknown> = { ...w }
  for (const [k, v] of Object.entries(props) as [string, unknown][]) {
    if (v === undefined) continue
    const allowed = PROP_TYPES[k]
    if (!allowed) return fail('invalid', `${k} is not a setting.`, id)
    if (allowed !== 'all' && !allowed.includes(w.type)) return fail('unsupported', `A ${w.type} has no ${k}.`, id)
    if (v === null) { delete next[k]; continue }
    switch (k) {
      case 'of':
        if (!needsOf(w.type) || typeof v !== 'string' || !thingExists(def, w.type, v)) return fail('unknown-thing', 'That thing is not in the game.', id)
        break
      case 'label': if (typeof v !== 'string' && v !== false) return fail('invalid', 'Bad label.', id); break
      case 'frame': if (v !== 'panel' && v !== 'plain') return fail('invalid', 'Bad frame.', id); break
      case 'fit': if (v !== 'fit' && v !== 'scroll') return fail('invalid', 'Bad fit.', id); break
      case 'layer': if (v !== 'back' && v !== 'front') return fail('invalid', 'Bad layer.', id); break
      case 'seat':
        if (v !== 'me' && v !== 'others' && v !== 'all') return fail('invalid', 'Bad seat.', id)
        break
      case 'status': if (typeof v !== 'boolean') return fail('invalid', 'Bad status.', id); break
      case 'text': if (typeof v !== 'string' || v.length > 1000) return fail('invalid', 'The text is too long.', id); break
      case 'image': case 'alt': if (typeof v !== 'string') return fail('invalid', `Bad ${k}.`, id); break
      case 'show': {
        const ok2 = Array.isArray(v) && v.every(s => typeof s === 'string' && showableIds(def, w.type).has(s))
        if (!ok2) return fail('unknown-thing', 'Something in the list is not in the game.', id)
        break
      }
    }
    next[k] = v
  }
  const updated = canon(next as unknown as WidgetDef)
  if (props.seat && !isPerPlayer(def, updated.type, updated.of)) return fail('unsupported', 'Only a per-player place or value has a seat.', id)
  if (props.of !== undefined && props.of !== w.of) {
    const twin = work.widgets.find(x => x.id !== id && x.type === updated.type && x.of === updated.of && x.seat === updated.seat)
    if (twin) return fail('already', `${nameOf(twin)} is already on the table.`, twin.id)
  }
  if (JSON.stringify(updated) === JSON.stringify(w)) return fail('unchanged', 'Nothing changed.', id)
  let widgets = replaceWidget(work.widgets, updated)
  let pushed: string[] = []
  // A widget that stops being `back`/`front` joins the normal layer: make room for it in each layout it is drawn in.
  if (isNormalLayer(updated) && !isNormalLayer(w)) {
    for (const layout of ['wide', 'phone'] as const) {
      if (layout === 'phone' && !isCustomPhone(widgets)) continue
      const rects = rectsOf(widgets, layout, work.preferred)
      const mine = rects.get(id)
      if (!mine) continue
      const others = widgets.filter(o => o.id !== id && isNormalLayer(o) && rects.has(o.id)).map(o => ({ id: o.id, rect: rects.get(o.id)! }))
      const s = settle(mine, others, layout)
      if (!s) return fail('no-room', 'There is no room below to push things into.', id)
      widgets = applyRects(widgets, layout, s.rects)
      pushed = [...pushed, ...s.pushed]
    }
  }
  return ok(write(def, work, widgets), `Changed ${nameOf(updated)}.`, id, pushed)
}

// ── Phone: custom and reset ──────────────────────────────────────────────────

/** The first phone edit made explicit (plan 3.1): every widget gets the phone rect it has now. */
export function customisePhoneLayout(def: GameDefinition): GridResult {
  const work = open(def)
  if (isCustomPhone(work.widgets) || work.widgets.length === 0) return fail('unchanged', 'The phone layout is already custom.')
  return ok(write(def, work, customisePhone(work)), 'Phone layout is now custom.')
}

/** Plan 3.1 "Reset phone": every `phone` key goes; the phone layout is derived again. */
export function resetPhone(def: GameDefinition): GridResult {
  const work = open(def)
  if (!isCustomPhone(work.widgets)) return fail('unchanged', 'The phone layout is already automatic.')
  const widgets = work.widgets.map(w => {
    if (w.phone === undefined) return w
    const { phone: _p, ...rest } = w
    void _p
    return rest as WidgetDef
  })
  return ok(write(def, work, widgets), 'Phone layout reset.')
}

/** True while the phone layout is custom (the canvas shows Auto or Custom). */
export const phoneIsCustom = (def: GameDefinition): boolean => isCustomPhone(def.table?.widgets ?? [])

// ── Tidy ─────────────────────────────────────────────────────────────────────

/**
 * Pack upward: normal widgets, in reading order, each go as high as they can without touching one already settled.
 * Columns and sizes are kept; `back` and `front` widgets stay. A phone layout that is still automatic is already packed.
 */
export function tidy(def: GameDefinition, layout: LayoutName): GridResult {
  const work = open(def)
  if (layout === 'phone' && !isCustomPhone(work.widgets)) return fail('unchanged', 'The phone layout is automatic.')
  const rects = rectsOf(work.widgets, layout, work.preferred)
  const items = work.widgets.filter(w => isNormalLayer(w) && rects.has(w.id)).map(w => ({ id: w.id, rect: rects.get(w.id)! })).sort(byReading)
  const settled: WidgetRect[] = []
  const next = new Map<string, WidgetRect>()
  for (const it of items) {
    const ys = [1, ...settled.map(s => bottomOf(s) + 1)].sort((a, b) => a - b)
    const y = ys.find(c => !settled.some(s => overlaps(s, { ...it.rect, y: c })))!
    if (y > MAX_ROW[layout]) return fail('no-room', 'There is no room.')
    const r = { ...it.rect, y }
    settled.push(r)
    if (y !== it.rect.y) next.set(it.id, r)
  }
  if (next.size === 0) return fail('unchanged', 'Nothing to tidy.')
  const widgets = applyRects(work.widgets, layout, next)
  return ok(write(def, work, widgets), `Tidied the ${layoutWord(layout)} layout.`, undefined, [...next.keys()])
}

// ── Reading helpers for the canvas ───────────────────────────────────────────

/** The widgets drawn in a layout with the rects they have there (derived rects included). */
export function layoutOf(def: GameDefinition, layout: LayoutName): Placed[] {
  const work = open(def)
  return resolveTidy(work.widgets, layout, work.preferred)
}

/** Number of grid columns of a layout (24 wide, 8 phone). */
export const gridColumns = columnsOf

// ── Honest preview and back to automatic ─────────────────────────────────────

/** True once the table has a hand-made widget list (Custom on Desktop); false while it is derived (Auto). */
export const wideIsCustom = (def: GameDefinition): boolean => Array.isArray(def.table?.widgets)

/**
 * What the canvas draws: the grid layout the first edit will write, for both layouts, without writing it. A game that has
 * not been customised is played in the content-hugging flow; the canvas shows the grid the designer is about to own.
 */
export function gridPreview(def: GameDefinition): GameDefinition {
  // An expansion draws the table of the game it extends.
  if (def.extends) return def
  let d = def
  if (!Array.isArray(d.table?.widgets)) { const m = materialise(d); if (m.ok) d = m.def }
  const p = customisePhoneLayout(d)
  return p.ok ? p.def : d
}

/** Back to automatic on Desktop: the widget list goes, the table is derived again. */
export function resetWide(def: GameDefinition): GridResult {
  if (!Array.isArray(def.table?.widgets)) return fail('unchanged', 'The table is already automatic.')
  const { widgets: _w, ...rest } = def.table as TableDef
  void _w
  const next = { ...def } as GameDefinition
  if (Object.keys(rest).length === 0) delete next.table
  else next.table = rest as TableDef
  return ok(next, 'Table is automatic again.')
}
