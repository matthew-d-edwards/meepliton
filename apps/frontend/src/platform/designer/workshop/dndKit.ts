// dnd-kit wiring: where a drop lands, and how arrow keys step from one valid drop target to the next.
import { closestCenter, CollisionDetection, KeyboardCoordinateGetter, pointerWithin } from '@dnd-kit/core'
import type { GameDefinition } from '../../../engine/types'
import { DragData, DropData, planDrop } from './dnd'

/** The smallest thing under the pointer wins (a space beats the board it sits on); with the keyboard, the nearest centre wins. */
export const collision: CollisionDetection = args => {
  const hits = pointerWithin(args)
  if (hits.length > 0) {
    const area = (id: string | number): number => {
      const r = args.droppableRects.get(id)
      return r ? r.width * r.height : Infinity
    }
    return hits.slice().sort((a, b) => area(a.id) - area(b.id))
  }
  return closestCenter(args)
}

export function makeKeyboardGetter(getDef: () => GameDefinition): KeyboardCoordinateGetter {
  return (event, { context, currentCoordinates }) => {
    const step = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[event.code]
    const { active, droppableContainers, droppableRects, collisionRect } = context
    if (!step || !active || !collisionRect) return undefined
    event.preventDefault()
    const drag = active.data.current as DragData | undefined
    if (!drag) return undefined
    const def = getDef()
    const targets = droppableContainers.getEnabled().filter(c => {
      const node = c.node.current
      const d = c.data.current as DropData | undefined
      return !!node && !!d && !!droppableRects.get(c.id) && planDrop(def, drag, d) !== null
    })
    targets.sort((a, b) => {
      const an = a.node.current, bn = b.node.current
      if (!an || !bn) return 0
      const pos = an.compareDocumentPosition(bn)
      return pos & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : pos & Node.DOCUMENT_POSITION_PRECEDING ? 1 : 0
    })
    if (targets.length === 0) return undefined
    const cx = currentCoordinates.x + collisionRect.width / 2
    const cy = currentCoordinates.y + collisionRect.height / 2
    let at = -1
    let best = Infinity
    targets.forEach((t, i) => {
      const r = droppableRects.get(t.id)
      if (!r) return
      const dx = r.left + r.width / 2 - cx
      const dy = r.top + r.height / 2 - cy
      const dist = dx * dx + dy * dy
      if (dist < 4 && dist < best) { best = dist; at = i }
    })
    const next = at < 0 ? (step > 0 ? 0 : targets.length - 1) : (at + step + targets.length) % targets.length
    const r = droppableRects.get(targets[next].id)
    if (!r) return undefined
    return { x: r.left + (r.width - collisionRect.width) / 2, y: r.top + (r.height - collisionRect.height) / 2 }
  }
}
