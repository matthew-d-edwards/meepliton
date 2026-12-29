// Shared TypeScript types for the data-driven game engine.
// Source of truth: docs/specs/engine-core-format.md — keep the two in step.

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

// ── Rule AST (format reference, section 1) ───────────────────────────────────

export type Expr =
  | number
  | boolean
  | null
  | string // source text (parsed by the server) — string literals are `lit` nodes
  | { op: 'lit'; value: string; id?: string; note?: string }
  | { op: 'ref'; name: string; id?: string; note?: string }
  | { op: 'get'; target: Expr; prop: string; id?: string; note?: string }
  | { op: 'binary'; operator: string; left: Expr; right: Expr; id?: string; note?: string }
  | { op: 'unary'; operator: string; operand: Expr; id?: string; note?: string }
  | { op: 'cond'; if: Expr; then: Expr; else: Expr; id?: string; note?: string }
  | { op: 'list'; items: Expr[]; id?: string; note?: string }
  | { op: 'call'; fn: string; args: (Expr | Lambda)[]; id?: string; note?: string }

export interface Lambda { op: 'lambda'; param: string; body: Expr }

export type Stmt =
  | { op: 'var'; name: string; value: Expr; id?: string; note?: string }
  | { op: 'assign'; target: Expr; value: Expr; id?: string; note?: string }
  | { op: 'if'; cond: Expr; then: Stmt[]; else?: Stmt[]; id?: string; note?: string }
  | { op: 'foreach'; var: string; in: Expr; do: Stmt[]; id?: string; note?: string }
  | { op: 'do'; fn: string; args: Expr[]; id?: string; note?: string }

/** A script slot holds either an AST statement list or source text. */
export type Script = Stmt[] | string

// ── Definition (section 2) ───────────────────────────────────────────────────

/**
 * Section 22: editor data the engine never reads or plays. Saved and returned by the designer API as is; at most 128 KB.
 * The block builder owns the shape inside (see docs/ui-plans/workshop-make-by-doing.md, section 1).
 */
export interface BuilderBlock {
  id: string
  /** Registry key, such as `mech.drawup`. */
  kind: string
  /** The settings the block was made with. */
  set: Record<string, Json>
  /** What the block generated, so it can be replaced in place. `stmts` are setup statement ids like `bld:b3:0`. */
  owns: { actions?: string[]; rules?: string[]; functions?: string[]; vars?: string[]; stmts?: string[]; /** The block wrote `result.score`. */ result?: boolean }
  /** Hash of the generated output; a mismatch means it was edited by hand. */
  sig: string
}

export interface BuilderMeta {
  v: 1
  /** For example `{ grid: ['n', 's'] }`: which way each seat moves on a board. */
  facing?: Record<string, string[]>
  /** What each input of a calculation stands for, so the editor offers the right menus: `{ jumps: { piece: 'piece' } }`. */
  inputs?: Record<string, Record<string, 'piece' | 'player' | 'space'>>
  /** By number column: the best total the designer gave with the cards ("not over"), and where a place that draws by itself stops. */
  totals?: Record<string, { limit: number; stop: number }>
  blocks: BuilderBlock[]
}

export interface GameDefinition {
  schemaVersion: 5
  /** Section 22. Never played; absent from what a table stores. */
  builder?: BuilderMeta
  meta: {
    name: string
    description: string
    minPlayers: number
    maxPlayers: number
    teams?: 'none' | 'seatParity'
    /** Section 20.2: taking moves back. */
    undo?: UndoMode
    /** Section 20.5: `last` asks only before a move that ends the turn or the game. */
    confirm?: ConfirmMode
  }
  components: ComponentSet[]
  boards?: BoardDef[]
  zones: ZoneDef[]
  vars: VarDef[]
  functions?: FunctionDef[]
  procedures?: ProcedureDef[]
  /** Section 20.5: questions the game can ask a player. */
  prompts?: PromptDef[]
  rules?: RuleDef[]
  result?: { score?: Expr }
  setup?: Script
  phases: PhaseDef[]
  actions: ActionDef[]
  view?: {
    card?: {
      /** Section 19.2: `plain`, `framed` or `art` (or an expression giving one); `back` is the picture of a hidden piece; `size` is s, m, l or xl. */
      face?: Expr; back?: Expr; size?: Expr
      /** Written on the back of a piece the viewer is not shown. */
      backLabel?: Expr
      label?: Expr; color?: Expr; image?: Expr; outline?: Expr; aspect?: Expr; rotation?: Expr; shape?: Expr
      /** Section 14.4: a list of values drawn as parts of the face (symbols, pips...). */
      parts?: Expr
      /** Section 14.4: a lambda text such as `s => "sym-" + s` giving the picture of one part. */
      partImage?: Expr
      /** Section 14.4: a lambda text giving the label of one part. */
      partLabel?: Expr
      /** Section 40.1: what the face shows, each with where, how and the value. */
      shows?: { at?: ShowAt; as?: ShowAs; value: Expr; image?: Expr }[]
      detail?: Expr; mark?: Expr
    }
    link?: { color?: Expr; label?: Expr }
    status?: Expr
  }
  assets?: AssetRef[]
  style?: StyleDef
  /** Section 15.4: choices the host makes when a table is created. */
  options?: OptionDef[]
  /** Section 16.3: the id of the base game; makes this definition an expansion. */
  extends?: string
  /** Section 16.3 (expansions only): base elements taken out, written `section/id`. */
  remove?: string[]
  /** Section 18: where things go on screen. Absent = the automatic layout. */
  table?: TableDef
}

