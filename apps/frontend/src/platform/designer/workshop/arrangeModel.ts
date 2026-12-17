// Arrange mode, without any screen: what can be placed, what the layout is right now, and every edit as a plain function.
// The saved shape is `table` and `display` from docs/specs/engine-core-format.md section 18. Nothing here talks to the server.
import type { CustomView, DisplayMode, GameDefinition, TableDef, TableView } from '../../../engine/types'
import { COLUMNS, resolveTable } from '../../../games/custom/tableLayout'
import type { Cell, Resolved } from '../../../games/custom/tableLayout'
import { uniqueId } from '../fields'

export { COLUMNS }
export type { Cell }

export type ArrangeKind = 'zone' | 'board' | 'status' | 'me' | 'players' | 'log' | 'group'
export interface ArrangeThing { id: string; label: string; kind: ArrangeKind; display: DisplayMode; /** Can be set to full / count / hidden. */ canDisplay: boolean }

export const BUILT_IN_LABELS: Record<string, string> = { status: 'Status (whose turn, what to do)', me: 'Your own hand and values', players: 'The other players', log: 'The game log' }
export const DISPLAY_WORDS: Record<DisplayMode, string> = { pieces: 'Show everything', count: 'Show only how many', none: 'Hide it' }

/** Everything the designer can place: shared places and boards, the built-in areas, and the groups made so far. */
export function thingsOf(def: GameDefinition): ArrangeThing[] {
  const out: ArrangeThing[] = [{ id: 'status', label: BUILT_IN_LABELS.status, kind: 'status', display: 'pieces', canDisplay: false }]
  for (const b of def.boards ?? []) out.push({ id: b.id, label: b.label || b.id, kind: 'board', display: b.display ?? 'pieces', canDisplay: true })
  for (const z of def.zones) if (z.scope === 'shared') out.push({ id: z.id, label: z.label || z.id, kind: 'zone', display: z.display ?? 'pieces', canDisplay: true })
  out.push({ id: 'me', label: BUILT_IN_LABELS.me, kind: 'me', display: 'pieces', canDisplay: false })
  out.push({ id: 'players', label: BUILT_IN_LABELS.players, kind: 'players', display: 'pieces', canDisplay: false })
  out.push({ id: 'log', label: BUILT_IN_LABELS.log, kind: 'log', display: 'pieces', canDisplay: false })
  for (const g of def.table?.group ?? []) out.push({ id: g.id, label: g.label || g.id, kind: 'group', display: 'pieces', canDisplay: false })
  return out
}

const BUILT = new Set(['status', 'me', 'players', 'log', 'actions'])

/** The layout the table will really use, including what is placed automatically. */
export function resolveFor(def: GameDefinition, table: TableDef | undefined = def.table): Resolved {
  const things = thingsOf(def)
  const items = things.filter(t => (t.kind === 'zone' || t.kind === 'board') && t.display !== 'none').map(t => t.id)
  const small = new Set(things.filter(t => (t.kind === 'zone' || t.kind === 'board') && t.display === 'count').map(t => t.id))
  const view: TableView = {
    areas: (table?.areas ?? []).map(a => ({ show: a.show, col: a.col, row: a.row, w: a.w ?? COLUMNS, h: a.h ?? 1 })),
    phone: table?.phone ?? null,
    playerPanel: table?.playerPanel ?? null,
    groups: (table?.group ?? []).map(g => ({ id: g.id, label: g.label, show: g.show, tabs: g.tabs === true })),
  }
  return resolveTable({ table: view, items, small, builtIns: new Set(['status', 'log', 'me', 'players']) })
}

export const hasTable = (def: GameDefinition): boolean => (def.table?.areas?.length ?? 0) > 0 || (def.table?.group?.length ?? 0) > 0 || (def.table?.phone?.length ?? 0) > 0

/** Write what the automatic layout does as explicit areas, so each can then be moved. */
export function materialise(def: GameDefinition): TableDef {
  const r = resolveFor(def)
  const t: TableDef = { ...(def.table ?? {}), areas: r.cells.map(c => ({ show: c.name, col: c.col, row: c.row, w: c.w, h: c.h })) }
  return t
}

