import type { VarView } from '../../../engine/types'
import { toImageRef } from '../images'
import { GameImage } from './GameImage'

/** A value's number, with its icon beside it when the game gives one. The label next to it stays the accessible name. */
export function VarValue({ v }: { v: Pick<VarView, 'value' | 'icon' | 'valueLabel'> }) {
  const icon = toImageRef(v.icon)
  const words = v.valueLabel !== undefined && v.valueLabel !== '' ? v.valueLabel : typeof v.value === 'boolean' ? (v.value ? 'yes' : 'no') : String(v.value)
  // A bare "?" is often not read out.
  const shown = words === '?' ? <><span aria-hidden="true" title="hidden">?</span><span className="sr-only">hidden</span></> : words
  return <>{icon && <GameImage image={icon} alt="" decorative inline />}{shown}</>
}
