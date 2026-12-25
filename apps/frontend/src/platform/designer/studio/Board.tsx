// The board pictures: a board's spaces, to paint, to put pieces on and to link, and the steps painted around a piece.
import { HeldSelect } from '../HeldSelect'
import { useContext, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Announce } from './focus'
import { hasForward, placeName, shapeOf, spaceIds, spaceName, startPlace, startsOf, WAYS } from './model/boards'
import { cell, drawBoard, kindName, paint, placeSpace, properties, resizeBoard, rowsOf, setStart, startIn, sync, type Def, type MapLink, type StudioBoard } from './model/objects'
import { forwards, setForward } from './model/point'
import { sayStep } from './model/words'
import { NumberInput } from './Pick'
import { StartInput } from './PropertyForm'

export interface Cell { words: string; name: string; on?: boolean; centre?: boolean }

/** A grid of squares. A square is pressed with a click, a tap or the keyboard; a mouse held down goes on over the others. */
function GridPicture({ rows, cols, label, cell, onCell }: { rows: number; cols: number; label: string; cell: (row: number, col: number) => Cell; onCell?: (row: number, col: number) => void }) {
  const mouse = useRef(false)
  // The grid is one Tab stop: the arrows, Home and End move about it.
  const [at, setAt] = useState(0)
  const open = (i: number) => !cell(Math.floor(i / cols), i % cols).centre
  const stop = at < rows * cols && open(at) ? at : open(0) ? 0 : 1
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const [r, c] = [Math.floor(stop / cols), stop % cols]
    const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [-cols, -1], ArrowDown: [cols, -1], Home: [1, r * cols], End: [-1, r * cols + cols - 1] } as Record<string, number[]>)[e.key]
    if (!step) return
    e.preventDefault()
    const [by, from] = step as [number, number]
    const inside = (i: number) => (Math.abs(by) === cols ? i >= 0 && i < rows * cols : i >= r * cols && i < (r + 1) * cols)
    let to = e.key === 'Home' || e.key === 'End' ? from : r * cols + c + by
    while (inside(to) && !open(to)) to += by
    if (!inside(to)) return
    setAt(to)
    ;(e.currentTarget.children[to] as HTMLElement).focus()
  }
  return (
    <div className="st-grid-wrap">
      <div className="st-grid" role="group" aria-label={label} style={{ '--cols': cols } as CSSProperties} onKeyDown={onKeyDown}>
        {Array.from({ length: rows * cols }, (_, i) => {
          const [r, c] = [Math.floor(i / cols), i % cols]
          const s = cell(r, c)
          return (
            <button type="button" key={i} className="st-square" aria-label={s.name} title={s.name} aria-pressed={s.on} data-centre={s.centre || undefined}
              disabled={!onCell || s.centre} tabIndex={i === stop ? 0 : -1} onFocus={() => setAt(i)}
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
        return { words: on ? '●' : '', name: sayStep(`${dr},${dc}`), on }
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

/** Where each space of a board that is no square grid stands, in percent across and down. */
function spots(b: StudioBoard): { id: string; x: number; y: number }[] {
  const g = b.generate
  return spaceIds(b).map((id, i) => {
    if (g?.kind === 'hex') {
      const [r, c] = [Math.floor(i / g.cols), i % g.cols]
      return { id, x: ((c + 0.5 + (r % 2) / 2) / (g.cols + 0.5)) * 100, y: ((r + 0.5) / g.rows) * 100 }
    }
    if (g?.kind === 'track') {
      // As the table draws it: clockwise from the bottom.
      const a = Math.PI / 2 + (2 * Math.PI * i) / g.count
      return { id, x: 50 + 46 * Math.cos(a), y: 50 + 44 * Math.sin(a) }
    }
    const s = b.spaces?.[i]
    return { id, x: s?.x ?? 50, y: s?.y ?? 50 }
  })
}

/** A board's spaces as buttons: the grid of a square board, else each space where it stands, with the links drawn by hand. */
function BoardPicture({ board, label, cell, onCell }: { board: StudioBoard; label: string; cell: (id: string) => Cell; onCell?: (id: string) => void }) {
  const g = board.generate
  if (g?.kind === 'grid') return <GridPicture rows={g.rows} cols={g.cols} label={label} cell={(r, c) => cell(`${r},${c}`)} {...(onCell ? { onCell: (r: number, c: number) => onCell(`${r},${c}`) } : {})} />
  const all = spots(board)
  const at = new Map(all.map(s => [s.id, s]))
  return (
    <div className="st-grid-wrap">
      <div className="st-map" role="group" aria-label={label} data-ring={g?.kind === 'track' || undefined}>
        {g?.kind === 'track' && <span className="st-turn" aria-hidden="true">{'\u21bb'}</span>}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {board.links?.map((l, i) => <line key={i} x1={at.get(l.from)?.x} y1={at.get(l.from)?.y} x2={at.get(l.to)?.x} y2={at.get(l.to)?.y} />)}
        </svg>
        {all.map(({ id, x, y }) => {
          const s = cell(id)
          return (
            <button type="button" key={id} className="st-square st-spot" style={{ left: `${x}%`, top: `${y}%`, ...(g?.kind === 'track' && g.count > 16 ? { width: 32, height: 32 } : {}) }} aria-label={s.name} title={s.name} aria-pressed={s.on}
              disabled={!onCell} onClick={() => onCell?.(id)}>
              {s.words || spaceName(board, id).replace('space ', '').replace(/row (\d+), column (\d+)/, '$1·$2')}
            </button>
          )
        })}
      </div>
    </div>
  )
}

interface Props { def: Def; commit: (label: string, next: Def, coalesce?: boolean) => void }

/** A board's size, its picture, and painting a property onto its squares. */
export function BoardFacts({ def, id, commit, onNote }: Props & { id: string; onNote: (words: string) => void }) {
  const board = def.boards!.find(b => b.id === id)!
  const g = board.generate
  const shape = shapeOf(board)
  const ids = spaceIds(board)
  const painted = properties(def, { on: 'place', id }).filter(p => p.fixed)
  const [chosen, setChosen] = useState('')
  const prop = painted.find(p => p.id === chosen) ?? painted[0]
  const [picked, setPicked] = useState<Record<string, unknown>>({})
  const value = prop && (picked[prop.id] ?? (prop.type === 'number' ? 1 : prop.type === 'yesno' ? true : prop.type === 'list' ? prop.values![1] ?? prop.values![0] : ''))
  const values = rowsOf(def, id)
  const starts = marks(def, id)
  const said = (row: Record<string, unknown>) => painted.flatMap(p => {
    const v = row[p.id]
    return p.type === 'yesno' ? (v === true ? [p.name] : []) : p.type === 'number' ? (v ? [`${p.name} ${v}`] : []) : v ? [String(v)] : []
  })
  const resize = (made: { def: Def; lost: string }) => {
    commit('Size', made.def, true)
    if (made.lost) onNote(made.lost)
  }
  // Linking is by two presses, one on each end; pressing a linked pair again takes the link off.
  const announce = useContext(Announce)
  const [linking, setLinking] = useState(false)
  const [from, setFrom] = useState('')
  const links = board.links ?? []
  const draw = (spaces: string[], to: MapLink[]) => resize(drawBoard(def, { id, spaces, links: to }))
  const link = (to: string) => {
    if (!from || from === to) { setFrom(from ? '' : to); announce(from ? 'Not linked' : `From ${spaceName(board, to)}: now press the other space`); return }
    const joins = (l: MapLink) => (l.from === from && l.to === to) || (l.from === to && l.to === from)
    const had = links.some(joins)
    draw(ids, had ? links.filter(l => !joins(l)) : [...links, { from, to, props: { cost: 1 } }])
    announce(had ? `Link removed: ${spaceName(board, from)} to ${spaceName(board, to)}` : `Linked ${spaceName(board, from)} to ${spaceName(board, to)}`)
    setFrom('')
  }
  // Painting a list's first word over itself would do nothing, so a space pressed again is cleared.
  const press = (on: string) => {
    if (!prop) return
    const now = values[ids.indexOf(on)]![prop.id]
    commit('Paint', paint(def, { board: id, prop: prop.id, on: [on], value: now === value ? cell(prop, undefined) : value }))
  }
  return (
    <div className="st-facts">
      {g && 'rows' in g && (
        <span className="st-row st-word">
          <NumberInput label="Rows" min={1} value={g.rows} onCommit={rows => resize(resizeBoard(def, { id, rows }))} /> rows ×
          <NumberInput label="Columns" min={1} value={g.cols} onCommit={cols => resize(resizeBoard(def, { id, cols }))} /> columns
        </span>
      )}
      {g && 'count' in g && (
        <span className="st-row st-word">
          <NumberInput label="Spaces" min={3} value={g.count} onCommit={count => resize(resizeBoard(def, { id, count }))} /> spaces in a loop
        </span>
      )}
      {!g && (
        <>
          <span className="st-row">
            <button type="button" className="btn-secondary" onClick={() => draw([...ids, `s${Math.max(0, ...ids.map(i => Number(i.slice(1)))) + 1}`], links)}>+ space</button>
            <label><input type="checkbox" checked={linking} onChange={e => { setLinking(e.target.checked); setFrom('') }} />link two spaces (press both)</label>
          </span>
          <ul className="st-links" data-list="">
            {ids.map(space => (
              <li key={space} className="st-row">
                <input type="text" className="st-name" aria-label={`Name of ${spaceName(board, space)}`} placeholder={`space ${ids.indexOf(space) + 1}`} maxLength={40}
                  value={/^\d+$/.test(board.spaces?.find(s => s.id === space)?.label ?? '') ? '' : board.spaces?.find(s => s.id === space)?.label ?? ''}
                  onChange={e => commit('Name space', placeSpace(def, { id, space, name: e.target.value }), true)} />
                <button type="button" className="st-icon" data-del="space" aria-label={`Delete ${spaceName(board, space)}`} disabled={ids.length < 2} onClick={() => draw(ids.filter(i => i !== space), links)}>×</button>
              </li>
            ))}
            {links.map((l, i) => {
              const name = `${spaceName(board, l.from)} to ${spaceName(board, l.to)}`
              return (
                <li key={name} className="st-row">{name}, cost
                  <NumberInput label={`Cost from ${name}`} min={0} value={l.props.cost} onCommit={cost => draw(ids, links.map((x, n) => (n === i ? { ...x, props: { cost } } : x)))} />
                  <button type="button" className="st-icon" data-del="link" aria-label={`Delete link ${name}`} onClick={() => draw(ids, links.filter((_, n) => n !== i))}>×</button>
                </li>
              )
            })}
          </ul>
        </>
      )}
      {hasForward(shape) && def.functions?.some(f => f.id === `ahead_${id}`) && (
        <span className="st-row st-word" role="group" aria-label="Forward">Forward is
          {forwards(def, id).slice(0, def.meta.maxPlayers).map((way, seat) => (
            <label className="st-row" key={seat}>
              <HeldSelect aria-label={`Forward for player ${seat + 1}`} value={way} onPick={v => commit('Forward', sync(setForward(def, id, seat, v)))}>
                {Object.keys(WAYS[shape]).map(w => <option key={w} value={w}>{w}</option>)}
              </HeldSelect>
              for player {seat + 1}
            </label>
          ))}
        </span>
      )}
      {prop && (
        <span className="st-row st-word">Paint
          <select aria-label="Paint property" value={prop.id} onChange={e => setChosen(e.target.value)}>
            {painted.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <StartInput label="Paint value" type={prop.type} values={prop.values} value={value} onChange={v => setPicked({ ...picked, [prop.id]: v })} />
        </span>
      )}
      <BoardPicture board={board} label={`${placeName(def, id)} spaces`} {...(linking ? { onCell: link } : prop ? { onCell: press } : {})}
        cell={space => {
          const i = ids.indexOf(space)
          const words = [...said(values[i]!), ...(starts.get(`${id}@${space}`) ?? [])]
          return { words: words.join(' '), name: [spaceName(board, space), ...words].join(', '), ...(linking ? { on: from === space } : prop ? { on: values[i]![prop.id] !== cell(prop, undefined) } : {}) }
        }} />
    </div>
  )
}

/** A kind of piece that starts on a board: whose set it is, and the square each piece starts on. */
export function StartSquares({ def, kind, commit }: Props & { kind: string }) {
  const set = def.components.find(c => c.id === kind)!
  const board = def.boards?.find(b => b.id === startPlace(set))
  const [at, setAt] = useState(0)
  const announce = useContext(Announce)
  if (!board) return null
  const each = set.scope === 'player'
  const seats = each ? def.meta.maxPlayers : 1
  const pieces = (set.items ?? []).flatMap((item, row) => Array.from({ length: seats }, (_, seat) => ({ row, seat, key: startsOf(item)[seat] })))
  const chosen = Math.min(at, pieces.length - 1)
  const name = (p: { row: number; seat: number }) => `${kindName(def, kind)} ${p.row + 1}${each ? `, player ${p.seat + 1}` : ''}`
  const starts = marks(def, board.id)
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
            on a space
          </span>
          <BoardPicture board={board} label={`Where each ${kindName(def, kind)} starts`}
            onCell={space => {
              const p = pieces[chosen]!
              commit('Start space', setStart(def, { kind, row: p.row, seat: p.seat, key: `${board.id}@${space}` }))
              setAt((chosen + 1) % pieces.length)
              announce(`Placed ${name(p)}; now ${name(pieces[(chosen + 1) % pieces.length]!)}`)
            }}
            cell={space => {
              const key = `${board.id}@${space}`
              const here = starts.get(key) ?? []
              return { words: here.join(' '), name: [spaceName(board, space), ...here].join(', '), on: pieces[chosen]?.key === key }
            }} />
        </>
      )}
    </div>
  )
}
