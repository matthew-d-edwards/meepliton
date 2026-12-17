// The section shell's switch, and the one props type every section receives.
// Plan: docs/ui-plans/workshop-sections.md. Each section lives in its own file in this folder so they can be built in
// parallel; the shell (`WorkshopPage.tsx`) owns state and passes it down through `SectionProps`.
import type { Diagnostic, ExpansionInfo, GameDefinition, OptionDef, OptionValue } from '../../../../engine/types'
import type { DefinitionEditor } from '../../useDefinitionEditor'
import type { OptionValues } from '../../options'
import type { Cmd } from '../commands'
import type { ArtRequest } from '../ctx'
import type { Thing } from '../model'
import type { SectionId } from '../sectionMap'
import type { PreviewState } from '../usePreview'
import type { TryState } from '../useTry'
import type { JumpToSource } from '../TryInsight'
import type { CheckEntry, StuckCheck } from '../stuckCheck'
import { BoardSection } from './BoardSection'
import { LookSection } from './LookSection'
import { RulesSection } from './RulesSection'
import { ShareSection } from './ShareSection'
import { StartSection } from './StartSection'
import { TrySection } from './TrySection'

/**
 * Everything a section needs. A section file is `function XSection(props: SectionProps)`; it renders a
 * `<SectionHeader section={props.section}>` first (that is the section's h2, and where focus lands on switch) and then
 * its body inside the shell's `<main>`. Sections never fetch, never call SignalR and never write localStorage: they use
 * these members. Deeper components may also use `useWorkshop()` (selection, menus, problems, drag state) and
 * `useDesigner()` (read-only flag, catalog, base game, focus requests), as the existing cards do.
 *
 * Edits: `commit(label, cmd)` for named commands (one undo step; selects and focuses what the command says),
 * `update(fn)` for free-form edits from a field (coalesced per selected thing, follows renames),
 * `applyDef(next, label)` for replacing the whole definition. All of them undo.
 */
export interface SectionProps {
  /** Which section this is. */
  section: SectionId

  // ── The game ──
  /** The game's id (the route id). */
  gameId: string
  /** The definition being edited, as saved plus unsaved edits. */
  def: GameDefinition
  /** The base game when `def` is an add-on (null otherwise, or while it loads). */
  base: GameDefinition | null
  /** Set when the base game could not be opened. */
  baseProblem: string | null
  /** True when nothing can be changed (an example, a tester, a viewer). */
  readOnly: boolean
  /** True while there are edits that are not saved yet. */
  dirty: boolean
  /** The signed-in person's role on this game. */
  role: DefinitionEditor['myRole']
  isExample: boolean
  /** The owner and editors may change who sees the game. */
  canShare: boolean
  /** "Make an add-on" is offered. */
  canMakeAddOn: boolean

  // ── Problems ──
  diagnostics: Diagnostic[]
  errorCount: number
  /** Open the problems list in the bar. */
  showProblems: () => void
  /** Go to a problem: switches section if it lives elsewhere, then focuses the field. */
  jumpToProblem: (path: string) => void
  /** Validate now and resolve with the problems. */
  validateNow: () => Promise<Diagnostic[]>

  // ── Selection and navigation ──
  /** The selected thing (global; each section remembers its own last one for you). */
  selected: Thing
  /** Select a thing. Switches to the section that owns it, opens the drawer when it has details, and focuses `focus` (a definition path) when given. */
  select: (t: Thing, focus?: string) => void
  /** Switch section. Focus moves to the new section's heading. */
  goSection: (s: SectionId) => void
  /** The details drawer. `open` is the person's choice; it only shows while the selected thing has details. */
  drawer: { open: boolean; setOpen: (open: boolean) => void }

  // ── Edits and messages ──
  commit: (label: string, cmd: Cmd) => boolean
  update: (fn: (d: GameDefinition) => GameDefinition) => void
  applyDef: (next: GameDefinition, label: string, coalesce?: string) => void
  /** Say something through the polite live region (screen readers). */
  announce: (msg: string) => void
  /** Show a short message in the toast (not live: pair it with `announce` when it matters). */
  toast: (text: string) => void

  // ── Art and patterns ──
  /** Pictures dropped or pasted: uploads them and applies them to `target` (or the table background when null). */
  addFiles: (files: File[], target: Thing | null) => void
  /** Open one of the art dialogs. */
  openArt: (req: ArtRequest) => void
  /** Open the ready-made patterns dialog, optionally on one pattern. */
  openRecipes: (recipeId?: string) => void

  // ── Remembered per game, per browser (saved for you) ──
  ui: {
    /** The action card that is expanded in Rules, or null. */
    rulesExpanded: string | null
    setRulesExpanded: (actionId: string | null) => void
    /** Whether the Things list beside the board is open. */
    boardListOpen: boolean
    setBoardListOpen: (open: boolean) => void
  }

  // ── Starting out ──
  /** The "How would you like to start?" starters for a blank game. `visible` is false once dismissed or when the game is not blank. */
  starters: { visible: boolean; error: string | null; apply: (starterId: string) => void; dismiss: () => void }
  /** True once the person has opened Try it in this visit (for the Start checklist). */
  tried: boolean

  // ── The settings the table is drawn with (options and add-ons) ──
  settings: {
    options: OptionDef[]
    values: OptionValues
    setValue: (id: string, v: OptionValue) => void
    /** Add-ons that can be switched on for this game (empty for an add-on being edited). */
    addOns: ExpansionInfo[]
    ticked: string[]
    toggleAddOn: (id: string) => void
  }

  // ── The live table in Board & pieces ──
  table: {
    preview: PreviewState
    seat: number
    seats: number
    setSeat: (n: number) => void
    reshuffle: () => void
    /** Arrange mode (replaces the canvas). */
    arranging: boolean
    setArranging: (on: boolean) => void
    /** Edit the table layout as one undo step per label. */
    arrange: (fn: (d: GameDefinition) => GameDefinition, label?: string) => void
  }

  // ── Try it ──
  trying: {
    state: TryState
    /** How many seats the try has. */
    players: number
    playerRange: [number, number]
    setPlayers: (n: number) => void
    /** Go to the rule or action a line of "What happened" came from (switches to Rules). */
    jumpToSource: JumpToSource
  }
  /** The "can it get stuck?" check. */
  check: { check: StuckCheck; entries: CheckEntry[]; finding: boolean; message: string | null; showMeOne: (players: number) => void; stop: () => void }

  // ── Play, share and add-ons ──
  play: { request: () => void; playing: boolean; error: string | null }
  sharing: { visibility: DefinitionEditor['visibility']; allowCopy: boolean; setLocal: DefinitionEditor['setSharingLocal'] }
  addOn: {
    /** Add-ons of this game the person may use. */
    expansions: ExpansionInfo[]
    /** Ask first ("Make an add-on" dialog). */
    ask: () => void
    make: () => Promise<void>
    making: boolean
    error: string | null
  }
}

/** The section on screen. One case per section; each section is its own file. */
export function SectionView(props: SectionProps) {
  switch (props.section) {
    case 'start': return <StartSection {...props} />
    case 'board': return <BoardSection {...props} />
    case 'rules': return <RulesSection {...props} />
    case 'look': return <LookSection {...props} />
    case 'try': return <TrySection {...props} />
    case 'share': return <ShareSection {...props} />
  }
}
