// Builder blocks: the shapes shared by the registry, the model and the cards.
// Plan: docs/ui-plans/workshop-make-by-doing.md, section 1. Format: docs/specs/engine-core-format.md, section 22.
import type { ActionDef, Expr, FunctionDef, GameDefinition, Json, RuleDef, Stmt, VarDef } from '../../../../engine/types'

import type { Fx } from './mech/effects'

export type Settings = Record<string, Json>

/** One answer of a choice. With `set`, picking it writes those settings (several at once) instead of its own value. */
export interface Option { value: string; label: string; set?: Settings }
/** `look: 'buttons'`: the answers side by side, not a list. */
export type Question = { id: string; label: string; hint?: string; look?: 'buttons' } & (
  | { kind: 'choice'; options: Option[]; default: string }
  | { kind: 'number'; min: number; max: number; /** null: blank until typed. */ default: number | null }
  | { kind: 'multi'; options: Option[]; default: string[] }
  | { kind: 'yesno'; default: boolean }
  | { kind: 'text'; default: string }
  /** What a move does at each place it arrives at, or a button or roll does (`faces`: the die's, so "if it shows" can be added). */
  | { kind: 'effects'; places: Option[]; values: { value: string; label: string; min: number }[]; hows: Option[]; faces?: number; spaces?: { kinds: Option[]; count: number }; noNeed?: boolean; each?: { where: Option[]; pieces: Option[]; own: boolean }; default: Fx[] }
)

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
  /** The move this block had before being made again: it keeps that id, so whatever shows it stays on it. */
  was?: string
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
  /** The starting settings, or a reason this tile cannot be used yet. `who`: the piece and board it was asked from, which fill their own slots. */
  start: (def: GameDefinition, who?: { piece?: string; board?: string }) => { set: Settings } | { reason: string }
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
