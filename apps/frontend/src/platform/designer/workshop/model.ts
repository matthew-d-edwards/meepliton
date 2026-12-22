// What the Workshop calls things, and how a thing maps to a place in the definition.
import type { Diagnostic, GameDefinition } from '../../../engine/types'

export type ThingKind = 'game' | 'piece' | 'place' | 'board' | 'space' | 'value' | 'stage' | 'action' | 'rule' | 'routine' | 'calc' | 'option' | 'prompt'

export interface Thing { kind: ThingKind; id: string }

/** An id written the way designers read it: "whenACardIsPlayed" shows as "When a card is played", "directionsToMove" as "Directions to move". */
export function humanName(id: string): string {
  const words = id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/[_\-.]+/g, ' ').trim().split(/\s+/).filter(Boolean)
  if (words.length < 2) return id
  const text = words.map(w => w.toLowerCase()).join(' ')
  return text[0].toUpperCase() + text.slice(1)
}

export const GAME: Thing = { kind: 'game', id: '' }

export const thingKey = (t: Thing): string => `${t.kind}:${t.id}`
export const sameThing = (a: Thing | null, b: Thing | null): boolean => !!a && !!b && a.kind === b.kind && a.id === b.id

/** Plain words for each kind (the plan's phrasebook). */
export const KIND_WORD: Record<ThingKind, string> = {
  game: 'game', piece: 'piece', place: 'place', board: 'board', space: 'space', value: 'value', stage: 'stage',
  action: 'action', rule: 'rule', routine: 'routine', calc: 'calculation', option: 'option', prompt: 'question',
}

/** Where each kind lives in the definition, and which groups the Outline shows. */
interface Section { kind: ThingKind; root: keyof GameDefinition; group: string }
export const SECTIONS: Section[] = [
  { kind: 'piece', root: 'components', group: 'Pieces' },
  { kind: 'place', root: 'zones', group: 'Places' },
  { kind: 'board', root: 'boards', group: 'Boards and maps' },
  { kind: 'value', root: 'vars', group: 'Values' },
  { kind: 'stage', root: 'phases', group: 'Stages' },
  { kind: 'action', root: 'actions', group: 'Actions' },
  { kind: 'rule', root: 'rules', group: 'Rules' },
  { kind: 'prompt', root: 'prompts', group: 'Questions' },
  { kind: 'routine', root: 'procedures', group: 'Routines' },
  { kind: 'calc', root: 'functions', group: 'Calculations' },
  { kind: 'option', root: 'options', group: 'Options' },
]

interface Idd { id: string }
function listOf(def: GameDefinition, root: keyof GameDefinition): Idd[] {
  const v = def[root]
  return Array.isArray(v) ? (v as Idd[]) : []
}

export function sectionOf(kind: ThingKind): Section | undefined { return SECTIONS.find(s => s.kind === kind) }

/** Path of a thing in the definition, e.g. `actions[2]`. Null when it does not exist. */
export function pathOfThing(def: GameDefinition, t: Thing): string | null {
  if (t.kind === 'game') return 'meta'
  if (t.kind === 'space') {
    const [b, s] = splitSpace(t.id)
    const bi = (def.boards ?? []).findIndex(x => x.id === b)
    if (bi < 0) return null
    const si = (def.boards ?? [])[bi].spaces?.findIndex(x => x.id === s) ?? -1
    return si < 0 ? `boards[${bi}]` : `boards[${bi}].spaces[${si}]`
  }
  const sec = sectionOf(t.kind)
  if (!sec) return null
  const i = listOf(def, sec.root).findIndex(x => x.id === t.id)
  return i < 0 ? null : `${sec.root}[${i}]`
}

export function indexOfThing(def: GameDefinition, t: Thing): number {
  const sec = sectionOf(t.kind)
  return sec ? listOf(def, sec.root).findIndex(x => x.id === t.id) : -1
}

