import { useDroppable } from '@dnd-kit/core'
import type { GameDefinition } from '../../../../engine/types'
import { InfoButton } from '../../ui'
import { dropId } from './tray-ids'
import { pieceTotal, countIsComputed, mostUsed, hasOtherSetup } from './placing'

/** How strokes pick spaces: every one, every other (the dark squares of a checkerboard), or the other half. */
export type Pattern = 'all' | 'odd' | 'even'
export const OFF = '__off__'

interface Props {
  def: GameDefinition
  readOnly: boolean
  /** The piece in hand, OFF for the eraser, or null. */
  piece: string | null
  setPiece: (id: string | null) => void
  owner: string
  setOwner: (o: string) => void
  pattern: Pattern
  setPattern: (p: Pattern) => void
  seats: number
  hasBoard: boolean
  onStartIn: (placeId: string) => void
}

export const initial = (id: string): string => (id.trim().charAt(0) || '?').toUpperCase()

function PlaceChip({ id, label, count, scope, disabled, onPick }: { id: string; label: string; count: number; scope: 'shared' | 'player'; disabled: boolean; onPick: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: dropId(id), data: { type: 'thing', thing: { kind: 'place', id } } })
  return (
    <button ref={setNodeRef} type="button" className={`dz-quiet dz-su-chip${isOver ? ' dz-su-over' : ''}`} disabled={disabled} onClick={onPick}
      title={disabled ? 'Pick a piece first' : `Start here: ${label}${scope === 'player' ? ' (one for each player)' : ''}`} aria-label={`Start in ${label}${scope === 'player' ? ', one for each player' : ''}${count > 0 ? `, ${count} start here` : ''}`}>
      <span aria-hidden="true">{scope === 'player' ? '\u2630' : '\u25A4'}</span>
      {label}{count > 0 && <span className="dz-su-count">{count}</span>}
    </button>
  )
}

/** The tray: pick a piece and who owns it, how strokes fill, and drop it into a place. Everything else is the canvas. */
export function Tray({ def, readOnly, piece, setPiece, owner, setOwner, pattern, setPattern, seats, hasBoard, onStartIn }: Props) {
  const chosen = def.components.find(c => c.id === piece)
  const perPlayer = chosen?.scope === 'player'
  const startsIn = (zoneId: string): number => def.components.filter(c => c.zone === zoneId).reduce((n, c) => n + pieceTotal(c), 0)
  const patterns: { id: Pattern; label: string; tip: string }[] = [
    { id: 'all', label: 'Every square', tip: 'Every space the stroke crosses' },
    { id: 'odd', label: 'Every other', tip: 'Only every other space, like the dark squares of a checkerboard' },
    { id: 'even', label: 'The rest', tip: 'The spaces Every other leaves out' },
  ]
  return (
    <div className="dz-su-tray" role="region" aria-label="Pieces for the start">
      <div className="dz-su-row" role="group" aria-label="Piece to put down">
        {def.components.length === 0 && <span className="dz-su-none">No pieces yet</span>}
        {def.components.map(c => {
          const total = pieceTotal(c)
          const used = mostUsed(def, c.id, seats)
          return (
            <button key={c.id} type="button" className="dz-quiet dz-su-chip" aria-pressed={piece === c.id} disabled={readOnly} onClick={() => setPiece(piece === c.id ? null : c.id)}
              title={`${c.id}${c.scope === 'player' ? ', one set for each player' : ''}`}>
              <span className="dz-be-token dz-su-swatch" data-seat={c.scope === 'player' ? '0' : 'x'} aria-hidden="true">{initial(c.id)}</span>
              {c.id}
              {!countIsComputed(c) && <span className="dz-su-count"><span aria-hidden="true">{used}/{total}</span><span className="sr-only">{`, ${used} of ${total} on the board`}</span></span>}
            </button>
          )
        })}
        {hasBoard && (
          <button type="button" className="dz-quiet dz-su-chip" aria-pressed={piece === OFF} disabled={readOnly} onClick={() => setPiece(piece === OFF ? null : OFF)} title="Take pieces off the spaces you cross">
            <span aria-hidden="true">{'\u2715'}</span> Take off
          </button>
        )}
        {hasOtherSetup(def) && <InfoButton label="About the other start steps" text="This game also has start steps written in Rules. They run too, and stay as they are. The pieces they place show here as dashed circles." />}
      </div>

      {chosen && hasBoard && (
        <div className="dz-su-row">
          {perPlayer && (
            <div role="group" aria-label="Whose pieces" className="dz-su-seg">
              <span className="dz-su-lab" aria-hidden="true">Seat</span>
              {Array.from({ length: seats }, (_, i) => (
                <button key={i} type="button" className="dz-quiet dz-su-seatbtn" aria-label={`Seat ${i + 1}`} aria-pressed={owner === `seat:${i + 1}`} onClick={() => setOwner(`seat:${i + 1}`)}>{i + 1}</button>
              ))}
              <button type="button" className="dz-quiet dz-su-seatbtn dz-su-each" aria-label="Each player" aria-pressed={owner === 'each'} title="One for each player, on every space" onClick={() => setOwner('each')}>Each</button>
            </div>
          )}
          <div role="group" aria-label="Which spaces a stroke fills" className="dz-su-seg">
            {patterns.map(p => (
              <button key={p.id} type="button" className="dz-quiet dz-su-seatbtn" aria-pressed={pattern === p.id} title={p.tip} onClick={() => setPattern(p.id)}>{p.label}</button>
            ))}
          </div>
        </div>
      )}

      {def.zones.length > 0 && (
        <div className="dz-su-row" role="group" aria-label="Places the pieces can start in">
          <span className="dz-su-lab" aria-hidden="true">Start in</span>
          {def.zones.map(z => <PlaceChip key={z.id} id={z.id} label={z.label || z.id} count={startsIn(z.id)} scope={z.scope} disabled={readOnly || !chosen} onPick={() => onStartIn(z.id)} />)}
        </div>
      )}
    </div>
  )
}
