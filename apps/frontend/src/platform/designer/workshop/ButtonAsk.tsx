// Adding a button asks what it does, once, whichever way it was added (a tile, a drop, the command list).
import type { ReactNode } from 'react'
import { useWorkshop } from './ctx'
import { useAsked } from './ask'
import { Picker } from './Picker'
import { buttonCmd, buttonChoices } from './rules/addMove'

/** Mounted once in the Workshop. */
export function ButtonAsk(): ReactNode {
  const ws = useWorkshop()
  const [ask, setAsk] = useAsked('button')
  return ask ? (
    <Picker title="What does the button do?" nodes={buttonChoices(ws.def)} at={{ x: Math.max(16, window.innerWidth / 2 - 160), y: 120 }} onClose={() => setAsk(null)}
      onPick={n => { setAsk(null); if (n.value) ws.commit('Add Button', buttonCmd(n.value, ask)) }} />
  ) : null
}
