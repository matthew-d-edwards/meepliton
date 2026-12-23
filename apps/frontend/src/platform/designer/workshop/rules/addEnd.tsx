// The one way to end the game: Game end's "+", and the to-do "No way to win yet", open this list. Each row writes a whole rule (it ends the game, and says who wins).
import { ReactNode, useMemo } from 'react'
import { type Point, ask, below, useAsked } from '../ask'
import { useWorkshop } from '../ctx'
import { Picker } from '../Picker'
import { fromEntries } from '../pickerModel'
import { endMenu } from '../sentence/objectMenu'

export const openAddEnd = (from: HTMLElement | Point): void => ask('addEnd', below(from))

/** Mounted once in the Workshop: the list every "add an end" opens. */
export function AddEndPicker(): ReactNode {
  const ws = useWorkshop()
  const [at, setAt] = useAsked('addEnd')
  const tree = useMemo(() => endMenu(ws.def), [ws.def])
  const nodes = useMemo(() => fromEntries(tree.entries), [tree])
  return at ? <Picker title="Game end" nodes={nodes} at={at} onClose={() => setAt(null)} onPick={n => { setAt(null); const e = tree.byId.get(n.id); if (e) ws.commit(e.phrase, e.run) }} /> : null
}
