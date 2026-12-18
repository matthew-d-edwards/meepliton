import type { KeyboardEvent } from 'react'

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

/** Keeps Tab inside a modal surface: from the last stop it wraps to the first, and back. Put on the surface's `onKeyDown`. */
export function trapTab(e: KeyboardEvent<HTMLElement>): void {
  if (e.key !== 'Tab') return
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(x => x.offsetParent !== null && x.tabIndex >= 0)
  if (items.length === 0) return
  const first = items[0]; const last = items[items.length - 1]
  const at = document.activeElement
  if (e.shiftKey && (at === first || !e.currentTarget.contains(at))) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && (at === last || !e.currentTarget.contains(at))) { e.preventDefault(); first.focus() }
}
