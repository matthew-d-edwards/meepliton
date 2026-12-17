import type { VarView } from '../../../engine/types'
import { toImageRef } from '../images'
import { GameImage } from './GameImage'

/** A value's number, with its icon beside it when the game gives one. The label next to it stays the accessible name. */
export function VarValue({ v }: { v: Pick<VarView, 'value' | 'icon' | 'valueLabel'> }) {
  const icon = toImageRef(v.icon)
  return <>{icon && <GameImage image={icon} alt="" decorative inline />}{v.valueLabel !== undefined && v.valueLabel !== '' ? v.valueLabel : String(v.value)}</>
}