export function splitSpace(id: string): [string, string] {
  const at = id.indexOf('@')
  return at < 0 ? [id, ''] : [id.slice(0, at), id.slice(at + 1)]
}

/** The thing a definition path belongs to (problems, jump-to). */
export function thingForPath(def: GameDefinition, path: string): Thing {
  const m = /^([A-Za-z]+)\[(\d+)\]/.exec(path)
  if (!m) {
    if (path.startsWith('options')) return GAME
    return GAME
  }
  const sec = SECTIONS.find(s => s.root === m[1])
  if (!sec) return GAME
  const item = listOf(def, sec.root)[Number(m[2])]
  if (!item) return GAME
  if (sec.kind === 'board') {
    const sm = /^boards\[\d+\]\.spaces\[(\d+)\]/.exec(path)
    const space = sm ? (def.boards ?? [])[Number(m[2])]?.spaces?.[Number(sm[1])] : undefined
    if (space) return { kind: 'space', id: `${item.id}@${space.id}` }
  }
  return { kind: sec.kind, id: item.id }
}

export interface ThingRow { thing: Thing; name: string; summary: string; path: string; group: string }

/** A question has no name of its own: it is called by what it asks. */
const askedText = (it: unknown): string => {
  const t = (it as { text?: unknown } | undefined)?.text
  const v = typeof t === 'string' ? t : t && typeof t === 'object' && (t as { op?: string }).op === 'lit' ? (t as { value?: unknown }).value : ''
  return typeof v === 'string' ? v.trim() : ''
}

export function nameOf(def: GameDefinition, t: Thing): string {
  if (t.kind === 'game') return def.meta.name || 'This game'
  if (t.kind === 'space') return t.id.replace('@', ' / ')
  const sec = sectionOf(t.kind)
  if (!sec) return t.id
  const item = listOf(def, sec.root).find(x => x.id === t.id) as (Idd & { label?: string }) | undefined
  return item?.label || (t.kind === 'prompt' ? askedText(item) : '') || (t.kind === 'calc' || t.kind === 'routine' ? humanName(item?.id ?? t.id) : item?.id) || t.id
}

/** Every thing in the game, for the Outline and the command palette. */
export function listThings(def: GameDefinition): ThingRow[] {
  const rows: ThingRow[] = []
  for (const sec of SECTIONS) {
    listOf(def, sec.root).forEach((raw, i) => {
      const it = raw as Idd & { label?: string; on?: string; scope?: string; zone?: string; count?: number; actions?: string[]; kind?: string; choices?: unknown[]; pick?: unknown; number?: unknown; entry?: unknown; order?: unknown }
      let summary = ''
      if (sec.kind === 'piece') summary = `starts in ${it.zone || '?'}`
      else if (sec.kind === 'place') summary = it.scope === 'player' ? 'one per player' : 'shared'
      else if (sec.kind === 'value') summary = it.scope === 'player' ? 'each player' : 'whole game'
      else if (sec.kind === 'prompt') summary = it.choices ? `${it.choices.length} answers` : it.pick ? 'pick a piece' : it.number ? 'a number' : it.entry ? 'text' : it.order ? 'put in order' : ''
      else if (sec.kind === 'stage') summary = `${it.actions?.length ?? 0} actions`
      else if (sec.kind === 'rule') summary = it.on === 'always' ? 'as soon as...' : it.on === 'check' ? 'never allow...' : `when ${it.on}`
      rows.push({ thing: { kind: sec.kind, id: it.id }, name: it.label || (sec.kind === 'prompt' ? askedText(it) : '') || (sec.kind === 'calc' || sec.kind === 'routine' ? humanName(it.id) : it.id), summary, path: `${sec.root}[${i}]`, group: sec.group })
    })
  }
  return rows
}

/** Problems grouped by the thing they belong to. */
export function problemsByThing(def: GameDefinition, diags: Diagnostic[]): Map<string, Diagnostic[]> {
  const out = new Map<string, Diagnostic[]>()
  for (const d of diags) {
    const key = thingKey(thingForPath(def, d.path))
    const l = out.get(key)
    if (l) l.push(d); else out.set(key, [d])
  }
  return out
}

