import { KeyboardEvent, MouseEvent, createContext, useContext } from 'react'
import type { CustomView, Diagnostic, GameDefinition } from '../../../engine/types'
import type { Cmd } from './commands'
import type { MenuEntry } from './menus'
import type { Thing } from './model'
import type { DragData } from './dnd'
import type { SectionId } from './sectionMap'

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
  /** Apply a command as one undo step. Returns false when it did nothing. */
  commit: (label: string, cmd: Cmd) => boolean
  /** Delete a thing the way the Workshop always does: asks first when rules still use it. `fromTable`: pressed on the canvas. */
  requestDelete: (t: Thing, opts?: { fromTable?: boolean }) => void
  runEntry: (entry: MenuEntry, thing: Thing) => void
  openMenu: (thing: Thing, at: { x: number; y: number }, opener: HTMLElement | null) => void
  problems: Map<string, Diagnostic[]>
  announce: (msg: string) => void
  /** Reorder within a list: -1 / +1, or an absolute position when `to` is given. */
  reorder: (t: Thing, delta: -1 | 1) => void
  /** A stage to use for new actions (the selected stage, or the one that owns the selected action). */
  stageHint: string | undefined
  /** Which thing is being dragged (null when nothing is). */
  /** Pictures dropped from the desktop onto a thing (or the table when null). */
  dropFiles: (files: File[], target: Thing | null) => void
  /** Open the recipe picker, optionally on one recipe. */
  openRecipes: (recipeId?: string) => void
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
}

export const WorkshopContext = createContext<WorkshopCtx | null>(null)
export function useWorkshop(): WorkshopCtx {
  const c = useContext(WorkshopContext)
  if (!c) throw new Error('useWorkshop must be used inside the Workshop')
  return c
}

/** Props that open a thing's action menu from right-click, long press (the browser's context menu key) and the Menu key. */
export function menuTriggerProps(ctx: WorkshopCtx, thing: Thing): {
  onContextMenu: (e: MouseEvent<HTMLElement>) => void
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void
} {
  return {
    onContextMenu: e => { e.preventDefault(); e.stopPropagation(); ctx.openMenu(thing, { x: e.clientX, y: e.clientY }, e.currentTarget) },
    onKeyDown: e => {
      if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
        e.preventDefault(); e.stopPropagation()
        const r = e.currentTarget.getBoundingClientRect()
        ctx.openMenu(thing, { x: r.left + 24, y: r.bottom }, e.currentTarget)
      } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowLeft')) { e.preventDefault(); e.stopPropagation(); ctx.reorder(thing, -1) }
      else if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowRight')) { e.preventDefault(); e.stopPropagation(); ctx.reorder(thing, 1) }
    },
  }
}
