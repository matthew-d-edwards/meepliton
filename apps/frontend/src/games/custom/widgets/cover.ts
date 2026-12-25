// Plan 4.4: which playable things a widget in the active layout already gives a place on the table. Pure.
// Whatever is playable and not covered goes to the tray.
import type { WidgetDef } from '../../../engine/types'
import type { Placed } from './order'

export interface Cover {
  /** An `actions` widget is drawn in this layout. */
  actions: boolean
  /** Whose turn it is is said in this layout: by a `turn` widget, or by the strip of moves. */
  turn: boolean
  /** Action types (and `$undo` / `$endTurn`) that a `button` widget gives a button for. */
  buttons: ReadonlySet<string>
  /** A shared board or zone is drawn by a widget (its own, or a tab). */
  shared: (id: string) => boolean
  /** One of my own per-player zones is drawn by a widget. */
  mine: (id: string) => boolean
  /** One of the other players' per-player zones is drawn by a widget. */
  others: (id: string) => boolean
  /** My own copy, or the others' copies, of a per-player board is drawn by a board widget with that seat. */
  mineBoard: (id: string) => boolean
  othersBoard: (id: string) => boolean
}

const shows = (w: WidgetDef, id: string): boolean => w.show === undefined || w.show.includes(id)

export function coverOf(placed: readonly Placed[]): Cover {
  const defs = placed.map(p => p.widget)
  const seatOf = (w: WidgetDef) => w.seat ?? 'me'
  return {
    actions: defs.some(w => w.type === 'actions'),
    turn: defs.some(w => w.type === 'turn' || w.type === 'actions'),
    buttons: new Set(defs.flatMap(w => (w.type === 'button' && w.of ? [w.of] : []))),
    shared: id => defs.some(w => ((w.type === 'board' || w.type === 'zone') && w.of === id) || (w.type === 'tabs' && (w.show ?? []).includes(id))),
    mine: id => defs.some(w => w.type === 'me' ? shows(w, id) : w.type === 'zone' && w.of === id && seatOf(w) !== 'others'),
    mineBoard: id => defs.some(w => w.type === 'board' && w.of === id && seatOf(w) !== 'others'),
    othersBoard: id => defs.some(w => w.type === 'board' && w.of === id && (seatOf(w) === 'others' || seatOf(w) === 'all')),
    others: id => defs.some(w => w.type === 'players' ? shows(w, id) : w.type === 'zone' && w.of === id && (seatOf(w) === 'others' || seatOf(w) === 'all')),
  }
}