const withTable = (def: GameDefinition, t: TableDef): GameDefinition => {
  const n: TableDef = { ...t }
  if (!n.areas || n.areas.length === 0) delete n.areas
  if (!n.phone || n.phone.length === 0) delete n.phone
  if (!n.playerPanel || n.playerPanel.length === 0) delete n.playerPanel
  if (!n.group || n.group.length === 0) delete n.group
  const next = { ...def }
  if (Object.keys(n).length === 0) delete next.table; else next.table = n
  return next
}

export interface Edit { def: GameDefinition; error?: string; message?: string }

const labelOf = (def: GameDefinition, id: string): string => thingsOf(def).find(t => t.id === id)?.label.replace(/ \(.*\)$/, '') ?? id

/** Does a box at this place overlap another area? Returns that area's name. */
export function overlaps(areas: { show: string; col: number; row: number; w?: number; h?: number }[], me: string, col: number, row: number, w: number, h: number): string | null {
  for (const a of areas) {
    if (a.show === me) continue
    const aw = a.w ?? COLUMNS, ah = a.h ?? 1
    if (col < a.col + aw && a.col < col + w && row < a.row + ah && a.row < row + h) return a.show
  }
  return null
}

/** Move and/or resize one area. Refused (with a plain reason) when it would leave the grid or overlap another. */
export function placeArea(def: GameDefinition, name: string, to: { col?: number; row?: number; w?: number; h?: number }): Edit {
  const t = hasTable(def) && def.table?.areas?.some(a => a.show === name) ? def.table : materialise(def)
  const areas = t?.areas ?? []
  const cur = areas.find(a => a.show === name)
  if (!cur) return { def, error: `${labelOf(def, name)} is not drawn on the table.` }
  const col = to.col ?? cur.col, row = to.row ?? cur.row, w = to.w ?? cur.w ?? COLUMNS, h = to.h ?? cur.h ?? 1
  if (w < 1 || h < 1 || col < 1 || row < 1) return { def, error: 'It cannot go off the top or the left of the table.' }
  if (col + w - 1 > COLUMNS) return { def, error: `The table is ${COLUMNS} columns wide, so it cannot go further right.` }
  if (h > 24 || row > 60) return { def, error: 'That is too far down or too tall.' }
  const hit = overlaps(areas, name, col, row, w, h)
  if (hit) return { def, error: `That spot is taken by ${labelOf(def, hit)}.` }
  const next = withTable(def, { ...t, areas: areas.map(a => (a.show === name ? { ...a, col, row, w, h } : a)) })
  return { def: next, message: `${labelOf(def, name)}: column ${col}, row ${row}, ${w} wide, ${h} tall.` }
}

export function setDisplay(def: GameDefinition, id: string, mode: DisplayMode): Edit {
  const t = thingsOf(def).find(x => x.id === id)
  if (!t || !t.canDisplay) return { def }
  const apply = <T extends { id: string; display?: DisplayMode }>(l: T[]): T[] => l.map(x => {
    if (x.id !== id) return x
    const n = { ...x }
    if (mode === 'pieces') delete n.display; else n.display = mode
    return n
  })
  let next: GameDefinition = t.kind === 'board' ? { ...def, boards: apply(def.boards ?? []) } : { ...def, zones: apply(def.zones) }
  // A thing that is not drawn has no area; showing it again puts it back automatically.
  if (mode === 'none' && next.table?.areas?.some(a => a.show === id)) next = withTable(next, { ...next.table, areas: (next.table?.areas ?? []).filter(a => a.show !== id) })
  return { def: next, message: `${t.label}: ${DISPLAY_WORDS[mode].toLowerCase()}.` }
}

export function hideValue(def: GameDefinition, id: string, hide: boolean): Edit {
  return { def: { ...def, vars: def.vars.map(v => { if (v.id !== id) return v; const n = { ...v }; if (hide) n.display = 'none'; else delete n.display; return n }) }, message: `${id}: ${hide ? 'hidden' : 'shown'}.` }
}