/** Section 18.2, as written in a definition (the projection is `TableView`). */
export interface TableDef {
  areas?: { show: string; col: number; row: number; w?: number; h?: number }[]
  phone?: string[]
  playerPanel?: string[]
  group?: { id: string; label: string; show: string[]; tabs?: boolean }[]
  /** Section 23: the free table. When present, the four keys above are not used by the renderer. */
  widgets?: WidgetDef[]
}

// ── The free table (section 23) ──────────────────────────────────────────────

export type WidgetType =
  | 'board' | 'zone' | 'tabs' | 'me' | 'players' | 'value' | 'values' | 'turn'
  | 'title' | 'clock' | 'log' | 'actions' | 'button' | 'text' | 'picture'

export type WidgetSeat = 'me' | 'others' | 'all'
export type WidgetFit = 'fit' | 'scroll'
export type WidgetLayer = 'back' | 'front'

/** A rectangle on the table grid, in whole cells, counted from 1. */
export interface WidgetRect { x: number; y: number; w: number; h: number }
/** A rect, or `hide`: not drawn in that layout. Absent (undefined) = derived or placed by the new-widget rule. */
export type WidgetPlacement = WidgetRect | 'hide'

/** Section 23.1, as written in a definition. `type` is a plain string: an unknown one is passed on and draws nothing. */
export interface WidgetDef {
  id: string
  type: string
  /** Zone, board, var or action id (or `$undo` / `$endTurn`), per type. */
  of?: string
  seat?: WidgetSeat
  /** Heading text; `false` = no heading (still the accessible name). */
  label?: string | false
  frame?: 'panel' | 'plain'
  fit?: WidgetFit
  layer?: WidgetLayer
  /** Wide layout: 24 columns. Absent = derived or placed by the new-widget rule. */
  wide?: WidgetPlacement
  /** Phone layout: 8 columns. */
  phone?: WidgetPlacement
  /** `tabs`, `me`, `players`, `values`: which things it shows. */
  show?: string[]
  /** `turn`: false hides the status line. */
  status?: boolean
  /** `text` */
  text?: string
  /** `picture`: the asset name. */
  image?: string
  alt?: string
  /** Section 16.2 */
  when?: Expr
  settle?: 'always' | 'turnEnd'
}

/** Section 23.3: a widget as the view carries it. A picture's `image` is an asset reference. */
export type WidgetView = Omit<WidgetDef, 'image' | 'when'> & { image?: { id: string; cell?: ImageCell } }

// ── Options, variants and expansions (sections 15.4, 16) ─────────────────────

export type OptionValue = string | number | boolean

export interface OptionDef {
  id: string
  label: string
  kind: 'choice' | 'number' | 'toggle'
  /** kind choice */
  choices?: { value: string; label: string }[]
  /** kind number */
  min?: number
  max?: number
  default: OptionValue
}

/** Section 16.4: an expansion the caller may use with a game. */
export interface ExpansionInfo { id: string; name: string; ownerName: string | null; isValid: boolean }

/** What the host chose when starting a table (section 16.4). */
export interface TableSetupRequest { options: Record<string, OptionValue>; expansions: string[] }

/** Section 15.1: one thing a player gives when doing an action. */
export type ParamKind = 'pick' | 'pickMany' | 'order' | 'number' | 'amounts' | 'text'

/** Section 15.1 parameter. A number has no `from`. */
export interface ActionParamDef {
  name: string
  label?: string
  kind?: ParamKind
  from?: Expr
  min?: Expr
  max?: Expr
  maxLength?: number
  oneOf?: Expr
  /** A walked order (29.2): `start` in place of `from`; `next` in place of `via`. */
  start?: Expr
  via?: Expr
  next?: Expr
  stop?: Expr
  end?: Expr
  revisit?: boolean
  /** An `amounts` parameter: the most of one kind (a value, a lambda, or `{ min, max }`). */
  each?: Expr | { min?: Expr; max?: Expr }
}

/** Section 15.2: named behaviour carried by a piece type or a single item. */
export type AbilityMap = Record<string, Script | Expr>

export interface PieceRuleDef {
  id: string
  on: RuleEvent
  action?: string
  timer?: string
  /** Section 21.2: for `changed`, one of the piece's own values. */
  of?: string
  /** Section 35.3: for a phase event, only this phase. */
  phase?: string
  if?: Expr
  do: Script
  /** Section 15.5: the message when a `check` piece rule refuses an action. */
  deny?: string
  when?: Expr
  /** Standing rules only: `turnEnd` waits for the end of the turn. */
  settle?: 'always' | 'turnEnd'
}

