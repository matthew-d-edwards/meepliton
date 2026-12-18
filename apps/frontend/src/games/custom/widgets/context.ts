import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import type { ImageRef, WidgetDef, WidgetRect } from '../../../engine/types'
import type { TableModel } from '../useTableModel'
import type { FlowSize } from './flow'
import type { LayoutName } from './grid'

/** A widget as the table draws it: the definition, plus the view's picture reference when it is a picture. */
export type LiveWidget = WidgetDef & { imageRef?: ImageRef }

/**
 * Where a widget sits in the active layout. `flow` (plan 4.6): the table is a derived one, so the widget is as tall as its
 * content and `rect` is only its place in the order; `span` is its width in phone columns, `size` how it shares a line.
 */
export interface Place { rect: WidgetRect; ariaHidden: boolean; layout: LayoutName; flow?: boolean; span?: number; size?: FlowSize }

export interface WidgetProps { def: LiveWidget; place: Place }

/** A board or shared zone, drawn once, ready to sit in a widget or a tab. */
export interface Block { label: string; node: ReactNode; actionable: boolean }
/** One copy of a board: the shared one, or one player's. */
export interface BoardBlock extends Block { id: string; owner: string | null }
export interface Blocks {
  /** By board id: the shared board, or the viewer's own copy of a per-player one. */
  boards: ReadonlyMap<string, Block>
  /** Every copy in view order (a per-player board has one for each player). */
  copies: readonly BoardBlock[]
  zones: ReadonlyMap<string, Block>
}

/** True inside a derived (hugging) table: nothing is fitted to a box, so measuring a box is pointless. */
export const FlowContext = createContext(false)
export const useFlow = (): boolean => useContext(FlowContext)
/**
 * Per-player places and values that have a widget of their own on the table in this layout. The You and Players widgets
 * leave them out (a hand is drawn once), unless their `show` list names them on purpose (contract 23.1: `show` orders and
 * names, it never hides).
 */
export interface Claimed { me: ReadonlySet<string>; others: ReadonlySet<string> }
export const NO_CLAIMS: Claimed = { me: new Set(), others: new Set() }

/** What the placed widgets claim: a `zone` or `value` widget with a seat covers the viewer (`me`, `all`) and/or the others (`others`, `all`). */
export function claimedBy(widgets: readonly Pick<WidgetDef, 'type' | 'of' | 'seat'>[]): Claimed {
  const me = new Set<string>()
  const others = new Set<string>()
  for (const w of widgets) {
    if ((w.type !== 'zone' && w.type !== 'value') || w.of === undefined) continue
    const seat = w.seat ?? 'me'
    if (seat !== 'others') me.add(w.of)
    if (seat !== 'me') others.add(w.of)
  }
  return { me, others }
}

export const ClaimContext = createContext<Claimed>(NO_CLAIMS)
export const useClaims = (): Claimed => useContext(ClaimContext)
export const ModelContext = createContext<TableModel | null>(null)
export const BlocksContext = createContext<Blocks | null>(null)

export function useModel(): TableModel {
  const m = useContext(ModelContext)
  if (!m) throw new Error('A table widget needs a table model.')
  return m
}

export function useBlocks(): Blocks {
  const b = useContext(BlocksContext)
  if (!b) throw new Error('A table widget needs the table blocks.')
  return b
}
