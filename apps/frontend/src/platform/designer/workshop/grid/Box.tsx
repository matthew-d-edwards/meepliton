import type { GameDefinition } from '../../../../engine/types'
import { startTileDrag } from './tileDrag'
import { BoxChip, boxChips } from './box'
import type { LayoutName } from './gridModel'

interface Props {
  def: GameDefinition
  layout: LayoutName
  readOnly: boolean
  /** Click or Enter on a chip. */
  onPick: (chip: BoxChip) => void
  /** The Delete beside a piece chip (the same confirm as everywhere). */
  onDelete: (chip: BoxChip) => void
  onHover: (chip: BoxChip | null, x: number, y: number) => void
  onDrop: (chip: BoxChip, x: number, y: number, dropped: boolean) => void
}

const GLYPH: Record<BoxChip['kind'], string> = { widget: '\u25A1', thing: '\u25A3', piece: '\u25C6' }

/** Things that are in the game but not on the table. A chip comes back on with a click or a drag onto the canvas. */
export function Box({ def, layout, readOnly, onPick, onDelete, onHover, onDrop }: Props) {
  const chips = boxChips(def, layout)
  if (chips.length === 0) return null
  return (
    <section className="dz-gr-box" aria-label="Not on the table">
      <h3 className="dz-gr-boxtitle">Not on the table</h3>
      <ul className="dz-gr-chips">
        {chips.map(c => (
          <li key={c.key}>
            <button
              type="button" className="dz-gr-chip" data-kind={c.kind} title={c.hint} disabled={readOnly && c.kind !== 'piece'}
              onClick={() => onPick(c)}
              onPointerDown={c.kind === 'piece' ? undefined : e => startTileDrag(e, c.label, {
                onMove: (x, y) => onHover(c, x, y),
                onEnd: (x, y, dropped) => { onHover(null, x, y); onDrop(c, x, y, dropped) },
              })}
            >
              <span aria-hidden="true">{GLYPH[c.kind]}</span> {c.label}
              {c.kind === 'widget' && <span className="sr-only">, hidden</span>}
            </button>
            {c.kind === 'piece' && !readOnly && <button type="button" className="dz-gr-chipx" aria-label={`Delete ${c.label}`} title={`Delete ${c.label}`} onClick={() => onDelete(c)}>{'\u00D7'}</button>}
          </li>
        ))}
      </ul>
    </section>
  )
}