/** Section 15.2: one named piece inside a piece type (a single card, building...). */
export interface ItemDef {
  id: string
  /** Section 14.3: a property may hold a list (`"symbols": ["sun", "key"]`). */
  props?: Record<string, PropValue | PropValue[]>
  /** Copies of this item (default: the piece type's `count`). */
  count?: number
  abilities?: AbilityMap
  rules?: PieceRuleDef[]
  modifiers?: Record<string, Expr>
  when?: Expr
  /** The board spaces these pieces start on (`board@row,col`); a list is by seat, for a player's own pieces. */
  at?: string | string[]
}

/** Section 19.1: one image that holds a grid of pictures. */
export interface SheetDef { cols: number; rows: number; gap?: number; margin?: number; names?: string[] }
/** Section 19.6: `width` and `height` are the pixel size of the image, copied by the designer from the upload answer. */
export interface AssetRef { name: string; id: string; width?: number; height?: number; sheet?: SheetDef }

export type ThemeFont = 'sans' | 'serif' | 'mono' | 'display' | 'rounded' | 'slab' | 'hand' | 'poster' | 'classic'

export interface ThemeDef {
  background?: string
  surface?: string
  text?: string
  accent?: string
  cardFace?: string
  cardText?: string
  cardBack?: string
  font?: ThemeFont
  /** Section 40.3: how the table's surface, and the back of a piece without a picture, is drawn. */
  pattern?: ThemePattern
  backPattern?: ThemePattern
}

export interface StyleDef {
  theme?: ThemeDef
  /** Asset names (see `assets`). */
  backgroundImage?: string
  cardBackImage?: string
  boards?: Record<string, BoardStyleDef>
  /** Section 19.3: `:word:` in text is drawn as this picture (`name` or `name#cell`). */
  icons?: Record<string, string>
  /** Section 19.4: a mat picture behind a place. */
  zones?: Record<string, { image?: string; fit?: Exclude<PictureFit, 'tile'>; frame?: boolean; title?: boolean }>
  /** Section 40.4: the picture the game is listed with (an asset name). */
  cover?: string
}

/** Section 41.1: how each space of a board is drawn. Default filled. */
export type SpaceShape = 'filled' | 'outline' | 'round'
/** Where a space's words go. Default below. */
export type LabelAt = 'below' | 'above' | 'center'
/** The part of a board's picture its spaces are laid in: x, y, width, height in percent. */
export type Area = [number, number, number, number]
/** Section 41.3: how a value is drawn: its number, a die face, a marker on a track, that many tokens, or not at all. */
export type ValueDisplay = 'value' | 'none' | 'die' | 'track' | 'tokens'

export interface BoardStyleDef {
  shape?: SpaceShape
  labelAt?: LabelAt
  area?: Area
  /** Default true: the place is drawn in a frame, and its name is written. */
  frame?: boolean
  title?: boolean
  image?: string
  showGrid?: boolean
  fit?: PictureFit
  showSpaces?: 'always' | 'hover' | 'never'
  showLinks?: boolean
  showLabels?: boolean
}

export interface ComponentSet {
  /** Its pieces start turned face down (section 33.2). */
  faceDown?: boolean
  id: string
  zone: string
  product?: Record<string, (string | number | boolean)[]>
  props?: Record<string, string | number | boolean>
  /** Per-piece values that rules may change (section 33.1). */
  vars?: ValueDef[]
  count?: number
  /** `player`: one set per player; instances get a read-only `owner` property. */
  scope?: ZoneScope
  /** Section 15.2: single named pieces of this type, each able to override abilities. */
  items?: ItemDef[]
  /** Section 15.2: defaults for every piece of this type. */
  abilities?: AbilityMap
  rules?: PieceRuleDef[]
  modifiers?: Record<string, Expr>
  /** Section 16.2: only included when this is true. */
  when?: Expr
}

export type PropValue = string | number | boolean

// ── Declared values, questions, turn comfort and input mappings (sections 20, 21) ──

/** Section 21.1: what a changeable value may hold. `any` (the old bare form) has no `type`. */
export type PropertyType = 'number' | 'choice' | 'toggle' | 'text' | 'player' | 'piece' | 'place' | 'list' | 'any'
export interface PropertyDecl {
  type?: PropertyType
  min?: number
  max?: number
  step?: number
  clamp?: boolean
  values?: (string | number)[]
  labels?: Record<string, string>
  maxLength?: number
  /** `piece` only: the piece type it must be. */
  kind?: string
  /** `list` only: what each entry is, and the most entries. */
  of?: PropertyType | PropertyDecl
  initial?: Json
}

export type UndoMode = 'none' | 'step' | 'turn'
export type ConfirmMode = 'none' | 'last'
export type EndTurnDef = 'auto' | 'manual' | { mode?: 'auto' | 'manual'; anytime?: boolean; do?: Script; prompt?: string }

export interface ActionInputDef {
  drag?: { piece: string; to: string }
  key?: string
  gesture?: 'doubleClick' | 'longPress'
  /** The button is pressed first, then what it offers is clicked. */
  button?: true
}

