// Turn comfort (format reference, section 20): taking moves back, how a turn ends, "are you sure?".
// Pure helpers over the definition plus the commands the menus and the palette run.
import type { ActionDef, ConfirmMode, EndTurnDef, GameDefinition, PhaseDef, UndoMode } from '../../../engine/types'
import type { CmdResult } from './commands'
import { GAME } from './model'

export type EndMode = 'auto' | 'manual' | 'anytime'

export const UNDO_OPTIONS: { value: UndoMode; label: string; hint: string }[] = [
  { value: 'none', label: 'No', hint: 'Every move stands once it is made.' },
  { value: 'step', label: 'One step', hint: 'A player can take back their last move only.' },
  { value: 'turn', label: 'The whole turn', hint: 'A player can step back, one move at a time, to the start of their turn.' },
]

export const END_OPTIONS: { value: EndMode; label: string; hint: string }[] = [
  { value: 'auto', label: 'Automatically', hint: 'A move passes the turn only when it has a pass step.' },
  { value: 'manual', label: 'The player presses End turn', hint: 'When the rules would pass the turn, the player gets an End turn button first (and a chance to take moves back).' },
  { value: 'anytime', label: 'End turn any time', hint: 'As above, and the player may also end the turn early, at any point.' },
]

export const CONFIRM_OPTIONS: { value: ConfirmMode; label: string; hint: string }[] = [
  { value: 'none', label: 'Nothing', hint: 'No automatic question.' },
  { value: 'last', label: 'Moves that end my turn or the game', hint: 'Players are asked "are you sure?" only before a move that would end their turn or the game.' },
]

export const DEFAULT_ANYTIME_DO = 'current = next(me);'

export const undoOf = (def: GameDefinition): UndoMode => def.meta.undo ?? 'none'
export const confirmOf = (def: GameDefinition): ConfirmMode => def.meta.confirm ?? 'none'

export function endModeOf(p: PhaseDef): EndMode {
  const e = p.endTurn
  if (e === undefined || e === 'auto') return 'auto'
  if (e === 'manual') return 'manual'
  if (e.anytime) return 'anytime'
  return e.mode === 'auto' ? 'auto' : 'manual'
}

/** Stages where a turn can end (a stage where everyone chooses at once has no turn to end). */
export const turnStages = (def: GameDefinition): PhaseDef[] => def.phases.filter(p => p.mode !== 'simultaneous')

/** The mode shared by every turn-based stage, or null when they differ (or there are none). */
export function gameEndMode(def: GameDefinition): EndMode | null {
  const modes = turnStages(def).map(endModeOf)
  return modes.length > 0 && modes.every(m => m === modes[0]) ? modes[0] : null
}

/** One stage's `endTurn` for a mode; things the designer wrote that still apply (a custom question, what ending early does) are kept. */
export function endTurnFor(p: PhaseDef, mode: EndMode): EndTurnDef | undefined {
  const cur = typeof p.endTurn === 'object' ? p.endTurn : undefined
  if (mode === 'auto') return undefined
  if (mode === 'manual') {
    const prompt = cur?.prompt
    return prompt ? { mode: 'manual', prompt } : 'manual'
  }
  const out: Exclude<EndTurnDef, string> = { mode: 'manual', anytime: true, do: cur?.do ?? DEFAULT_ANYTIME_DO }
  if (cur?.prompt) out.prompt = cur.prompt
  return out
}

export function withEndMode(p: PhaseDef, mode: EndMode): PhaseDef {
  const n: PhaseDef = { ...p }
  const e = endTurnFor(p, mode)
  if (e === undefined) delete n.endTurn; else n.endTurn = e
  return n
}

const endWord = (m: EndMode): string => (m === 'auto' ? 'automatically' : m === 'manual' ? 'when the player presses End turn' : 'when the player presses End turn, at any time')

// ── Commands ─────────────────────────────────────────────────────────────────

export function setUndo(def: GameDefinition, mode: UndoMode): CmdResult | null {
  if (undoOf(def) === mode) return null
  const meta = { ...def.meta }
  if (mode === 'none') delete meta.undo; else meta.undo = mode
  const said = mode === 'none' ? 'Players cannot take moves back.' : mode === 'step' ? 'Players can take back their last move.' : 'Players can take moves back, one at a time, to the start of their turn.'
  return { def: { ...def, meta }, select: GAME, focus: 'meta.undo', message: said }
}

export function setConfirmMeta(def: GameDefinition, mode: ConfirmMode): CmdResult | null {
  if (confirmOf(def) === mode) return null
  const meta = { ...def.meta }
  if (mode === 'none') delete meta.confirm; else meta.confirm = mode
  return { def: { ...def, meta }, select: GAME, focus: 'meta.confirm', message: mode === 'none' ? 'Players are not asked automatically.' : 'Players are asked "are you sure?" before a move that ends their turn or the game.' }
}

/** Every turn-based stage ends its turns the same way. */
export function setEndModeAll(def: GameDefinition, mode: EndMode): CmdResult | null {
  const stages = turnStages(def)
  if (stages.length === 0 || stages.every(p => endModeOf(p) === mode)) return null
  return { def: { ...def, phases: def.phases.map(p => (p.mode === 'simultaneous' ? p : withEndMode(p, mode))) }, select: GAME, focus: 'meta.endTurn', message: `A turn now ends ${endWord(mode)}.` }
}

export function setEndModeStage(def: GameDefinition, stageId: string, mode: EndMode): CmdResult | null {
  const i = def.phases.findIndex(p => p.id === stageId)
  if (i < 0 || endModeOf(def.phases[i]) === mode) return null
  return { def: { ...def, phases: def.phases.map((p, j) => (j === i ? withEndMode(p, mode) : p)) }, select: { kind: 'stage', id: stageId }, focus: `phases[${i}].endTurn`, message: `In ${def.phases[i].label || stageId}, a turn now ends ${endWord(mode)}.` }
}

/** "Ask 'are you sure?' first" on or off for one action. */
export function setActionConfirm(def: GameDefinition, actionId: string, on: boolean): CmdResult | null {
  const i = def.actions.findIndex(a => a.id === actionId)
  if (i < 0) return null
  const a = def.actions[i]
  if (on === (a.confirm !== undefined && a.confirm !== false)) return null
  const n: ActionDef = { ...a }
  if (on) n.confirm = true; else delete n.confirm
  return { def: { ...def, actions: def.actions.map((x, j) => (j === i ? n : x)) }, select: { kind: 'action', id: actionId }, focus: `actions[${i}].confirm`, message: on ? `Players are asked "are you sure?" before ${a.label || actionId}.` : `${a.label || actionId} no longer asks first.` }
}

export function setActionUndoable(def: GameDefinition, actionId: string, can: boolean): CmdResult | null {
  const i = def.actions.findIndex(a => a.id === actionId)
  if (i < 0) return null
  const a = def.actions[i]
  if (can === (a.undo !== false)) return null
  const n: ActionDef = { ...a }
  if (can) delete n.undo; else n.undo = false
  return { def: { ...def, actions: def.actions.map((x, j) => (j === i ? n : x)) }, select: { kind: 'action', id: actionId }, focus: `actions[${i}].undo`, message: can ? `${a.label || actionId} can be taken back again.` : `${a.label || actionId} can never be taken back.` }
}
