// The "your / the next player's / the previous player's" chip that sits before a player's own place or value.
import type { Expr } from '../../../../engine/types'
import { PickerButton } from '../Picker'
import type { SlotItem } from './slotTypes'
import { WHO_ORDER, WHO_WORDS, Who, directWho, withWho } from './who'

export function WhoChip({ node, label, ro, onChange }: { node: Expr; label: string; ro: boolean; onChange: (n: Expr) => void }) {
  const who = directWho(node)
  if (who === null) return null
  const items: SlotItem[] = WHO_ORDER.map((w: Who, i) => ({ id: w, label: WHO_WORDS[w], group: '', rank: i, node: withWho(node, w) }))
  return <PickerButton label={`${label}: whose`} text={WHO_WORDS[who]} items={items} currentId={who} ro={ro} onPick={it => it.node !== undefined && onChange(it.node)} />
}
