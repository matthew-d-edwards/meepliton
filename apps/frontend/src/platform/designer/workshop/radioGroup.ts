// Radio groups built from buttons: one tab stop (the chosen one, or the first), arrows choose the neighbour.
import { KeyboardEvent, RefObject, useLayoutEffect, useRef } from 'react'

const RADIOS = '[role="radio"]:not(:disabled)'

/** Put on the group's `onKeyDown`: arrows (and Home/End) move to the next radio that can be chosen and choose it. */
export function radioArrows(e: KeyboardEvent<HTMLElement>): void {
  if (e.altKey || e.ctrlKey || e.metaKey) return
  const radios = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(RADIOS))
  if (radios.length === 0) return
  const at = radios.indexOf(document.activeElement as HTMLElement)
  let to = -1
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (at + 1) % radios.length
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (Math.max(0, at) - 1 + radios.length) % radios.length
  else if (e.key === 'Home') to = 0
  else if (e.key === 'End') to = radios.length - 1
  if (to < 0) return
  e.preventDefault(); e.stopPropagation()
  radios[to].focus()
  radios[to].click()
}

/** Put on the group's element: after every render the chosen radio is the one tab stop (the first when none is chosen). */
export function useRadioStops<E extends HTMLElement>(): RefObject<E> {
  const ref = useRef<E>(null)
  useLayoutEffect(() => {
    const radios = Array.from(ref.current?.querySelectorAll<HTMLElement>(RADIOS) ?? [])
    const stop = radios.find(r => r.getAttribute('aria-checked') === 'true') ?? radios[0]
    for (const r of radios) r.tabIndex = r === stop ? 0 : -1
  })
  return ref
}
