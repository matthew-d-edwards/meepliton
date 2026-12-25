// Moving and resizing by pressing, for who cannot drag and has no arrow keys (WCAG 2.5.7).
import free from './free.module.css'

const ARROWS = [['←', 'left', -1, 0], ['↑', 'up', 0, -1], ['↓', 'down', 0, 1], ['→', 'right', 1, 0]] as const
const SIZES = [['Narrower', -1, 0], ['Wider', 1, 0], ['Shorter', 0, -1], ['Taller', 0, 1]] as const

export function Nudge({ name, onMove, onSize, onDone }: { name: string; onMove: (dx: number, dy: number) => void; onSize?: (dw: number, dh: number) => void; onDone: () => void }) {
  return (
    <div className={free.nudge} role="group" aria-label={`Adjust ${name}`}>
      <span>{name}</span>
      {ARROWS.map(([mark, word, dx, dy]) => <button type="button" key={word} aria-label={`${name} ${word}`} onClick={() => onMove(dx, dy)}>{mark}</button>)}
      {onSize && SIZES.map(([word, dw, dh]) => <button type="button" key={word} aria-label={`${name} ${word.toLowerCase()}`} onClick={() => onSize(dw, dh)}>{word}</button>)}
      <button type="button" aria-label={`Done with ${name}`} onClick={onDone}>Done</button>
    </div>
  )
}
