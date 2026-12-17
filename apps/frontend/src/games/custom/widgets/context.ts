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
export interface Blocks { boards: ReadonlyMap<string, Block>; zones: ReadonlyMap<string, Block> }

/** True inside a derived (hugging) table: nothing is fitted to a box, so measuring a box is pointless. */
export const FlowContext = createContext(false)
export const useFlow = (): boolean => useContext(FlowContext)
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
