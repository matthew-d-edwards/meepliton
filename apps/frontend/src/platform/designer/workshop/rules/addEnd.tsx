// The one way to end the game: Game end's "+", and the to-do "No way to win yet", open this list. Each row writes a whole rule (it ends the game, and says who wins).
import { ReactNode, useEffect, useMemo, useState } from 'react'
import { useWorkshop } from '../ctx'
import { Picker } from '../Picker'
import { fromEntries } from '../pickerModel'
import { endMenu } from '../sentence/objectMenu'

const OPEN = 'dz-open-add-end'
type At = { x: number; y: number }
export function openAddEnd(from: HTMLElement | At): void {
  const at = 'getBoundingClientRect' in from ? (r => ({ x: r.left, y: r.bottom + 4 }))(from.getBoundingClientRect()) : from
  window.dispatchEvent(new CustomEvent<At>(OPEN, { detail: at }))
}

/** Mounted once in the Workshop: the list every "add an end" opens. */
export function AddEndPicker(): ReactNode {
  const ws = useWorkshop()
  const [at, setAt] = useState<At | null>(null)
  const tree = useMemo(() => endMenu(ws.def), [ws.def])
  const nodes = useMemo(() => fromEntries(tree.entries), [tree])
  useEffect(() => {
    const on = (e: Event): void => setAt((e as CustomEvent<At>).detail)
    window.addEventListener(OPEN, on)
    return () => window.removeEventListener(OPEN, on)
  }, [])
  return at ? <Picker title="Game end" nodes={nodes} at={at} onClose={() => setAt(null)} onPick={n => { setAt(null); const e = tree.byId.get(n.id); if (e) ws.commit(e.phrase, e.run) }} /> : null
}
