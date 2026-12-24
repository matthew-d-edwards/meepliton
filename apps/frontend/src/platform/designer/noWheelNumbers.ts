// A number field that has focus must not change when the mouse wheel goes over it: a scroll would quietly change a deck count or a total.
import { useEffect } from 'react'

/** Takes focus off a number field the wheel is turned over, before the browser would step its value. */
export function blurOnWheel(e: Pick<WheelEvent, 'target'>): void {
  const a = document.activeElement
  if (a instanceof HTMLInputElement && a.type === 'number' && e.target === a) a.blur()
}

/** A number field that gets focus selects its whole value, so typing replaces it (typing 2 into "1" must not make 12). */
export function selectOnFocus(e: Pick<FocusEvent, 'target'>): void {
  const t = e.target
  // A number field is a number input or the text box a number slot of a sentence uses.
  if (!(t instanceof HTMLInputElement) || !(t.type === 'number' || t.classList.contains('dz-numbox-in') || t.inputMode === 'numeric')) return
  t.select()
  // A click places the caret after the focus event, and its mouse-up would do so again: select once more after the click settles and swallow that mouse-up.
  const again = window.setTimeout(() => { if (document.activeElement === t) t.select() }, 0)
  t.addEventListener('mouseup', ev => { ev.preventDefault(); window.clearTimeout(again); if (document.activeElement === t) t.select() }, { once: true })
  t.addEventListener('blur', () => window.clearTimeout(again), { once: true })
}

export function useNoWheelNumbers(): void {
  useEffect(() => {
    document.addEventListener('wheel', blurOnWheel, { passive: true })
    document.addEventListener('focusin', selectOnFocus)
    return () => { document.removeEventListener('wheel', blurOnWheel); document.removeEventListener('focusin', selectOnFocus) }
  }, [])
}
