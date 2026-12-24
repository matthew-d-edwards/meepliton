// The grid pictures: a board's squares, to paint and to put pieces on, and the steps painted around a piece.
import { useRef, useState, type CSSProperties } from 'react'
import { placeName, SPACE_BUILTINS, squares, startPlace, startsOf } from './model/boards'
import { kindName, paint, properties, resizeBoard, rowsOf, setStart, startIn, type Def } from './model/objects'
import { NumberInput } from './Pick'
import { StartInput } from './PropertyForm'

export interface Cell { words: string; name: string; on?: boolean; centre?: boolean }

/** A grid of squares. A square is pressed with a click, a tap or the keyboard; a mouse held down goes on over the others. */
function GridPicture({ rows, cols, label, cell, onCell }: { rows: number; cols: number; label: string; cell: (row: number, col: number) => Cell; onCell?: (row: number, col: number) => void }) {
  const mouse = useRef(false)
  return (
    <div className="st-grid-wrap">
      <div className="st-grid" role="group" aria-label={label} style={{ '--cols': cols } as CSSProperties}>
        {Array.from({ length: rows * cols }, (_, i) => {
          const [r, c] = [Math.floor(i / cols), i % cols]
          const s = cell(r, c)
          return (
            <button type="button" key={i} className="st-square" aria-label={s.name} title={s.name} aria-pressed={s.on} data-centre={s.centre || undefined}
              disabled={!onCell || s.centre}
              onPointerDown={e => { if (e.pointerType === 'mouse' && e.button === 0) { mouse.current = true; onCell?.(r, c) } }}
              onPointerEnter={e => { if (e.pointerType === 'mouse' && e.buttons === 1 && mouse.current) onCell?.(r, c) }}
              onClick={e => { if (!(mouse.current && e.detail > 0)) onCell?.(r, c); mouse.current = false }}>
              {s.words}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** The squares a piece may step to, painted around it. */
export function StepGrid({ rows, cols, chosen, piece, onTick }: { rows: number; cols: number; chosen: string[]; piece: string; onTick: (offset: string) => void }) {
  const offsets = chosen.map(o => o.split(',').map(Number))
  const reachOf = (size: number, i: number) => Math.max(Math.min(size - 1, 4), ...offsets.map(o => Math.abs(o[i]!)))
  const [up, side] = [reachOf(rows, 0), reachOf(cols, 1)]
  return (
    <GridPicture rows={2 * up + 1} cols={2 * side + 1} label={`Painted steps around this ${piece}`} onCell={(r, c) => onTick(`${r - up},${c - side}`)}
      cell={(r, c) => {
        const [dr, dc] = [r - up, c - side]
        if (!dr && !dc) return { words: piece.slice(0, 3), name: `this ${piece}`, centre: true }
        const on = chosen.includes(`${dr},${dc}`)
        const name = [dr && `${Math.abs(dr)} ${dr < 0 ? 'up' : 'down'}`, dc && `${Math.abs(dc)} ${dc < 0 ? 'left' : 'right'}`].filter(Boolean).join(' ')
        return { words: on ? '●' : '', name, on }
      }} />
  )
}

/** A short mark for one piece where it starts: "Paw1", with whose when each player has their own. */
function marks(def: Def, board: string): Map<string, string[]> {
  const found = new Map<string, string[]>()
  for (const c of def.components.filter(x => startPlace(x) === board)) {
    c.items?.forEach((item, row) => startsOf(item).forEach((key, seat) => {
      if (seat >= (c.scope === 'player' ? def.meta.maxPlayers : 1)) return
      const mark = `${kindName(def, c.id).slice(0, 3)}${c.items!.length > 1 ? row + 1 : ''}${c.scope === 'player' ? `·P${seat + 1}` : ''}`
      found.set(key, [...(found.get(key) ?? []), mark])
    }))
  }
  return found
}

interface Props { def: Def; commit: (label: string, next: Def, coalesce?: boolean) => void }

const squareName = (r: number, c: number) => `row ${r + 1}, column ${c + 1}`

/** A board's size, its picture, and painting a property onto its squares. */
export function BoardFacts({ def, id, commit, onNote }: Props & { id: string; onNote: (words: string) => void }) {
  const board = def.boards!.find(b => b.id === id)!
  const { rows, cols } = board.generate
  const painted = properties(def, { on: 'place', id }).filter(p => p.fixed)
  const [chosen, setChosen] = useState('')
  const prop = painted.find(p => p.id === chosen) ?? painted[0]
  const [picked, setPicked] = useState<Record<string, unknown>>({})
  const blank = prop?.type === 'number' ? 0 : prop?.type === 'yesno' ? false : prop?.type === 'list' ? prop.values![0] : ''
  const value = prop && (picked[prop.id] ?? (prop.type === 'number' ? 1 : prop.type === 'yesno' ? true : prop.type === 'list' ? prop.values![1] ?? prop.values![0] : ''))
  const values = rowsOf(def, id)
  const starts = marks(def, id)
  const said = (row: Record<string, unknown>) => painted.flatMap(p => {
    const v = row[p.id]
    return p.type === 'yesno' ? (v === true ? [p.name] : []) : p.type === 'number' ? (v ? [`${p.name} ${v}`] : []) : v ? [String(v)] : []
  })
  const resize = (to: { rows?: number; cols?: number }) => {
    const made = resizeBoard(def, { id, rows, cols, ...to })
    commit('Size', made.def, true)
    if (made.lost) onNote(made.lost)
  }
  // Painting a list's first word over itself would do nothing, so a square pressed again is cleared.
  const press = (r: number, c: number) => {
    if (!prop) return
    const on = `${r},${c}`
    const now = values[r * cols + c]![prop.id]
    commit('Paint', paint(def, { board: id, prop: prop.id, on: [on], value: now === value ? blank : value }))
  }
  return (
    <div className="st-facts">
      <span className="st-row st-word">
        <NumberInput label="Rows" min={1} value={rows} onCommit={n => resize({ rows: n })} /> rows ×
        <NumberInput label="Columns" min={1} value={cols} onCommit={n => resize({ cols: n })} /> columns of squares
      </span>
      {prop && (
        <span className="st-row st-word">Paint
          <select aria-label="Paint property" value={prop.id} onChange={e => setChosen(e.target.value)}>
            {painted.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <StartInput label="Paint value" type={prop.type} values={prop.values} value={value} onChange={v => setPicked({ ...picked, [prop.id]: v })} />
        </span>
      )}
      <GridPicture rows={rows} cols={cols} label={`${placeName(def, id)} squares`} {...(prop ? { onCell: press } : {})}
        cell={(r, c) => {
          const words = [...said(values[r * cols + c]!), ...(starts.get(`${id}@${r},${c}`) ?? [])]
          return { words: words.join(' '), name: [squareName(r, c), ...words].join(', '), ...(prop ? { on: said(values[r * cols + c]!).length > 0 } : {}) }
        }} />
      <span>Built in: {SPACE_BUILTINS.map(p => p.name).join(', ')}, is empty, count, pieces here</span>
    </div>
  )
}

/** A kind of piece that starts on a board: whose set it is, and the square each piece starts on. */
export function StartSquares({ def, kind, commit }: Props & { kind: string }) {
  const set = def.components.find(c => c.id === kind)!
  const board = def.boards?.find(b => b.id === startPlace(set))
  const [at, setAt] = useState(0)
  if (!board) return null
  const each = set.scope === 'player'
  const seats = each ? def.meta.maxPlayers : 1
  const pieces = (set.items ?? []).flatMap((item, row) => Array.from({ length: seats }, (_, seat) => ({ row, seat, key: startsOf(item)[seat] })))
  const chosen = Math.min(at, pieces.length - 1)
  const name = (p: { row: number; seat: number }) => `${kindName(def, kind)} ${p.row + 1}${each ? `, player ${p.seat + 1}` : ''}`
  const starts = marks(def, board.id)
  const all = squares(board)
  return (
    <div className="st-facts">
      <label><input type="checkbox" checked={each} onChange={e => commit('Starts in', startIn(def, { kind, place: board.id, each: e.target.checked }))} />one set for each player</label>
      {each && <span className="st-type">shown for {seats} players (set under Game)</span>}
      {pieces.length > 0 && (
        <>
          <span className="st-row st-word">Place
            <select aria-label="Piece to place" value={chosen} onChange={e => setAt(Number(e.target.value))}>
              {pieces.map((p, i) => <option key={i} value={i}>{name(p)}</option>)}
            </select>
            on a square
          </span>
          <GridPicture rows={board.generate.rows} cols={board.generate.cols} label={`Where each ${kindName(def, kind)} starts`}
            onCell={(r, c) => {
              const p = pieces[chosen]!
              commit('Start square', setStart(def, { kind, row: p.row, seat: p.seat, key: `${board.id}@${all[r * board.generate.cols + c]}` }))
              setAt((chosen + 1) % pieces.length)
            }}
            cell={(r, c) => {
              const key = `${board.id}@${r},${c}`
              const here = starts.get(key) ?? []
              return { words: here.join(' '), name: [squareName(r, c), ...here].join(', '), on: pieces[chosen]?.key === key }
            }} />
        </>
      )}
    </div>
  )
}
