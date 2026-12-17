// What each drop means. One table, used for the live caption, the announcement and the real change.
import type { GameDefinition } from '../../../engine/types'
import * as C from './commands'
import { putOnSpaceCmd, startInCmd } from './boardEdit/placing'
import { Thing, indexOfThing, nameOf } from './model'

export type PresetKind = 'piece' | 'place' | 'value' | 'stage' | 'action'

export type DragData =
  | { type: 'preset'; kind: PresetKind; preset: string; label: string }
  /** `fromStage` is set for an action chip dragged out of a stage in the Flow strip. */
  | { type: 'thing'; thing: Thing; label: string; fromStage?: string }

export type DropData =
  | { type: 'thing'; thing: Thing }
  | { type: 'root'; area: 'canvas' | 'outline' | 'flow' }
  | { type: 'unassign'; stage: string }

export interface DropPlan { caption: string; label: string; cmd: C.Cmd }

export function planDrop(def: GameDefinition, drag: DragData, drop: DropData, shift = false): DropPlan | null {
  if (drag.type === 'preset') {
    if (drag.kind === 'piece') {
      if (drop.type === 'thing' && drop.thing.kind === 'place') {
        const key = drop.thing.id
        return { caption: `Start in: ${nameOf(def, drop.thing)}`, label: `Add ${drag.label}`, cmd: d => C.addPiece(d, drag.preset, key) }
      }
      if (drop.type === 'thing' && drop.thing.kind === 'space') {
        const key = drop.thing.id
        return {
          caption: `Start on: ${nameOf(def, drop.thing)}`, label: `Add ${drag.label}`,
          cmd: d => { const made = C.addPiece(d, drag.preset); return made.select ? putOnSpaceCmd(made.def, made.select.id, key) ?? made : made },
        }
      }
      if (drop.type === 'root') return { caption: `Add: ${drag.label}`, label: `Add ${drag.label}`, cmd: d => C.addPiece(d, drag.preset) }
      return null
    }
    if (drag.kind === 'place') {
      if (drop.type === 'root') return { caption: `Add: ${drag.label}`, label: `Add ${drag.label}`, cmd: d => C.addPlace(d, drag.preset) }
      if (drop.type === 'thing' && (drop.thing.kind === 'place' || drop.thing.kind === 'board')) return { caption: `Add: ${drag.label}`, label: `Add ${drag.label}`, cmd: d => C.addPlace(d, drag.preset) }
      return null
    }
    if (drag.kind === 'value') return drop.type === 'root' ? { caption: 'Add: a value', label: 'Add a value', cmd: d => C.addValue(d) } : null
    if (drag.kind === 'stage') {
      if (drop.type === 'root') return { caption: 'Add: a stage at the end', label: 'Add a stage', cmd: d => C.addStage(d) }
      if (drop.type === 'thing' && drop.thing.kind === 'stage') {
        const t = drop.thing
        return { caption: `Add: a stage after ${nameOf(def, t)}`, label: 'Add a stage', cmd: d => C.addStage(d, indexOfThing(d, t) + 1) }
      }
      return null
    }
    if (drag.kind === 'action') {
      if (drop.type === 'thing' && drop.thing.kind === 'stage') {
        const id = drop.thing.id
        return { caption: `Allow in: ${nameOf(def, drop.thing)}`, label: 'Add an action', cmd: d => C.addAction(d, id) }
      }
      if (drop.type === 'root') return { caption: 'Add: an action', label: 'Add an action', cmd: d => C.addAction(d) }
    }
    return null
  }

  const t = drag.thing
  if (drop.type === 'unassign') {
    if (t.kind !== 'action') return null
    return { caption: `Take out of: ${drop.stage}`, label: `Remove ${t.id} from ${drop.stage}`, cmd: d => C.allowInStage(d, t.id, drop.stage, false) }
  }
  if (drop.type !== 'thing') return null
  const over = drop.thing
  if (t.kind === 'piece' && over.kind === 'place') {
    return { caption: `These start in: ${nameOf(def, over)}`, label: `${t.id} starts in ${over.id}`, cmd: d => startInCmd(d, t.id, over.id) }
  }
  if (t.kind === 'piece' && over.kind === 'space') {
    return { caption: `One starts on: ${nameOf(def, over)}`, label: `${t.id} starts on ${over.id}`, cmd: d => putOnSpaceCmd(d, t.id, over.id) }
  }
  if (t.kind === 'action' && over.kind === 'stage') {
    // Dragged out of a stage: it moves (Shift adds it to the new stage as well and leaves it in the old one).
    if (!shift && drag.fromStage && drag.fromStage !== over.id) {
      const from = drag.fromStage
      return { caption: `Move to: ${nameOf(def, over)} (hold Shift to add it there as well)`, label: `Move ${t.id} to ${over.id}`, cmd: d => C.moveAction(d, t.id, from, over.id) }
    }
    return { caption: `Allowed in: ${nameOf(def, over)}`, label: `Allow ${t.id} in ${over.id}`, cmd: d => C.allowInStage(d, t.id, over.id, true) }
  }
  if (t.kind === over.kind && t.id !== over.id) {
    return { caption: `Put before or after: ${nameOf(def, over)}`, label: `Move ${t.id}`, cmd: d => C.moveThing(d, t, indexOfThing(d, over)) }
  }
  return null
}

/** The text a screen reader hears while dragging. */
export function overText(def: GameDefinition, drag: DragData | null, drop: DropData | null, shift = false): string {
  if (!drag) return ''
  if (!drop) return 'Not over anything you can drop on.'
  const plan = planDrop(def, drag, drop, shift)
  return plan ? `Over ${dropName(def, drop)}. Dropping will do this: ${plan.caption}.` : `Over ${dropName(def, drop)}. You cannot drop here.`
}

export function dropName(def: GameDefinition, drop: DropData): string {
  if (drop.type === 'thing') return nameOf(def, drop.thing)
  if (drop.type === 'unassign') return `the remove area for ${drop.stage}`
  return drop.area === 'canvas' ? 'the table' : drop.area === 'outline' ? 'the outline' : 'the flow strip'
}
