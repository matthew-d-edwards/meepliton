import { useEffect, useMemo, useRef, useState } from 'react'
import type { BoardDef, BoardGenerator } from '../../../../engine/types'
import type { Cmd } from '../commands'
import { radioArrows, useRadioStops } from '../radioGroup'
import { BoardEditLayer } from './BoardEditLayer'
import {
  Brush, DEFAULT_BRUSHES, ERASE_BRUSH, OFF_BRUSH, PALETTE, SHAPES, ShapeKind, brushesOf, checkerIds, editBoard, makeBrush, paintBoard, renameSpace,
  fits, resolveSpaces, reshape, resized, setCornersAndSides, shapeOf, withGenerator, withCorners,
} from './tools'

interface Props {
  board: BoardDef
  boards: BoardDef[]
  setBoardId: (id: string) => void
  readOnly: boolean
  commit: (label: string, cmd: Cmd) => boolean
}

/** A small number control: minus, the value, plus. */
function Stepper({ label, value, min, onChange, canGrow }: { label: string; value: number; min: number; onChange: (n: number) => void; canGrow: boolean }) {
  return (
    <div className="dz-be-stepper" role="group" aria-label={label}>
      <span className="dz-be-steplabel" aria-hidden="true">{label}</span>
      <button type="button" className="dz-quiet dz-be-step" aria-label={`Fewer ${label.toLowerCase()}`} title={value <= min ? 'At the least' : undefined} disabled={value <= min} onClick={() => onChange(value - 1)}>{'\u2212'}</button>
      {/* A number can be typed: it is taken when the box is left or Enter is pressed. */}
      <input type="number" className="dz-be-stepval dz-be-stepin" aria-label={label} key={value} defaultValue={value} min={min} disabled={!canGrow && value <= min}
        onBlur={e => { const n = Math.round(Number(e.currentTarget.value)); if (Number.isFinite(n) && e.currentTarget.value !== '' && n !== value && n >= min && n <= 400 && (canGrow || n < value)) onChange(n) }}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      <button type="button" className="dz-quiet dz-be-step" aria-label={`More ${label.toLowerCase()}`} title={canGrow ? undefined : 'No room'} disabled={!canGrow} onClick={() => onChange(value + 1)}>+</button>
    </div>
  )
}

const swatch = (color: string | undefined): string | undefined => (color && PALETTE.includes(color as typeof PALETTE[number]) ? color : undefined)

function BrushChip({ brush, on, onPick }: { brush: Brush; on: boolean; onPick: () => void }) {
  return (
    <button type="button" className="dz-quiet dz-be-chip" aria-pressed={on} onClick={onPick} title={brush.erase ? 'Take paint off' : brush.off ? 'Switch spaces off: a hole in the board' : undefined}>
      <span className="dz-be-dot" data-c={swatch(brush.color)} data-off={brush.off ? 'true' : undefined} aria-hidden="true" />
      {brush.label}
    </button>
  )
}

/**
 * Board editing on the canvas: the shape, its size, the brushes and the board drawn live. Every change goes through
 * `commit`, so each is one undo step (a whole paint drag is one).
 */
