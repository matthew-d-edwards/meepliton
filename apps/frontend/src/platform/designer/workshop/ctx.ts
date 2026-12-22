import { KeyboardEvent, createContext, useContext } from 'react'
import type { CustomView, Diagnostic, GameDefinition } from '../../../engine/types'
import type { Cmd } from './commands'
import type { MenuEntry } from './menus'
import type { Thing } from './model'
import type { DragData } from './dnd'
import type { SectionId } from './sectionMap'
import type { PreviewState } from './usePreview'

/** The art tools that open as dialogs (the library, faces, sheets, picture boards, mats, icons, the table's look). */
export type ArtRequest =
  | { kind: 'library'; focusAsset?: string }
  | { kind: 'faces'; pieceId?: string }
  | { kind: 'sheetUse'; pieceId?: string; sheet?: string }
  | { kind: 'board'; boardId?: string }
  | { kind: 'mat'; placeId?: string }
  | { kind: 'icons'; valueId?: string }
  | { kind: 'look' }

export interface WorkshopCtx {
  def: GameDefinition
  readOnly: boolean
  selected: Thing
  select: (t: Thing, focus?: string) => void
  /** Apply a command as one undo step. Returns false when it did nothing. Commands with the same `coalesce` key in quick succession (typing) are one step, with no toast. */
  commit: (label: string, cmd: Cmd, coalesce?: string) => boolean
  /** Delete a thing the way the Workshop always does: asks first when rules still use it. `fromTable`: pressed on the canvas. */
  requestDelete: (t: Thing, opts?: { fromTable?: boolean }) => void
  /** A problem in words (the thing's on-screen name, what is wrong) with the one-click fix when there is one. */
  said: (d: Diagnostic) => { sentence: string; fix: { label: string; run: (button: HTMLElement) => void } | null }
  /** Change something rules still lean on: lists what uses it and asks first; with no uses it just runs. */
  confirmUses: (t: Thing, title: string, ok: string, run: () => void) => void
  /** Run one command of the command palette's catalogue (`menus.ts`) on a thing. There are no pop-up menus any more. */
  runEntry: (entry: MenuEntry, thing: Thing) => void
  /** Kept for old callers: there is no menu, so this just opens the thing (and its details). */
  openMenu: (thing: Thing, at: { x: number; y: number }, opener: HTMLElement | null) => void
  /** The live preview and the seat shown (the drawer's Set up tab draws pieces already on the table). */
  preview: PreviewState
  seat: number
  problems: Map<string, Diagnostic[]>
  announce: (msg: string) => void
  /** Reorder within a list: -1 / +1, or an absolute position when `to` is given. */
  reorder: (t: Thing, delta: -1 | 1) => void
  /** A stage to use for new actions (the selected stage, or the one that owns the selected action). */
  stageHint: string | undefined
  /** Which thing is being dragged (null when nothing is). */
  /** Pictures dropped from the desktop onto a thing (or the table when null). */
  dropFiles: (files: File[], target: Thing | null) => void
  dragging: { kind: string; label: string; data: DragData } | null
  /** Open one of the art tools. */
  openArt: (req: ArtRequest) => void
  /** The table as the live preview last drew it (the first seat), or null. */
  view: CustomView | null
  /** The section on screen. */
  section: SectionId
  /** Switch section (focus goes to its heading). */
  goSection: (s: SectionId) => void
  /** The details drawer: `open` is the person's choice; it only shows while a thing that has details is selected. */
  drawer: { open: boolean; setOpen: (open: boolean) => void }
  /** The move or rule opened in Rules; a thing's panel opens the same line. */
  line: { open: string | null; setOpen: (id: string | null) => void }
}

export const WorkshopContext = createContext<WorkshopCtx | null>(null)
export function useWorkshop(): WorkshopCtx {
  const c = useContext(WorkshopContext)
  if (!c) throw new Error('useWorkshop must be used inside the Workshop')
  return c
}

/**
 * Keyboard shortcuts of a thing's row or chip: Alt and the arrow keys move it earlier or later. There is no pop-up menu: the
 * context menu key and right-click do what the browser does.
 */
export function menuTriggerProps(ctx: WorkshopCtx, thing: Thing): {
  onContextMenu: undefined
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void
} {
  return {
    onContextMenu: undefined,
    onKeyDown: e => {
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowLeft')) { e.preventDefault(); e.stopPropagation(); ctx.reorder(thing, -1) }
      else if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowRight')) { e.preventDefault(); e.stopPropagation(); ctx.reorder(thing, 1) }
    },
  }
}
