// A number field that has focus must not change when the mouse wheel goes over it: a scroll would quietly change a deck count or a total.
import { useEffect } from 'react'

/** Takes focus off a number field the wheel is turned over, before the browser would step its value. */
export function blurOnWheel(e: Pick<WheelEvent, 'target'>): void {
  const a = document.activeElement
  if (a instanceof HTMLInputElement && a.type === 'number' && e.target === a) a.blur()
}

export function useNoWheelNumbers(): void {
  useEffect(() => {
    document.addEventListener('wheel', blurOnWheel, { passive: true })
    return () => document.removeEventListener('wheel', blurOnWheel)
  }, [])
}
