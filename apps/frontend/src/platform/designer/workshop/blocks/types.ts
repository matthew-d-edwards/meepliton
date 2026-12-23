// Builder blocks: the shapes shared by the registry, the model and the cards.
// Plan: docs/ui-plans/workshop-make-by-doing.md, section 1. Format: docs/specs/engine-core-format.md, section 22.
import type { ActionDef, Expr, FunctionDef, GameDefinition, Json, RuleDef, Stmt, VarDef } from '../../../../engine/types'

export type Settings = Record<string, Json>

export type Question =
  | { id: string; label: string; kind: 'choice'; options: { value: string; label: string }[]; default: string; hint?: string }
  | { id: string; label: string; kind: 'number'; min: number; max: number; /** null: blank until typed. */ default: number | null; hint?: string }
  | { id: string; label: string; kind: 'multi'; options: { value: string; label: string }[]; default: string[]; hint?: string }
  | { id: string; label: string; kind: 'yesno'; default: boolean; hint?: string }

/** What a block writes into the definition. The model adds ids to `setup` statements and records everything as owned. */
export interface Output {
  rules?: RuleDef[]
  functions?: FunctionDef[]
  vars?: VarDef[]
  actions?: ActionDef[]
  /** Statements appended to the game's start steps, each tagged `bld:{block}:{n}` in the JSON form. */
  setup?: Stmt[]
  /** Written to `result.score` only when the game has none of its own. */
  score?: Expr
}

export interface GenCtx {
  /** The definition with this block's old output already taken out. */
  def: GameDefinition
  blockId: string
  /** The id of a designer-facing "who wins" function when a winner block exists, else null. */
  winnerFn: string | null
  /** A fresh id in a list of the definition, kept the same on regeneration. */
  id: (list: 'rules' | 'functions' | 'vars' | 'actions', base: string) => string
}

export type BlockGroup = 'end' | 'winner' | 'place' | 'verb' | 'mech'

/** The chips of the mechanics library. */
export type LibTag = 'turns' | 'cards' | 'score'

export interface BlockKind {
  kind: string
  group: BlockGroup
  title: string
  /** A single glyph, drawn aria-hidden. */
  icon: string
  /** Shown as the tile's tooltip. */
  tip: string
  /** The starting settings, or a reason this tile cannot be used yet. */
  start: (def: GameDefinition) => { set: Settings } | { reason: string }
  controls: (def: GameDefinition, set: Settings) => Question[]
  /** The move in one line, when its own words say it better than its steps do. */
  line?: (def: GameDefinition, set: Settings) => string | null
  generate: (ctx: GenCtx, set: Settings) => Output | { error: string }
  /** What it makes reads other blocks (the end rules read the winner, Draw reads Play), so it is made again whenever blocks change. */
  derived?: boolean
  /** End tiles: who wins when no winner tile is set, in a few words ("the player whose Hand is empty"). */
  winsBy?: (def: GameDefinition, set: Settings) => string
  /** End tiles whose condition says nothing about who wins (a pile runs out, some turns pass): Game end asks the designer until a winner is chosen. */
  askWinner?: boolean
  /** Library tiles only: which chip the tile sits under. */
  lib?: LibTag
}

export type BlockStatus = 'ok' | 'edited' | 'broken' | 'unknown'
