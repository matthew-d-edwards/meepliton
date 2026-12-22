// The Workshop's six sections: which things live where, and how a definition path maps to a section.
// Plan: docs/ui-plans/workshop-sections.md section 2.
import type { SectionIconName } from './icons'
import type { Thing, ThingKind } from './model'

export type SectionId = 'start' | 'board' | 'rules' | 'look' | 'try' | 'share'

export const SECTION_IDS: SectionId[] = ['start', 'board', 'rules', 'look', 'try', 'share']

export interface SectionMeta {
  id: SectionId
  /** The words on the rail, the section's h2 and the page title. */
  label: string
  /** One word for the phone tab row, where six tabs share the width. */
  short: string
  icon: SectionIconName
  /** Ctrl+Shift+{shortcut} switches to the section. */
  shortcut: number
  /** One line for screen readers and the shortcuts list. */
  blurb: string
}

export const SECTION_META: Record<SectionId, SectionMeta> = {
  start: { id: 'start', short: 'Game', label: 'Game', icon: 'start', shortcut: 1, blurb: 'Name, description and players' },
  board: { id: 'board', short: 'Board', label: 'Board & pieces', icon: 'board', shortcut: 2, blurb: 'The table: pieces, places and boards' },
  rules: { id: 'rules', short: 'Rules', label: 'Rules', icon: 'rules', shortcut: 3, blurb: 'Stages, actions, rules, values and questions' },
  look: { id: 'look', short: 'Look', label: 'Look', icon: 'look', shortcut: 4, blurb: 'Pictures, colours and icons' },
  try: { id: 'try', short: 'Try it', label: 'Try it', icon: 'try', shortcut: 5, blurb: 'Play the game from every seat to test it' },
  share: { id: 'share', short: 'Share', label: 'Share', icon: 'share', shortcut: 6, blurb: 'Who can see it, options and add-ons' },
}

export function parseSection(v: string | null | undefined): SectionId | null {
  return SECTION_IDS.find(s => s === v) ?? null
}

/** The section that owns each kind of thing (a `game` selection stays where it is unless a field path says otherwise). */
export const SECTION_OF_KIND: Record<ThingKind, SectionId> = {
  game: 'start',
  piece: 'board', place: 'board', board: 'board', space: 'board',
  stage: 'rules', action: 'rules', rule: 'rules', prompt: 'rules', value: 'rules', routine: 'rules', calc: 'rules',
  option: 'share',
}

const ROOT_SECTION: Record<string, SectionId> = {
  meta: 'start',
  components: 'board', zones: 'board', boards: 'board', table: 'board',
  phases: 'rules', actions: 'rules', rules: 'rules', prompts: 'rules', vars: 'rules', procedures: 'rules', functions: 'rules', setup: 'rules', result: 'rules',
  style: 'look', view: 'look', assets: 'look',
  options: 'share', extends: 'share', remove: 'share',
}

/** Turn comfort lives in Rules: taking moves back, ending a turn, "are you sure?". */
const COMFORT_META = /^meta\.(undo|confirm|endTurn|endMode)\b/

/** Which section a definition path belongs to (`actions[2].require` is Rules, `style.background` is Look). */
export function sectionForPath(path: string): SectionId {
  if (COMFORT_META.test(path)) return 'rules'
  const root = /^[A-Za-z]+/.exec(path)?.[0] ?? ''
  return ROOT_SECTION[root] ?? 'start'
}

/**
 * Where selecting a thing should take you, or null to stay in the current section.
 * A `game` selection with no field path means "nothing in particular", so it stays put.
 */
export function sectionForThing(t: Thing, focusPath?: string, current?: SectionId): SectionId | null {
  if (t.kind === 'game') return focusPath ? sectionForPath(focusPath) : null
  // A value on the table opens its details there; from anywhere else it lives in Rules.
  if (t.kind === 'value' && current === 'board') return null
  // In Try it every thing opens in the details beside the table: the test is not left.
  if (current === 'try') return null
  return SECTION_OF_KIND[t.kind]
}

/** Kinds whose details open in the drawer. The game itself and options are edited inline in Start and Share, and everything in Rules is edited in its own wide main area (no drawer there). */
export const DRAWER_KINDS: ReadonlySet<ThingKind> = new Set<ThingKind>(['piece', 'place', 'board', 'space'])
export const opensDrawer = (t: Thing, section?: SectionId): boolean => DRAWER_KINDS.has(t.kind) || (t.kind === 'value' && section === 'board') || (section === 'try' && t.kind !== 'game' && t.kind !== 'option')

const KINDS: ThingKind[] = ['game', 'piece', 'place', 'board', 'space', 'value', 'stage', 'action', 'rule', 'routine', 'calc', 'option', 'prompt']

/** `piece:men` back into a Thing (the `thing` search parameter). Null when it is not one. */
export function thingFromKey(key: string | null | undefined): Thing | null {
  if (!key) return null
  const at = key.indexOf(':')
  if (at < 0) return null
  const kind = key.slice(0, at) as ThingKind
  const id = key.slice(at + 1)
  return KINDS.includes(kind) && kind !== 'game' && id ? { kind, id } : null
}

/** What the Workshop remembers per game per browser (localStorage `meepliton.workshop.ui.{id}`). */
export interface StoredUi {
  section: SectionId | null
  /** The last thing selected in each section, as `kind:id`. */
  last: Partial<Record<SectionId, string>>
  drawerOpen: boolean
  /** The rule card that is expanded in Rules (an action id), or null. */
  rulesExpanded: string | null
  /** Whether the Things list beside the board is open; null until the person chooses. */
  boardListOpen: boolean | null
}

export const EMPTY_UI: StoredUi = { section: null, last: {}, drawerOpen: true, rulesExpanded: null, boardListOpen: null }

export function loadUi(id: string): StoredUi {
  try {
    const raw = localStorage.getItem(`meepliton.workshop.ui.${id}`)
    if (!raw) return EMPTY_UI
    const v = JSON.parse(raw) as Partial<StoredUi>
    return {
      section: parseSection(v.section ?? null),
      last: v.last && typeof v.last === 'object' ? v.last : {},
      drawerOpen: v.drawerOpen !== false,
      rulesExpanded: typeof v.rulesExpanded === 'string' ? v.rulesExpanded : null,
      boardListOpen: typeof v.boardListOpen === 'boolean' ? v.boardListOpen : null,
    }
  } catch { return EMPTY_UI }
}

export function saveUi(id: string, ui: StoredUi): void {
  try { localStorage.setItem(`meepliton.workshop.ui.${id}`, JSON.stringify(ui)) } catch { /* storage full or blocked: ignore, as for the other keys */ }
}
