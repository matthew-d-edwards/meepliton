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

export interface GameDefinition {
  schemaVersion: 1
  meta: {
    name: string
    description: string
    minPlayers: number
    maxPlayers: number
    teams?: 'none' | 'seatParity'
  }
  components: ComponentSet[]
  boards?: BoardDef[]
  zones: ZoneDef[]
  vars: VarDef[]
  functions?: FunctionDef[]
  procedures?: ProcedureDef[]
  rules?: RuleDef[]
  result?: { score?: Expr }
  setup?: Script
  phases: PhaseDef[]
  actions: ActionDef[]
  view?: {
    card?: { label?: Expr; color?: Expr; image?: Expr; outline?: Expr; aspect?: Expr; rotation?: Expr; shape?: Expr }
    link?: { color?: Expr; label?: Expr }
    status?: Expr
  }
  assets?: AssetRef[]
  style?: StyleDef
}

export interface AssetRef { name: string; id: string }

export type ThemeFont = 'sans' | 'serif' | 'mono' | 'display'

export interface ThemeDef {
  background?: string
  surface?: string
  text?: string
  accent?: string
  cardFace?: string
  cardText?: string
  cardBack?: string
  font?: ThemeFont
}

export interface StyleDef {
  theme?: ThemeDef
  /** Asset names (see `assets`). */
  backgroundImage?: string
  cardBackImage?: string
  boards?: Record<string, { image?: string; showGrid?: boolean }>
}

export interface ComponentSet {
  id: string
  zone: string
  product?: Record<string, (string | number | boolean)[]>
  props?: Record<string, string | number | boolean>
  /** Per-piece values that rules may change. */
  state?: Record<string, Json>
  count?: number
  /** One set per player; instances get a read-only `owner` property. */
  perPlayer?: boolean
}

export type PropValue = string | number | boolean

export type BoardGenerator =
  | { kind: 'grid'; rows: number; cols: number; diagonals?: boolean }
  | { kind: 'hex'; rows: number; cols: number }
  | { kind: 'track'; count: number; loop?: boolean }

export type SpaceOutline = 'rect' | 'round' | 'hex' | 'none'

/** A board is spaces and links; generators only write them for you (section 12). */
export interface BoardDef {
  id: string
  label?: string
  aspect?: number
  drawLinks?: boolean
  linkPlaces?: boolean
  generate?: BoardGenerator
  spaces?: { id: string; label?: string; x: number; y: number; w?: number; h?: number; outline?: SpaceOutline; props?: Record<string, PropValue> }[]
  links?: { id?: string; from: string; to: string; kind?: string; oneWay?: boolean; place?: boolean; props?: Record<string, PropValue> }[]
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
}

export interface VarDef {
  id: string
  scope: 'global' | 'player'
  initial?: Json
  /** A derived variable: recalculated when read, never assigned. */
  compute?: Expr
  visibility?: 'public' | 'owner' | 'hidden'
  label?: string
  show?: boolean
}

export interface FunctionDef { id: string; params: string[]; body: Expr }

export interface PhaseDef {
  id: string
  label?: string
  /** An expression yielding a player or a list of players; "current" and "all" are shorthands. */
  active?: Expr
  mode?: 'turns' | 'simultaneous'
  prompt?: string
  onEnter?: Script
  onExit?: Script
  onResume?: Script
  /** Simultaneous only. */
  afterAll?: Script
  resolveOrder?: Expr
  actions?: string[]
}

export type RuleEvent = 'moved' | 'changed' | 'acted' | 'turn' | 'always'

export interface RuleDef {
  id: string
  on: RuleEvent
  /** For `changed`: the variable to watch. */
  var?: string
  /** For `acted`: only this action. */
  action?: string
  if?: Expr
  do: Script
}

export interface ProcedureDef { id: string; params: string[]; body: Script }