export interface PromptChoiceDef { id: string; label?: string; image?: string; do?: Script }
export interface PromptPickDef { from: Expr; count?: Expr; min?: Expr; max?: Expr }
/** Section 20.5/20.6: a question the game asks. Either `choices`, or one of `pick`, `order`, `number`, `entry` plus a `do`. */
export interface PromptDef {
  id: string
  params?: string[]
  text: Expr
  show?: Expr
  choices?: PromptChoiceDef[]
  pick?: PromptPickDef
  order?: PromptPickDef
  number?: { min: Expr; max: Expr }
  entry?: { maxLength?: number; oneOf?: Expr }
  do?: Script
  blocks?: boolean
  public?: boolean
  timeLimit?: Expr
  onTimeout?: string | Script
  onEmpty?: Script
  when?: Expr
}

export type BoardGenerator =
  | { kind: 'grid'; rows: number; cols: number; diagonals?: boolean; corners?: boolean; sides?: boolean; /** Section 39 */ grows?: boolean }
  | { kind: 'hex'; rows: number; cols: number; corners?: boolean; sides?: boolean; grows?: boolean }
  | { kind: 'track'; count: number; loop?: boolean; /** Spaces drawn in a row; ten at most when left out. */ perRow?: number }

/** `point` (section 27.5): a small round target drawn above the area spaces; corners of a generated board. */
export type SpaceOutline = 'rect' | 'round' | 'hex' | 'none' | 'point'

/** Section 26: `{ id, off: true }` in a board's `spaces` or `links` takes a generated space or link out (nothing else on the entry counts). */
export interface HoleEntry { id: string; off: true }

/** A board is spaces and links; generators only write them for you (section 12). */
export interface BoardDef {
  id: string
  label?: string
  aspect?: number
  drawLinks?: boolean
  linkPlaces?: boolean
  /** Section 35.2: the link kinds, in the order they turn clockwise (for a board built by hand). */
  directions?: string[]
  /** Section 32.2: whose it is, and who sees the pieces; the same two settings as a zone. Default `shared`, `public`. */
  scope?: ZoneScope
  visibility?: ZoneVisibility
  /** Section 15.2: rules of the pieces here are switched on. */
  live?: boolean
  /** Section 16.2 */
  when?: Expr
  /** Section 18.1: how it is drawn. Default `pieces`. */
  display?: DisplayMode
  /** Section 33.1: changeable values of each space, and of each link with `on: 'link'` (after the space values). */
  vars?: ValueDef[]
  /** Section 33.2: who is told how many pieces each place holds. */
  counts?: ValueVisibility
  generate?: BoardGenerator
  /** How each space is drawn, with `space` bound (section 12.3). */
  view?: { space?: { color?: Expr; image?: Expr; label?: Expr; /** Section 41.2: what is written, when that is less than the label says. */ name?: Expr } }
  /** Entries `{ id, off: true }` switch a generated space off (section 26); see `HoleEntry`. */
  spaces?: { id: string; label?: string; x: number; y: number; w?: number; h?: number; outline?: SpaceOutline; color?: string; props?: Record<string, PropValue>; initial?: Record<string, Json> }[]
  /** `draw` says whether this link is drawn (section 25.4); `initial` its starting values (section 33.1). */
  links?: { id?: string; from: string; to: string; draw?: boolean; kind?: string; oneWay?: boolean; place?: boolean; props?: Record<string, PropValue>; initial?: Record<string, Json> }[]
}

export type ZoneScope = 'shared' | 'player'
export type ZoneVisibility = 'public' | 'owner' | 'hidden' | 'top'
export type ZoneLayout = 'pile' | 'row' | 'fan'

export interface ZoneDef {
  id: string
  label?: string
  scope: ZoneScope
  visibility: ZoneVisibility
  layout?: ZoneLayout
  /** Section 15.2: rules of the pieces here are switched on. */
  live?: boolean
  /** Section 16.2 */
  when?: Expr
  /** Section 18.1: how it is drawn. Default `pieces`. */
  display?: DisplayMode
  /** Section 33.1: changeable values of the place. */
  vars?: ValueDef[]
  /** Section 33.2: who is told how many pieces it holds. */
  counts?: ValueVisibility
}

export type ValueVisibility = 'public' | 'owner' | 'hidden'

/** Section 33.1: one value on a piece type, a zone or a board; `on: 'link'` (boards only) makes it a value of each link. */
export interface ValueDef extends PropertyDecl {
  id: string
  label?: string
  show?: boolean
  on?: 'space' | 'link'
  visibility?: ValueVisibility
}

export interface VarDef extends PropertyDecl {
  id: string
  scope: ZoneScope
  initial?: Json
  /** A derived variable: recalculated when read, never assigned. */
  compute?: Expr
  visibility?: ValueVisibility
  label?: string
  show?: boolean
  /** Section 18.1: `none` keeps the value in the game but does not draw it. */
  display?: ValueDisplay
  /** Section 19.3: a picture drawn beside the number (`name` or `name#cell`). */
  icon?: string
  /** Section 16.2 */
  when?: Expr
}