/** Keys whose text is a setting, not the id of a thing: a place called `pile` is not used by a place that is laid out as a `pile`. */
const SETTING_KEYS = /\.(layout|scope|visibility|display|type|frame|fit|seat|layer|label|message|prompt|deny|description|note)$/

type Use = { path: string; thing: Thing; snippet: string }

/** Every string in the definition that mentions a name as a whole word (not the game's name or description). */
function mentions(def: GameDefinition, name: string): Use[] {
  const word = new RegExp(`(^|[^A-Za-z0-9_])${name.replace(/[^A-Za-z0-9_]/g, '')}([^A-Za-z0-9_]|$)`)
  const out: Use[] = []
  const walk = (v: unknown, path: string): void => {
    if (typeof v === 'string') {
      if (word.test(v) && v.length < 4000) out.push({ path, thing: thingForPath(def, path), snippet: v.length > 80 ? `${v.slice(0, 77)}...` : v })
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`))
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k)
  }
  for (const [k, v] of Object.entries(def)) if (k !== 'meta' && k !== 'schemaVersion') walk(v, k)
  return out
}

/** Roughly where a name is used: the paths of every string in the definition that mentions it as a whole word. */
export function usesOf(def: GameDefinition, t: Thing): Use[] {
  if (t.kind === 'game' || t.kind === 'space') return []
  const own = pathOfThing(def, t)
  // The table's own widgets only say where a thing sits; deleting it takes them along, so they are not uses.
  return mentions(def, t.id).filter(u => !(own && u.path === `${own}.id`) && !(u.thing.kind === t.kind && u.thing.id === t.id) && !u.path.startsWith('table.widgets') && !SETTING_KEYS.test(u.path)
    // A stage lists its moves, and deleting a move takes it off the list.
    && !(t.kind === 'action' && /^phases\[\d+\]\.actions\[\d+\]$/.test(u.path)))
}

/** The rules, moves and values that read a column of a piece set (the sheet and the look of the pieces do not count). */
export function usesOfColumn(def: GameDefinition, column: string): Use[] {
  return mentions(def, column).filter(u => !u.path.startsWith('components') && !u.path.startsWith('table') && !SETTING_KEYS.test(u.path))
}

/** Which piece type a card on the table belongs to. Ids are `c1`, `c2`... in set order, or `type#N` for pieces made in play. */
export function pieceTypeOfCard(def: GameDefinition, cardId: string, players: number): string | null {
  const made = /^([A-Za-z0-9_]+)#\d+$/.exec(cardId)
  if (made) return made[1]
  const m = /^c(\d+)$/.exec(cardId)
  if (!m) return null
  const n = Number(m[1])
  const sizeOf = (s: GameDefinition['components'][number]): number => {
    const lens = Object.values(s.product ?? {}).map(v => v.length)
    const combos = lens.reduce((a, b) => a * b, 1)
    const items = (s.items ?? []).reduce((acc, it) => acc + Math.max(0, it.count ?? s.count ?? 1), 0)
    return items > 0 && lens.length === 0 ? items : combos * Math.max(0, s.count ?? 1) + items
  }
  let at = 0
  for (const s of def.components.filter(x => x.scope !== 'player')) {
    const size = sizeOf(s)
    if (n <= at + size) return s.id
    at += size
  }
  const per = def.components.filter(x => x.scope === 'player')
  for (let p = 0; p < Math.max(players, 1); p++) {
    for (const s of per) {
      const size = sizeOf(s)
      if (n <= at + size) return s.id
      at += size
    }
  }
  return null
}

/** The items of one kind, in list order. */
export function itemsOfKind(def: GameDefinition, kind: ThingKind): { id: string }[] {
  const sec = sectionOf(kind)
  return sec ? listOf(def, sec.root) : []
}
