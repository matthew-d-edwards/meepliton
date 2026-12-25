import type { VarView } from '../../../engine/types'
import { toImageRef } from '../images'
import look from '../look.module.css'
import { GameImage } from './GameImage'

type Shown = Pick<VarView, 'value' | 'icon' | 'valueLabel' | 'display' | 'max'>

/** Where the pips of each face sit on a three by three grid. */
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
/** A row of tokens is counted out up to this many; past it, one token and the number. */
const COUNTED = 12

/** A die showing the number: pips for 1 to 6, the figure for anything else. It tumbles when the number changes. */
export function Die({ n }: { n: number }) {
  const pips = PIPS[n]
  return (
    <span className={look.die} key={n} data-die={n} aria-hidden="true">
      {pips ? Array.from({ length: 9 }, (_, i) => <span key={i} className={pips.includes(i) ? look.dot : undefined} />) : <span className={look.dieFigure}>{n}</span>}
    </span>
  )
}

/** A track from nothing to the most the value can be, with a marker where it stands. */
function Track({ n, max }: { n: number; max?: number }) {
  const end = Math.max(max ?? 10, n, 1)
  const every = end > 40 ? 10 : end > 16 ? 5 : 1
  return (
    <span className={look.track} aria-hidden="true" style={{ '--steps': end + 1 } as React.CSSProperties}>
      {Array.from({ length: end + 1 }, (_, i) => (
        <span key={i} className={look.step} data-at={i === n || undefined} data-passed={i < n || undefined} data-mark={i % every === 0 || i === end || undefined}>{i === n || i % every === 0 || i === end ? i : ''}</span>
      ))}
    </span>
  )
}

/** A value as the game wants it drawn: its number or words (with its icon), a die, a track or a row of tokens. The label next to it stays the accessible name. */
export function VarValue({ v }: { v: Shown }) {
  const icon = toImageRef(v.icon)
  const words = v.valueLabel !== undefined && v.valueLabel !== '' ? v.valueLabel : typeof v.value === 'boolean' ? (v.value ? 'yes' : 'no') : String(v.value)
  const n = typeof v.value === 'number' && Number.isInteger(v.value) && v.value >= 0 ? v.value : null
  if (n !== null && v.display === 'die') return <><Die n={n} /><span className="sr-only">{words}</span></>
  if (n !== null && v.display === 'track') return <><Track n={n} max={v.max} /><span className="sr-only">{words}{v.max !== undefined ? ` of ${v.max}` : ''}</span></>
  if (n !== null && v.display === 'tokens') {
    const token = (i: number) => (icon ? <GameImage key={i} className={look.tokenArt} image={icon} alt="" decorative inline /> : <span key={i} className={look.token} />)
    return (
      <>
        <span className={look.tokens} aria-hidden="true" data-many={n > COUNTED || undefined}>
          {n > COUNTED ? token(0) : Array.from({ length: n }, (_, i) => token(i))}
        </span>
        <span className={look.tokenCount}>{words}</span>
      </>
    )
  }
  // A bare "?" is often not read out.
  const shown = words === '?' ? <><span aria-hidden="true" title="hidden">?</span><span className="sr-only">hidden</span></> : words
  return <>{icon && <GameImage image={icon} alt="" decorative inline />}{shown}</>
}