export interface FunctionDef { id: string; params: string[]; body: Expr; /** Section 16.2 */ when?: Expr }

export interface PhaseDef {
  id: string
  label?: string
  /** An expression yielding a player or a list of players; "current" and "all" are shorthands. */
  active?: Expr
  mode?: 'turns' | 'simultaneous'
  prompt?: string
  /** Section 35.3: what happens to this phase (`entered`, `left`, `resumed`, `resolved`, `timeout`); each rule is about this phase. */
  rules?: PhaseRuleDef[]
  resolveOrder?: Expr
  actions?: string[]
  /** Section 15.3: seconds allowed, as an expression. */
  timeLimit?: Expr
  /** Section 20.3: how a turn ends in this stage. */
  endTurn?: EndTurnDef
  /** Section 20.5 */
  confirm?: ConfirmMode
  /** Section 16.2 */
  when?: Expr
}

/** `check` (section 15.5): a standing prohibition; it refuses an action when `if` is true, with the `deny` message. */
export type PhaseEvent = 'entered' | 'left' | 'resumed' | 'resolved' | 'timeout'
export type RuleEvent = 'moved' | 'changed' | 'acted' | 'turn' | 'started' | 'always' | 'timer' | 'check' | PhaseEvent

/** Section 35.3: a rule on a phase; `id` is optional there (it reads `<phase>.<on>`). */
export interface PhaseRuleDef { id?: string; on: PhaseEvent; if?: Expr; do: Script; when?: Expr }

export interface RuleDef {
  id: string
  on: RuleEvent
  /** Section 21.2: for `changed`, a declared value (`units.wounded`, `player.morale`) or a watched expression. */
  of?: string
  /** Section 35.3: for a phase event, only this phase. */
  phase?: string
  /** For `acted`: only this action. */
  action?: string
  /** For `timer` (section 15.3): the clock's name. */
  timer?: string
  if?: Expr
  do: Script
  /** Section 15.5: the message shown when a `check` rule refuses an action. */
  deny?: string
  /** Section 16.2 */
  when?: Expr
}

export interface ProcedureDef { id: string; params: string[]; body: Script; /** Section 16.2 */ when?: Expr }

export interface ActionDef {
  id: string
  label: string
  params?: ActionParamDef[]
  require?: { when: Expr; message: string }[]
  effect: Script
  /** Section 20.1: `true` (a standard question) or a text expression. */
  confirm?: boolean | Expr
  /** Section 20.2: `false` means the action can never be taken back. */
  undo?: boolean
  /** Section 21.3: how players do it other than pressing its button. */
  input?: ActionInputDef
  /** Section 16.2 */
  when?: Expr
}

// ── Dispatch envelope and projection (section 3) ─────────────────────────────

export interface CustomAction { type: string; params: Record<string, Json> }

export interface CustomView {
  engine: 1
  name: string
  phase: string
  phaseLabel: string
  prompt: string | null
  currentPlayerId: string | null
  activePlayerIds: string[]
  status: string | null
  players: PlayerView[]
  globals: VarView[]
  zones: ZoneView[]
  boards: BoardView[]
  style: StyleView
  legalActions: LegalAction[]
  /** Section 13.7: present only when this viewer has refused choices. */
  refusedActions?: RefusedAction[]
  /** Section 24: present only when this viewer's list of moves was cut short. */
  legalActionsCut?: 'count' | 'steps'
  /** Too much to work out for one table: some values are missing. */
  valuesCut?: boolean
  log: string[]
  /** Every line written so far, once `log` keeps only the last of them; absent before that. */
  logTotal?: number
  /** Section 41.6: faces the last move showed this viewer and hid again; `at` is a zone, space or link key, `seq` this viewer's own count. */
  glimpsed?: { seq: number; pieces: { at: string; card: CardView }[] }
  mode: 'turns' | 'simultaneous'
  /** Simultaneous: who has locked in a choice. */
  submittedPlayerIds: string[]
  /** Simultaneous: the viewer's own pending choice. */
  mySubmission: LegalAction | null
  result: { winners: string[]; scores: Record<string, number> | null } | null
  /** The designer's arrangement of the table (section 18). Absent = automatic layout. */
  table?: TableView
  /** Running clocks (section 15.3). Absent when the game uses none. */
  timers?: TimerView[]
  /** When the current phase's time limit runs out (ISO time), if it has one. */
  phaseDueAt?: string | null
  /** Section 20.5: the viewer's own open questions, newest first. Only in games that declare prompts; only the newest carries choices or inputs. */
  prompts?: PromptView[]
  /** Section 20.5: other players' open questions (what is asked is there only when the prompt is public). */
  waitingOn?: WaitingOn[]
  /** Section 20.2: absent without undo; null for a player who is not acting; `available: false` (label null, steps 0) for the acting player with nothing to take back. */
  undo?: UndoView | null
}

