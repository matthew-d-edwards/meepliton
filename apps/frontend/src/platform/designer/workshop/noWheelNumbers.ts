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
  if (!(t instanceof HTMLInputElement) || t.type !== 'number') return
  t.select()
  // The mouse-up that ends the click would put the caret back; swallow that one.
  t.addEventListener('mouseup', ev => ev.preventDefault(), { once: true })
}

export function useNoWheelNumbers(): void {
  useEffect(() => {
    document.addEventListener('wheel', blurOnWheel, { passive: true })
    document.addEventListener('focusin', selectOnFocus)
    return () => { document.removeEventListener('wheel', blurOnWheel); document.removeEventListener('focusin', selectOnFocus) }
  }, [])
}