export interface ActionDef {
  id: string
  label: string
  params?: { name: string; label?: string; from: Expr }[]
  require?: { when: Expr; message: string }[]
  effect: Script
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
  log: string[]
  mode: 'turns' | 'simultaneous'
  /** Simultaneous: who has locked in a choice. */
  submittedPlayerIds: string[]
  /** Simultaneous: the viewer's own pending choice. */
  mySubmission: LegalAction | null
  result: { winners: string[]; scores: Record<string, number> | null } | null
  /** Running clocks (section 15.3). Absent when the game uses none. */
  timers?: TimerView[]
  /** When the current phase's time limit runs out (ISO time), if it has one. */
  phaseDueAt?: string | null
}

export interface VarView { id: string; label: string; value: Json }

export interface PlayerView {
  id: string
  name: string
  seat: number
  team: number | null
  vars: VarView[]
}

export interface ZoneView {
  key: string
  id: string
  label: string
  owner: string | null
  layout: ZoneLayout
  visibility: ZoneVisibility
  count: number
  /** bottom → top; null when the viewer may not see the cards. */
  cards: CardView[] | null
}

export interface BoardView {
  id: string
  label: string
  /** Width ÷ height of the board's box. */
  aspect: number
  spaces: SpaceView[]
  links: LinkView[]
}

export interface SpaceView {
  key: string
  id: string
  label: string
  /** Percentages of the board's box; x,y is the centre. */
  x: number
  y: number
  w: number
  h: number
  outline: SpaceOutline
  /** bottom → top */
  cards: CardView[]
  /** How many pieces are here (may exceed `cards.length` when some are hidden). */
  count?: number
  /** A palette name or hex colour for the space itself, when the game gives one. */
  color?: string | null
  /** Asset id for a picture of the space itself. */
  image?: string | null
}

export interface LinkView {
  /** Non-null when the link is a place (can hold pieces / be chosen). */
  key: string | null
  id: string
  /** Space ids. */
  from: string
  to: string
  kind: string
  label: string | null
  color: string | null
  drawn: boolean
  cards: CardView[]
}

export interface CardView {
  id: string
  label: string
  /** A palette name or a hex colour. */
  color: string
  /** Asset id, or null for a text-only piece. */
  image: string | null
  outline: 'rect' | 'round'
  /** Width ÷ height × 100. */
  aspect: number
  /** Quarter turns clockwise, 0–3 (drawing only). */
  rotation: number
  props: Record<string, Json>
  /** Symbols or other parts shown on the face (section 14.4). Absent when there are none. */
  parts?: PartView[]
  /** Pieces sitting on this piece (section 14.1). Absent when there are none. */
  on?: CardView[]
}

export interface PartView {
  value: Json
  label: string
  /** Asset id, or null for a text-only part. */
  image: string | null
}

export interface StyleView {
  theme: {
    background?: string; surface?: string; text?: string; accent?: string
    cardFace?: string; cardText?: string; cardBack?: string
    font?: 'sans' | 'serif' | 'mono' | 'display'
  }
  /** Asset id. */
  backgroundImage: string | null
  /** Asset id. */
  cardBackImage: string | null
  boards: Record<string, { image: string | null; showGrid: boolean }>
}

export interface LegalAction {
  type: string
  label: string
  params: Record<string, Json>
  paramLabels: Record<string, string>
  /** Present when the action still needs input that cannot be listed one by one (section 15.1). */
  inputs?: ActionInput[]
}

export interface ActionInput {
  name: string
  label: string
  kind: 'pick' | 'pickMany' | 'order' | 'number' | 'text'
  /** pick, pickMany, order: the values to choose from, with display text. */
  candidates?: { value: Json; label: string }[]
  /** pickMany, order: how many; number: the range. */
  min?: number
  max?: number
  /** text */
  maxLength?: number
}

export interface TimerView { name: string; label: string; dueAt: string }

// ── Designer API (section 5) ─────────────────────────────────────────────────

export interface Diagnostic {
  severity: 'error' | 'warning'
  path: string
  message: string
  line?: number | null
  column?: number | null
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
}

export interface AssetInfo { id: string; name: string; contentType: string; size: number }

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