/** A question the game asks the viewer. Answer with `{ type: '$answer', params: { prompt: id, [param]: <choice id | picked> } }`. */
export interface PromptView {
  id: string
  /** The declared prompt's id; `$confirm` (choices `yes` / `no`) and `$endTurn` (choices `end` / `back`) are built in. */
  promptId: string
  text: string
  dueAt?: string
  /** A piece (drawn with the question) or a place (named only). */
  show?: { id?: string; zone?: string; label: string; image?: ImageRef | null }
  /** The answer parameter that carries the pick: `choice` for buttons, `picked` for pieces and values. */
  param: 'choice' | 'picked'
  /** Newest prompt only. A pick prompt lists pieces: `id` is the piece id or an opaque `~token` for a hidden piece. */
  choices?: PromptChoice[]
  /** Number, order, text and many-pick prompts (newest only): described like a legal action's inputs. */
  inputs?: ActionInput[]
}

export interface PromptChoice { id: string; label: string; image?: ImageRef | null }

export interface WaitingOn { player: string; text?: string }

export interface UndoView { available: boolean; label: string | null; steps: number }

/** One cell of a sheet (section 19.1). `gap` and `margin` are pixels in the source image. */
export interface ImageCell {
  col: number; row: number; cols: number; rows: number; gap: number; margin: number
  /** Pixel size of the whole sheet; sent when gap or margin is not 0 so the cell can be placed before the image loads. */
  width?: number; height?: number
}

/**
 * A picture in a view (section 19.1): a whole uploaded image, or one cell of a sheet. The renderer also
 * accepts a bare asset id string wherever an ImageRef is typed (older servers); see `toImageRef`.
 */
export interface ImageRef { id: string; cell?: ImageCell }

export type PieceFace = 'art' | 'framed' | 'plain'
export type PieceSize = 's' | 'm' | 'l' | 'xl'
/** Section 40.1: where on a face something is shown, and how. */
export type ShowAt = 'face' | 'top' | 'center' | 'bottom' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
export type ShowAs = 'text' | 'badge' | 'symbols' | 'color' | 'image'
export interface ShownView { at: ShowAt; as: ShowAs; text?: string; count?: number; color?: string; image?: ImageRef }
/** Section 12.3 and 40.2. */
export type PieceShape = 'card' | 'wide' | 'square' | 'tile' | 'disc' | 'token' | 'block' | 'pawn' | 'die'
export type ThemePattern = 'plain' | 'felt' | 'linen' | 'wood' | 'paper' | 'slate' | 'dots' | 'stripes' | 'diamonds' | 'weave'
export type PictureFit = 'contain' | 'cover' | 'tile'

export interface VarView { id: string; label: string; value: Json; display?: ValueDisplay; /** The most it can be, for a track. */ max?: number; /** The least, for a track. */ min?: number; /** Section 19.3: drawn beside the number. */ icon?: ImageRef; /** Section 21.1: the words for the current value of a declared choice. */ valueLabel?: string; /** Section 13.2: a locked-in choice is about to write over it. */ pending?: boolean }

export interface PlayerView {
  id: string
  name: string
  seat: number
  team: number | null
  vars: VarView[]
}

export interface ZoneView {
  /** What the game writes on the backs of the pieces the viewer is not shown. */
  backLabel?: string
  key: string
  id: string
  label: string
  owner: string | null
  layout: ZoneLayout
  visibility: ZoneVisibility
  /** How the designer wants it drawn (section 18). Default "pieces". */
  display?: DisplayMode
  /** null when the viewer is not shown the count. */
  count: number | null
  /** bottom → top; null when the viewer may not see the cards. */
  cards: CardView[] | null
  /** Proposed (not in the spec yet): the back picture for this zone's hidden pieces; else `style.cardBackImage`. */
  back?: ImageRef
  /** Section 21.1: the zone's changeable values; only those this viewer is shown. */
  state?: Record<string, Json>
  /** The names to draw beside `state`'s ids, where the definition gives one. */
  stateLabels?: Record<string, string>
}

export interface BoardView {
  /** A looping track drawn as a ring, clockwise. */
  loop?: boolean
  /** One player's copy only (section 32.2): `id|<player>`. A shared board carries no key. */
  key?: string
  id: string
  /** The player whose copy this is; absent for a shared board. */
  owner?: string
  /** Sent when not public; then a space's or link's `cards` may be null for a viewer who may not look. */
  visibility?: ZoneVisibility
  label: string
  /** How the designer wants it drawn (section 18). Default "pieces". */
  display?: DisplayMode
  /** Width ÷ height of the board's box. */
  aspect: number
  spaces: SpaceView[]
  links: LinkView[]
}

export interface SpaceView {
  backLabel?: string
  key: string
  id: string
  label: string
  /** Section 41.2: what is written on the board for it, when that is less than `label` says. */
  name?: string
  /** Percentages of the board's box; x,y is the centre. */
  x: number
  y: number
  w: number
  h: number
  outline: SpaceOutline
  /** bottom → top; null when the viewer may not see the pieces (the count is still sent). */
  cards: CardView[] | null
  /** How many pieces are here (may exceed `cards.length` when some are hidden); null when the viewer is not shown it. */
  count?: number | null
  /** A palette name or hex colour for the space itself, when the game gives one. */
  color?: string | null
  /** Picture of the space itself. */
  image?: ImageRef | null
  /** Section 21.1: the space's changeable values; present only when its board declares some. */
  state?: Record<string, Json>
  /** The names to draw beside `state`'s ids, where the definition gives one. */
  stateLabels?: Record<string, string>
}

