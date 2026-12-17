// Dragging a tile (a palette item or a Box chip) onto the canvas, with a mouse or a pen. A touch screen taps instead, and
// the keyboard presses Enter: every drag has those twins. The canvas decides what the pointer is over; this only
// tracks the pointer and draws the small label that follows it.
import type { PointerEvent as ReactPointerEvent } from 'react'

export interface TileDragHooks {
  /** While dragging: the pointer, in client pixels. */
  onMove: (x: number, y: number) => void
  /** Released (`dropped` true) or cancelled with Escape (false). */
  onEnd: (x: number, y: number, dropped: boolean) => void
}

const THRESHOLD = 6

/** Start tracking from a tile's pointerdown. Returns nothing: it cleans up after itself. */
export function startTileDrag(e: ReactPointerEvent<HTMLElement>, label: string, hooks: TileDragHooks): void {
  if (e.pointerType === 'touch' || e.button !== 0) return
  const sx = e.clientX
  const sy = e.clientY
  let dragging = false
  let ghost: HTMLDivElement | null = null

  const place = (x: number, y: number): void => { if (ghost) ghost.style.transform = `translate(${x + 12}px, ${y + 12}px)` }
  const finish = (x: number, y: number, dropped: boolean): void => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('keydown', key, true)
    ghost?.remove()
    ghost = null
    if (dragging) {
      // The click that follows a drag must not add the item a second time.
      const stop = (ev: Event): void => { ev.stopPropagation(); ev.preventDefault() }
      window.addEventListener('click', stop, { capture: true, once: true })
      window.setTimeout(() => window.removeEventListener('click', stop, true), 0)
      hooks.onEnd(x, y, dropped)
    }
  }
  function move(ev: PointerEvent): void {
    if (!dragging) {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < THRESHOLD) return
      dragging = true
      ghost = document.createElement('div')
      ghost.className = 'dz-gr-ghost'
      ghost.textContent = label
      ghost.setAttribute('aria-hidden', 'true')
      document.body.appendChild(ghost)
    }
    place(ev.clientX, ev.clientY)
    hooks.onMove(ev.clientX, ev.clientY)
  }
  function up(ev: PointerEvent): void { finish(ev.clientX, ev.clientY, true) }
  function cancel(ev: PointerEvent): void { finish(ev.clientX, ev.clientY, false) }
  function key(ev: KeyboardEvent): void {
    if (ev.key === 'Escape' && dragging) { ev.stopPropagation(); ev.preventDefault(); finish(sx, sy, false) }
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('keydown', key, true)
}
