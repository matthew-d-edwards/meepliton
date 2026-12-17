// One tab stop for a whole list: the active row is in the tab order, the arrow keys, Home and End move between rows.
// Rows mark their focus target with `data-dz-focus="{key}"` and take `tabIndex={roving.tabIndex(key)}`.
import { KeyboardEvent, RefObject, useCallback, useRef, useState } from 'react'

export interface Roving<E extends HTMLElement> {
  /** Put on the element that contains the rows. */
  ref: RefObject<E>
  /** 0 for the active row, -1 for the others. */
  tabIndex: (key: string) => 0 | -1
  /** Put on each row's focus target (`onFocus`): that row becomes the one tab stop. */
  onFocusRow: (key: string) => () => void
  /** Put on each row's focus target (`onKeyDown`). Ignores keys held with Ctrl, Alt or Meta, so those can mean something else. */
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void
}

/** `keys` are the row keys in the order they appear; the first is the tab stop until someone moves. */
export function useRovingList<E extends HTMLElement = HTMLElement>(keys: string[], selector = '[data-dz-focus]'): Roving<E> {
  const ref = useRef<E>(null)
  const [active, setActive] = useState<string | null>(null)
  const resolved = active && keys.includes(active) ? active : keys[0] ?? null
  const onKeyDown = useCallback((e: KeyboardEvent<HTMLElement>): void => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const rows = Array.from(ref.current?.querySelectorAll<HTMLElement>(selector) ?? [])
    const at = rows.indexOf(e.currentTarget)
    if (at < 0) return
    let to = -1
    if (e.key === 'ArrowDown') to = Math.min(rows.length - 1, at + 1)
    else if (e.key === 'ArrowUp') to = Math.max(0, at - 1)
    else if (e.key === 'Home') to = 0
    else if (e.key === 'End') to = rows.length - 1
    if (to >= 0) { e.preventDefault(); rows[to].focus() }
  }, [selector])
  return {
    ref,
    tabIndex: key => (key === resolved ? 0 : -1),
    onFocusRow: key => () => setActive(key),
    onKeyDown,
  }
}