/** Put several things in one area, as tabs or stacked. Their own areas are replaced by one area for the group. */
export function makeGroup(def: GameDefinition, label: string, members: string[], tabs: boolean): Edit {
  const real = members.filter(m => thingsOf(def).some(t => t.id === m && (t.kind === 'zone' || t.kind === 'board')))
  if (real.length < 2) return { def, error: 'Choose at least two places or boards to group.' }
  const t0 = materialise(def)
  const taken = [...thingsOf(def).map(x => x.id), ...(t0.group ?? []).map(g => g.id)]
  const id = uniqueId('group', taken)
  const mine = (t0.areas ?? []).filter(a => real.includes(a.show))
  const first = [...mine].sort((a, b) => a.row - b.row || a.col - b.col)[0]
  const rest = (t0.areas ?? []).filter(a => !real.includes(a.show))
  const area = first ? { show: id, col: first.col, row: first.row, w: Math.max(...mine.map(a => a.w ?? COLUMNS)), h: Math.max(...mine.map(a => a.h ?? 1)) } : null
  const overlap = area ? overlaps(rest, id, area.col, area.row, area.w, area.h) : null
  const group = { id, label: label.trim() || 'Group', show: real, tabs }
  const areas = area && !overlap ? [...rest, area] : rest
  return { def: withTable(def, { ...t0, areas, group: [...(t0.group ?? []), group] }), message: `Grouped ${real.map(m => labelOf(def, m)).join(' and ')} as ${group.label}${tabs ? ', in tabs' : ''}.` }
}

export function changeGroup(def: GameDefinition, id: string, patch: { label?: string; tabs?: boolean; show?: string[] }): Edit {
  const t = def.table
  if (!t?.group?.some(g => g.id === id)) return { def }
  const members = patch.show
  if (members && members.length < 2) return { def, error: 'A group needs at least two things. Use Ungroup to dissolve it.' }
  let areas = t.areas ?? []
  if (members) areas = areas.filter(a => a.show === id || !members.includes(a.show))
  return { def: withTable(def, { ...t, areas, group: (t.group ?? []).map(g => (g.id === id ? { ...g, ...(patch.label !== undefined ? { label: patch.label } : {}), ...(patch.tabs !== undefined ? { tabs: patch.tabs } : {}), ...(members ? { show: members } : {}) } : g)) }), message: `Changed group ${patch.label ?? labelOf(def, id)}.` }
}

export function ungroup(def: GameDefinition, id: string): Edit {
  const t = def.table
  const g = t?.group?.find(x => x.id === id)
  if (!t || !g) return { def }
  const area = (t.areas ?? []).find(a => a.show === id)
  const areas = (t.areas ?? []).filter(a => a.show !== id)
  // The first member takes the group's place; the others are placed automatically below.
  if (area && g.show[0]) areas.push({ ...area, show: g.show[0] })
  return { def: withTable(def, { ...t, areas, group: (t.group ?? []).filter(x => x.id !== id), phone: (t.phone ?? []).filter(x => x !== id) }), message: `${g.label} is no longer a group.` }
}

/** The phone order as it is now (explicit or derived), for the list. */
export function phoneOrderOf(def: GameDefinition): string[] { return resolveFor(def).phone }

export function movePhone(def: GameDefinition, name: string, delta: number): Edit {
  const order = phoneOrderOf(def)
  const i = order.indexOf(name), j = i + delta
  if (i < 0 || j < 0 || j >= order.length) return { def }
  const next = [...order]; next.splice(i, 1); next.splice(j, 0, name)
  return { def: withTable(def, { ...(def.table ?? {}), phone: next }), message: `${labelOf(def, name)} is now number ${j + 1} of ${next.length} on a phone.` }
}

export function playerPanelOf(def: GameDefinition): string[] {
  const listed = def.table?.playerPanel ?? []
  const all = [...def.vars.filter(v => v.scope === 'player' && v.display !== 'none').map(v => v.id), ...def.zones.filter(z => z.scope === 'player' && z.display !== 'none').map(z => z.id)]
  return [...listed.filter(x => all.includes(x)), ...all.filter(x => !listed.includes(x))]
}