export interface LinkView {
  backLabel?: string
  /** Non-null when the link is a place (can hold pieces / be chosen). */
  key: string | null
  id: string
  /** Space ids. */
  from: string
  to: string
  kind: string
  label: string | null
  color: string | null
  /** Section 25.4: this link's own answer (a board's sides are drawn while its cell links are not). */
  drawn: boolean
  /** null when the viewer may not see the pieces. */
  cards: CardView[] | null
  count?: number | null
  /** Section 25.3: the link's declared values this viewer is shown. */
  state?: Record<string, Json>
  /** The names to draw beside `state`'s ids, where the definition gives one. */
  stateLabels?: Record<string, string>
}

export interface CardView {
  id: string
  label: string
  /** A palette name or a hex colour. */
  color: string
  /** Null for a text-only piece. */
  image: ImageRef | null
  /** Section 19.2: `art` fills the face with the image, `framed` puts the label beneath it. Absent (older servers) = plain. */
  face?: PieceFace
  /** Section 19.2: the picture when the viewer cannot see this piece's face. */
  back?: ImageRef
  /** Section 19.2: scales the piece relative to its zone's base size. Absent = m. */
  size?: PieceSize
  outline: 'rect' | 'round'
  /** Width ÷ height × 100. */
  aspect: number
  /** Quarter turns clockwise, 0–3 (drawing only). */
  rotation: number
  /** Section 40.2: the shape the look names, when it names one. */
  shape?: PieceShape
  /** Section 40.1: what the face shows in place of its label. */
  shows?: ShownView[]
  props: Record<string, Json>
  /** Longer text about this piece (what it does), shown apart from the label. Absent when there is none. */
  detail?: string
  /** A short state the face marks ("Crowned"): drawn as a corner dot and said after the name. */
  mark?: string
  /** Symbols or other parts shown on the face (section 14.4). Absent when there are none. */
  parts?: PartView[]
  /** Pieces sitting on this piece (section 14.1). Absent when there are none. */
  on?: CardView[]
}

export interface PartView {
  value: Json
  label: string
  /** Null for a text-only part. */
  image: ImageRef | null
}

export interface StyleView {
  theme: {
    background?: string; surface?: string; text?: string; accent?: string
    cardFace?: string; cardText?: string; cardBack?: string
    font?: ThemeFont
    pattern?: ThemePattern; backPattern?: ThemePattern
  }
  backgroundImage: ImageRef | null
  cardBackImage: ImageRef | null
  boards: Record<string, BoardStyleView>
  /** Section 19.3: `:word:` in text is drawn as this picture. */
  icons?: Record<string, ImageRef>
  /** Section 19.4: a mat picture behind a zone's pieces. */
  zones?: Record<string, ZoneStyleView>
}

export interface BoardStyleView {
  image: ImageRef | null
  showGrid: boolean
  /** Default contain. */
  fit?: PictureFit
  /** Default always. `never` and `hover` both hide the spaces until hovered, focused or chosen. */
  showSpaces?: 'always' | 'hover' | 'never'
  /** Default true. */
  showLinks?: boolean
  /** Default true. */
  showLabels?: boolean
  shape?: SpaceShape
  labelAt?: LabelAt
  area?: Area
  frame?: boolean
  title?: boolean
}

export interface ZoneStyleView { image: ImageRef | null; fit?: Exclude<PictureFit, 'tile'>; frame?: boolean; title?: boolean }

export interface LegalAction {
  type: string
  label: string
  params: Record<string, Json>
  paramLabels: Record<string, string>
  /** For each parameter that offers a piece the viewer cannot see: the key of the place its back is in. */
  backs?: Record<string, string>
  /** Present when the action still needs input that cannot be listed one by one (section 15.1). */
  inputs?: ActionInput[]
  /** Section 21.3: how the designer maps drag, a key and a gesture onto this action. Written only when declared. */
  input?: LegalInputMap
  /** Section 31.3: a side move, open to a seat that does not hold the turn. Absent on every other action. */
  also?: boolean
}

/** Section 13.7: a choice the viewer is refused now, and why. */
export type RefusedAction = Pick<LegalAction, 'type' | 'label' | 'params' | 'paramLabels'> & { reason: string }

/** Section 21.3: resolved to this action's parameter names. Nothing here changes legality. */
export interface LegalInputMap {
  /** `piece` names a parameter; the drop is the parameter `to`, or a fixed `place` (a shared zone id or `board@space`). */
  drag?: { piece: string; to?: string; place?: string }
  /** One lower-case letter or digit, Enter, Space or an arrow key. */
  key?: string
  gesture?: { kind: 'doubleClick' | 'longPress'; piece: string }
  button?: true
}