export function BoardEditor({ board, boards, setBoardId, readOnly, commit }: Props) {
  const [brushes, setBrushes] = useState<Brush[]>(DEFAULT_BRUSHES)
  const [brush, setBrush] = useState<Brush>(DEFAULT_BRUSHES[0])
  const [selection, setSelection] = useState<string[]>([])
  const [adding, setAdding] = useState(false)
  const [kindName, setKindName] = useState('')
  const [kindColor, setKindColor] = useState<string>('dark')
  const nameRef = useRef<HTMLInputElement>(null)
  const swatchRef = useRadioStops<HTMLDivElement>()
  useEffect(() => { if (adding) nameRef.current?.focus() }, [adding])
  useEffect(() => { setSelection([]) }, [board.id])

  const gen = board.generate
  const shape = shapeOf(gen)
  const used = useMemo(() => brushesOf(board), [board])
  const chips = useMemo(() => {
    const list = [...brushes]
    for (const b of used) if (!list.some(x => x.id === b.id)) list.push(b)
    return list
  }, [brushes, used])
  const spaces = useMemo(() => resolveSpaces(board).spaces, [board])

  const paint = (ids: string[], using?: Brush): void => {
    const b = using ?? brush
    const word = b.erase ? 'Cleared' : b.off ? 'Switched off' : `Painted ${b.label}`
    commit(`${word} ${ids.length === 1 ? 'a space' : `${ids.length} spaces`}`, d => {
      const next = editBoard(d, board.id, bd => paintBoard(bd, ids, b))
      return next === d ? null : { def: next, message: `${word} ${ids.length === 1 ? '1 space' : `${ids.length} spaces`}.` }
    })
  }
  const rename = (id: string, label: string): void => {
    commit('Renamed a space', d => {
      const next = editBoard(d, board.id, bd => renameSpace(bd, id, label))
      return next === d ? null : { def: next, message: label.trim() ? `Named the space ${label.trim()}.` : 'Gave the space its own name back.' }
    })
  }
  const setGenerator = (g: BoardGenerator, what: string): void => {
    commit(what, d => {
      const next = editBoard(d, board.id, bd => withGenerator(bd, g))
      return next === d ? null : { def: next, message: `${what}.` }
    })
  }
  const toggleCorners = (on: boolean): void => { commit(on ? 'Turned corners on' : 'Turned corners off', d => setCornersAndSides(d, board.id, { corners: on })) }
  const toggleSides = (on: boolean): void => { commit(on ? 'Turned sides on' : 'Turned sides off', d => setCornersAndSides(d, board.id, { sides: on })) }
  const pickShape = (s: ShapeKind): void => {
    if (readOnly || s === shape) return
    setGenerator(reshape(gen, s), `Changed the board to a ${s}`)
  }
  const size = (patch: { rows?: number; cols?: number; count?: number; perRow?: number }): void => {
    if (!gen) return
    const next = resized(gen, patch)
    if (JSON.stringify(next) !== JSON.stringify(gen)) setGenerator(next, 'Resized the board')
  }
  const checker = (): void => {
    const ids = checkerIds(spaces, selection.length > 0 ? new Set(selection) : undefined)
    setSelection([])
    paint(ids)
  }
  const addKind = (): void => {
    const name = kindName.trim()
    if (!name) return
    const b = makeBrush(name, kindColor === 'none' ? undefined : kindColor)
    setBrushes(l => (l.some(x => x.id === b.id) ? l : [...l, b]))
    setBrush(b)
    setAdding(false); setKindName('')
  }

  const sizer = gen && (gen.kind === 'grid' || gen.kind === 'hex' ? (
    <>
      <Stepper label="Rows" value={gen.rows} min={1} canGrow={!readOnly && fits({ ...gen, rows: gen.rows + 1 })} onChange={n => size({ rows: n })} />
      <Stepper label="Columns" value={gen.cols} min={1} canGrow={!readOnly && fits({ ...gen, cols: gen.cols + 1 })} onChange={n => size({ cols: n })} />
    </>
  ) : (
    <>
      <Stepper label="Spaces" value={gen.count} min={1} canGrow={!readOnly && gen.count < 400} onChange={n => size({ count: n })} />
      <Stepper label="In a row" value={gen.perRow ?? Math.min(10, gen.count)} min={1} canGrow={!readOnly && (gen.perRow ?? 10) < gen.count} onChange={n => size({ perRow: n })} />
    </>
  ))

  const rowLabel = gen?.kind === 'grid' || gen?.kind === 'hex'

  return (
    <div className="dz-be">
      <div className="dz-be-bar">
        {boards.length > 1 && (
          <label className="dz-be-pick">
            <span className="dz-be-steplabel">Board</span>
            <select value={board.id} onChange={e => setBoardId(e.target.value)} aria-label="Board to edit">
              {boards.map(b => <option key={b.id} value={b.id}>{b.label || b.id}</option>)}
            </select>
          </label>
        )}
        {gen && (
          <>
            {gen.kind === 'track' && sizer}
            <div role="group" aria-label="Shape" className="dz-be-shapes">
              {SHAPES.map(s => (
                <button key={s.id} type="button" className="dz-quiet dz-be-shape-btn" aria-pressed={s.id === shape} disabled={readOnly} onClick={() => pickShape(s.id)}>{s.label}</button>
              ))}
            </div>
            {gen.kind !== 'track' && sizer}
            {gen.kind !== 'track' && (
              <>
                <button type="button" className="dz-quiet dz-be-chip" aria-pressed={gen.corners === true} disabled={readOnly || (gen.corners !== true && !fits(withCorners(gen, true)))}
                  onClick={() => toggleCorners(gen.corners !== true)}>Corners</button>
                <button type="button" className="dz-quiet dz-be-chip" aria-pressed={gen.sides === true} disabled={readOnly || gen.corners !== true}
                  onClick={() => toggleSides(gen.sides !== true)}>Sides</button>
              </>
            )}
            {gen.kind === 'grid' && (
              <button type="button" className="dz-quiet dz-be-chip" aria-pressed={gen.diagonals === true} disabled={readOnly}
                onClick={() => setGenerator(gen.diagonals === true ? { kind: 'grid', rows: gen.rows, cols: gen.cols } : { ...gen, diagonals: true }, gen.diagonals === true ? 'Turned diagonal links off' : 'Turned diagonal links on')}>Diagonals</button>
            )}
          </>
        )}
      </div>
      {!readOnly && (
        <div className="dz-be-bar dz-be-brushes" role="group" aria-label="Brush">
          {chips.map(b => <BrushChip key={b.id} brush={b} on={brush.id === b.id} onPick={() => setBrush(b)} />)}
          <BrushChip brush={OFF_BRUSH} on={brush.id === OFF_BRUSH.id} onPick={() => setBrush(OFF_BRUSH)} />
          <BrushChip brush={ERASE_BRUSH} on={brush.id === ERASE_BRUSH.id} onPick={() => setBrush(ERASE_BRUSH)} />
          {adding ? (
            <form className="dz-be-newkind" onSubmit={e => { e.preventDefault(); addKind() }} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setAdding(false) } }}>
              <input ref={nameRef} className="dz-be-kindname" value={kindName} maxLength={24} aria-label="Name of the new kind" placeholder="Name" onChange={e => setKindName(e.target.value)} />
              <div role="radiogroup" aria-label="Colour" className="dz-be-swatches" ref={swatchRef} onKeyDown={radioArrows}>
                {['none', ...PALETTE].map(c => (
                  <button key={c} type="button" role="radio" aria-checked={kindColor === c} aria-label={c === 'none' ? 'No colour' : c} className="dz-be-swatch" data-c={c === 'none' ? undefined : c} data-none={c === 'none' ? 'true' : undefined} onClick={() => setKindColor(c)} />
                ))}
              </div>
              <button type="submit" className="dz-quiet" disabled={!kindName.trim()}>Add kind</button>
            </form>
          ) : (
            <button type="button" className="dz-quiet dz-be-chip" onClick={() => setAdding(true)} title="Add a kind of space">+ Kind</button>
          )}
          {rowLabel && <button type="button" className="dz-quiet dz-be-chip dz-be-fill" onClick={checker} title="Paint every other square with the brush">Checker fill</button>}
        </div>
      )}
      <BoardEditLayer
        board={board} brush={brush} readOnly={readOnly}
        selection={selection} setSelection={setSelection}
        onPaint={paint} onRename={rename} onResize={g => setGenerator(g, 'Resized the board')}
      />
    </div>
  )
}