export function movePanel(def: GameDefinition, name: string, delta: number): Edit {
  const order = playerPanelOf(def)
  const i = order.indexOf(name), j = i + delta
  if (i < 0 || j < 0 || j >= order.length) return { def }
  const next = [...order]; next.splice(i, 1); next.splice(j, 0, name)
  return { def: withTable(def, { ...(def.table ?? {}), playerPanel: next }), message: `${name} is now number ${j + 1} in each player's panel.` }
}

/** Put a thing back to being placed automatically. */
export function unplace(def: GameDefinition, name: string): Edit {
  const t = def.table
  if (!t?.areas?.some(a => a.show === name)) return { def }
  return { def: withTable(def, { ...t, areas: (t.areas ?? []).filter(a => a.show !== name) }), message: `${labelOf(def, name)} is placed automatically again.` }
}

export function clearTable(def: GameDefinition): Edit {
  const next = { ...def }
  delete next.table
  return { def: next, message: 'Back to the automatic layout.' }
}

/** "Arrange it for me": a tidy default. The board (or the first shared place) is the big area, the rest sit beside and below it. */
export function autoArrange(def: GameDefinition): Edit {
  const things = thingsOf(def)
  const drawn = things.filter(t => (t.kind === 'zone' || t.kind === 'board') && t.display !== 'none')
  const boards = drawn.filter(t => t.kind === 'board')
  const zones = drawn.filter(t => t.kind === 'zone')
  const areas: NonNullable<TableDef['areas']> = []
  let row = 1
  areas.push({ show: 'status', col: 1, row, w: COLUMNS, h: 1 }); row += 1
  const main = boards[0]
  if (main) {
    areas.push({ show: main.id, col: 1, row, w: 8, h: 3 })
    let r = row
    for (const z of zones) { const small = z.display === 'count'; areas.push({ show: z.id, col: 9, row: r, w: 4, h: small ? 1 : 2 }); r += small ? 1 : 2 }
    row = Math.max(row + 3, r)
    for (const b of boards.slice(1)) { areas.push({ show: b.id, col: 1, row, w: COLUMNS, h: 3 }); row += 3 }
  } else {
    let col = 1
    for (const z of zones) {
      const w = z.display === 'count' ? 3 : 6
      if (col + w - 1 > COLUMNS) { col = 1; row += 1 }
      areas.push({ show: z.id, col, row, w, h: 1 }); col += w
    }
    if (zones.length > 0) row += 1
  }
  areas.push({ show: 'me', col: 1, row, w: 8, h: 1 }, { show: 'players', col: 9, row, w: 4, h: 1 }); row += 1
  areas.push({ show: 'log', col: 1, row, w: COLUMNS, h: 1 })
  return { def: withTable(def, { ...(def.table ?? {}), areas, phone: undefined }), message: 'Arranged the table. Move or resize anything you like.' }
}

// ── Showing the arrangement in the Workshop's own table ──────────────────────
// The preview server may not send `table` and `display` yet. When it does not, the same thing is worked out here from the
// definition, so the designer sees what they arranged. A view that already has them is left alone.

export function withArrangement(def: GameDefinition, view: CustomView): CustomView {
  const out: CustomView = { ...view }
  const zoneDisplay = new Map(def.zones.map(z => [z.id, z.display]))
  const boardDisplay = new Map((def.boards ?? []).map(b => [b.id, b.display]))
  if (def.zones.some(z => z.display) && view.zones.every(z => z.display === undefined)) out.zones = view.zones.map(z => ({ ...z, display: zoneDisplay.get(z.id) }))
  if ((def.boards ?? []).some(b => b.display) && view.boards.every(b => b.display === undefined)) out.boards = view.boards.map(b => ({ ...b, display: boardDisplay.get(b.id) }))
  if (!view.table && def.table && (def.table.areas?.length || def.table.group?.length || def.table.phone?.length)) {
    out.table = {
      areas: (def.table.areas ?? []).map(a => ({ show: a.show, col: a.col, row: a.row, w: a.w ?? COLUMNS, h: a.h ?? 1 })),
      phone: def.table.phone ?? null,
      playerPanel: def.table.playerPanel ?? null,
      groups: (def.table.group ?? []).map(g => ({ id: g.id, label: g.label, show: g.show, tabs: g.tabs === true })),
    }
  }
  return out
}

export { BUILT }