export interface ActionInput {
  name: string
  label: string
  kind: 'pick' | 'pickMany' | 'order' | 'number' | 'text' | 'amounts'
  /** pick, pickMany, order: the values to choose from, with display text. amounts: the kinds, each with its own range. */
  candidates?: { value: Json; label: string; min?: number; max?: number }[]
  /** pickMany, order: how many; number: the range; walked order: picks; amounts: the total. */
  min?: number
  max?: number
  /** text */
  maxLength?: number
  /** Walked order (section 29.5; an order with `steps`, no `candidates`): the key of the starting space or value. */
  from?: string
  /** Walked order: every pick (and direction) a walk may take, in the order found. With `next`, `link` is the value to send. */
  steps?: RouteStep[]
  /** Walked order: spaces that end a route that arrives there. */
  stops?: string[]
  /** Walked order: spaces a walk may finish at; absent = anywhere. */
  ends?: string[]
  /** Walked order: written only when true. */
  revisit?: boolean
}

export interface RouteStep { link: string; from: string; to: string; label?: string | null }

export type DisplayMode = 'pieces' | 'count' | 'none'

export interface TableView {
  /** Desktop and tablet: a 12-column grid; rows grow to fit. */
  areas: { show: string; col: number; row: number; w: number; h: number }[]
  /** Top-to-bottom order on a phone; null = derive from the areas. */
  phone: string[] | null
  /** Order of values and zones inside each player's panel. */
  playerPanel: string[] | null
  groups: { id: string; label: string; show: string[]; tabs: boolean }[]
  /** Section 23: present only when the definition wrote `table.widgets`. */
  widgets?: WidgetView[]
}

export interface TimerView { name: string; label: string; dueAt: string }

// ── Designer API (section 5) ─────────────────────────────────────────────────

export interface Diagnostic {
  severity: 'error' | 'warning'
  path: string
  message: string
  line?: number | null
  column?: number | null
  /** Section 16.2: set when the problem only appears with one option setting. A plain label from the server, e.g. "every toggle on". */
  setting?: string | null
}

export interface CatalogParam { name: string; kind: 'expr' | 'lambda' }

export interface Catalog {
  values: { name: string; doc: string }[]
  operators: { operator: string; kind: 'binary' | 'unary'; doc: string }[]
  functions: { name: string; category: string; doc: string; params: CatalogParam[] }[]
  commands: { name: string; category: string; doc: string; params: CatalogParam[] }[]
}

export interface DefinitionSummary {
  id: string
  name: string
  description: string
  minPlayers: number
  maxPlayers: number
  isExample: boolean
  isMine: boolean
  isValid: boolean
  updatedAt: string
  visibility: DefinitionVisibility
  allowCopy: boolean
  ownerName: string | null
  myRole: DefinitionRole
  /** Section 16.3: the base game's id when this is an expansion. */
  extends?: string | null
  /** Made in Studio, or empty: Studio is offered for it. */
  studio?: boolean
  /** Section 40.4: the asset id of the game's cover picture. */
  cover?: string | null
}

export type DefinitionVisibility = 'private' | 'public'
export type DefinitionRole = 'owner' | 'editor' | 'tester' | 'viewer'

export interface DefinitionMember {
  userId: string
  displayName: string
  avatarUrl: string | null
  role: 'editor' | 'tester'
}

export interface DefinitionDetail {
  id: string
  name: string
  description: string
  isExample: boolean
  isMine: boolean
  revision: number
  content: GameDefinition
  visibility: DefinitionVisibility
  allowCopy: boolean
  ownerName: string | null
  myRole: DefinitionRole
  /** Section 16.4: declared options (also inside `content.options`). */
  options?: OptionDef[]
  /** Section 16.4: expansions the caller may use with this game. */
  expansions?: ExpansionInfo[]
  /** False when the saved game has problems. */
  isValid: boolean
  /** The id of the game this one adds to, or null. */
  extends: string | null
}

export interface SimulationReport {
  games: number
  completed: number
  deadEnds: number
  limitHits: number
  ruleErrors: string[]
  averageActions: number
  winsBySeat: number[]
  draws: number
  sampleLog: string[]
  /** Every move of the first simulated game, as sentences. */
  firstGameLog: string[]
  /** How the games ended: the rule or clock that ended them, with counts. */
  endReasons: Record<string, number>
}

export interface AssetInfo { id: string; name: string; contentType: string; size: number; width?: number; height?: number }

// ── Results, profiles and leaderboards (section 10) ─────────────────────────

export type Outcome = 'win' | 'loss' | 'draw'

export interface PlayerProfile {
  id: string
  displayName: string
  avatarUrl: string | null
  memberSince: string
  totals: { played: number; wins: number; draws: number; losses: number }
  byGame: { gameKey: string; gameName: string; played: number; wins: number; draws: number; losses: number }[]
  recent: { roomId: string; gameKey: string; gameName: string; outcome: Outcome; playerCount: number; finishedAt: string }[]
  designed: { id: string; name: string; description: string }[]
}

export interface Leaderboard {
  games: { gameKey: string; gameName: string }[]
  entries: { rank: number; playerId: string; displayName: string; avatarUrl: string | null; played: number; wins: number; winRate: number }[]
}
