import { useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import type { BoardDef, BoardGenerator, Json, PropValue, SpaceOutline } from '../../../engine/types'
import { CheckField, NumberField, SelectField, TextField, uniqueId } from '../fields'
import { fieldId, useDesigner, useFieldDiagnostics } from '../context'
import { DiagnosticList, Field } from '../ui'
import { MAX_LINKS, MAX_SPACES, previewGenerator } from '../boardGen'
import type { Preview } from '../boardGen'
import { KeyValueRows, replaceAt } from './kv'

type Space = NonNullable<BoardDef['spaces']>[number]
type Link = NonNullable<BoardDef['links']>[number]
type Tool = 'select' | 'add' | 'move' | 'link' | 'delete'
type Selection = { kind: 'space'; index: number } | { kind: 'link'; index: number } | null

const DEFAULT_SIZE = 6
const OUTLINES: { value: SpaceOutline; label: string }[] = [
  { value: 'rect', label: 'Rectangle' }, { value: 'round', label: 'Round' }, { value: 'hex', label: 'Hexagon' }, { value: 'none', label: 'No outline' },
]

const TOOLS: { id: Tool; label: string; help: string }[] = [
  { id: 'select', label: 'Select', help: 'Click a space or a line to edit it.' },
  { id: 'add', label: 'Add space', help: 'Click the board to place a new space.' },
  { id: 'move', label: 'Move', help: 'Drag a space to move it. With a space selected, the arrow keys nudge it.' },
  { id: 'link', label: 'Link', help: 'Click one space, then another, to join them with a link.' },
  { id: 'delete', label: 'Delete', help: 'Click a space or a line to remove it. Removing a space also removes its links.' },
]

const round1 = (n: number): number => Math.round(n * 10) / 10
const clampPct = (n: number): number => Math.max(0, Math.min(100, round1(n)))

function toProps(r: Record<string, Json>): Record<string, PropValue> {
  const out: Record<string, PropValue> = {}
  for (const [k, v] of Object.entries(r)) if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v
  return out
}

function linkId(l: Link): string { return l.id ?? `${l.from}-${l.to}` }

interface Props {
  board: BoardDef
  index: number
  /** Edit this board. Always takes a function so quick drags never lose updates. */
  edit: (fn: (b: BoardDef) => BoardDef) => void
  /** URL of the board's art picture, when one is chosen in the Look tab. */
  imageUrl: string | null
  /** Beside the table the Paint tab sets the size and shape of a generated board, so they are not asked again here. */
  inDrawer?: boolean
}

export function BoardEditor({ board, index, edit, imageUrl, inDrawer = false }: Props) {
  const { readOnly } = useDesigner()
  const p = `boards[${index}]`
  const spaces = board.spaces ?? []
  const links = board.links ?? []
  const preview = useMemo<Preview>(() => previewGenerator(board.generate), [board.generate])
  const aspect = board.aspect && board.aspect > 0 ? board.aspect : board.generate ? preview.aspect : 1
  const totalSpaces = preview.spaceCount + spaces.length
  const totalLinks = preview.linkCount + links.length
  const [tool, setTool] = useState<Tool>('select')
  const [sel, setSel] = useState<Selection>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')
  const canvasRef = useRef<HTMLDivElement>(null)
  const drag = useRef<number | null>(null)
  const toolName = useId()

  const gen = board.generate
  const setGenKind = (kind: string): void => {
    const next: BoardGenerator | undefined =
      kind === 'grid' ? { kind: 'grid', rows: gen && 'rows' in gen ? gen.rows : 8, cols: gen && 'cols' in gen ? gen.cols : 8 }
        : kind === 'hex' ? { kind: 'hex', rows: gen && 'rows' in gen ? gen.rows : 8, cols: gen && 'cols' in gen ? gen.cols : 8 }
          : kind === 'track' ? { kind: 'track', count: gen && 'count' in gen ? gen.count : 20 }
            : undefined
    edit(b => { const n = { ...b }; if (next) n.generate = next; else delete n.generate; return n })
  }
  const setGen = (g: BoardGenerator): void => edit(b => ({ ...b, generate: g }))

  // ── edit helpers ───────────────────────────────────────────────────────────
  const setSpace = (j: number, patch: Partial<Space>): void => edit(b => {
    const list = b.spaces ?? []
    const merged: Space = { ...list[j], ...patch }
    if (!merged.label) delete merged.label
    if (merged.props && Object.keys(merged.props).length === 0) delete merged.props
    return { ...b, spaces: replaceAt(list, j, merged) }
  })
  const setLink = (j: number, patch: Partial<Link>): void => edit(b => {
    const list = b.links ?? []
    const merged: Link = { ...list[j], ...patch }
    if (!merged.kind) delete merged.kind
    if (!merged.oneWay) delete merged.oneWay
    if (!merged.place) delete merged.place
    if (merged.props && Object.keys(merged.props).length === 0) delete merged.props
    return { ...b, links: replaceAt(list, j, merged) }
  })
  const renameSpace = (j: number, next: string): void => edit(b => {
    const old = (b.spaces ?? [])[j].id
    return {
      ...b,
      spaces: replaceAt(b.spaces ?? [], j, { ...(b.spaces ?? [])[j], id: next }),
      links: b.links?.map(l => ({ ...l, from: l.from === old ? next : l.from, to: l.to === old ? next : l.to })),
    }
  })
  function nextSpaceId(taken: string[]): string {
    let n = taken.length + 1
    while (taken.includes(`s${n}`)) n++
    return `s${n}`
  }
  function addSpaceAt(x: number, y: number): void {
    const id = nextSpaceId([...spaces.map(s => s.id), ...preview.spaces.map(s => s.id)])
    edit(b => ({ ...b, spaces: [...(b.spaces ?? []), { id, x: clampPct(x), y: clampPct(y) }] }))
    setSel({ kind: 'space', index: spaces.length })
    setAnnounce(`Added space ${id}`)
  }
  function addLink(from: string, to: string): void {
    const base = `${from}-${to}`
    const id = uniqueId(base, links.map(linkId))
    edit(b => ({ ...b, links: [...(b.links ?? []), { id, from, to }] }))
    setSel({ kind: 'link', index: links.length })
    setAnnounce(`Linked ${from} and ${to}`)
  }
  function removeSpace(j: number): void {
    const id = spaces[j].id
    const touching = links.filter(l => l.from === id || l.to === id).length
    edit(b => ({ ...b, spaces: (b.spaces ?? []).filter((_, k) => k !== j), links: (b.links ?? []).filter(l => l.from !== id && l.to !== id) }))
    setSel(null)
    setPending(null)
    setAnnounce(`Removed space ${id}${touching > 0 ? ` and ${touching} link${touching === 1 ? '' : 's'}` : ''}`)
  }
  function removeLink(j: number): void {
    const id = linkId(links[j])
    edit(b => ({ ...b, links: (b.links ?? []).filter((_, k) => k !== j) }))
    setSel(null)
    setAnnounce(`Removed link ${id}`)
  }

  // ── canvas ─────────────────────────────────────────────────────────────────
  const where = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const r = canvasRef.current?.getBoundingClientRect()
    if (!r || r.width === 0 || r.height === 0) return { x: 50, y: 50 }
    return { x: clampPct(((e.clientX - r.left) / r.width) * 100), y: clampPct(((e.clientY - r.top) / r.height) * 100) }
  }

  function onSpace(id: string, j: number | null): void {
    if (readOnly) { if (j !== null) setSel({ kind: 'space', index: j }); return }
    switch (tool) {
      case 'select':
      case 'move':
        if (j !== null) setSel({ kind: 'space', index: j })
        break
      case 'link':
        if (pending === null) { setPending(id); setAnnounce(`Linking from ${id}. Choose the space to link to.`) }
        else if (pending === id) { setPending(null) }
        else { addLink(pending, id); setPending(null) }
        break
      case 'delete':
        if (j !== null) removeSpace(j)
        break
      case 'add': break
    }
  }
  function onLink(j: number): void {
    if (readOnly || tool === 'select' || tool === 'move') setSel({ kind: 'link', index: j })
    else if (tool === 'delete') removeLink(j)
  }
  function onSpaceKey(e: ReactKeyboardEvent<HTMLButtonElement>, j: number): void {
    if (readOnly || (tool !== 'move' && tool !== 'select')) return
    const step = e.shiftKey ? 5 : 1
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const v = d[e.key]
    if (!v) return
    e.preventDefault()
    const s = spaces[j]
    setSpace(j, { x: clampPct(s.x + v[0]), y: clampPct(s.y + v[1]) })
  }
  function onPointerDown(e: ReactPointerEvent<HTMLButtonElement>, j: number): void {
    if (readOnly || tool !== 'move') return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = j
    setSel({ kind: 'space', index: j })
  }
  function onPointerMove(e: ReactPointerEvent<HTMLButtonElement>): void {
    if (drag.current === null) return
    const { x, y } = where(e)
    setSpace(drag.current, { x, y })
  }
  function onPointerUp(): void { drag.current = null }

  const posById = new Map<string, { x: number; y: number }>()
  for (const s of preview.spaces) posById.set(s.id, s)
  for (const s of spaces) posById.set(s.id, s)
  const allIds = [...new Set([...preview.spaces.map(s => s.id), ...spaces.map(s => s.id)])]
  const placesAll = board.linkPlaces === true
  const toolInfo = TOOLS.find(t => t.id === tool)

  const selSpace = sel?.kind === 'space' ? spaces[sel.index] : undefined
  const selLink = sel?.kind === 'link' ? links[sel.index] : undefined
  const ro = readOnly

  return (
    <div className="dz-board">
      <div className="dz-grid-2">
        <TextField path={`${p}.id`} slug label="Name" value={board.id} onChange={v => edit(b => ({ ...b, id: v }))} />
        <TextField path={`${p}.label`} label="Label shown to players" value={board.label ?? ''} onChange={v => edit(b => ({ ...b, label: v }))} />
      </div>

      {!(inDrawer && gen) && <>
      <h3 className="dz-subhead">Starting layout</h3>
      <div className="dz-field" id={fieldId(`${p}.generate`)} tabIndex={-1}>
        <SelectField
          path={`${p}.generate.kind`} label="Fill the board for me with"
          hint="A starting layout creates the spaces and the links between them. You can still add your own spaces and links on top."
          value={gen?.kind ?? 'none'}
          options={[
            { value: 'none', label: 'Nothing, I will place spaces myself' },
            { value: 'grid', label: 'A grid of squares' },
            { value: 'hex', label: 'A honeycomb of hexagons' },
            { value: 'track', label: 'A track of steps' },
          ]}
          onChange={setGenKind}
        />
        {gen && (gen.kind === 'grid' || gen.kind === 'hex') && (
          <div className="dz-grid-2">
            <NumberField path={`${p}.generate.rows`} label="Rows" min={1} max={400} value={gen.rows} onChange={v => setGen({ ...gen, rows: v })} />
            <NumberField path={`${p}.generate.cols`} label="Columns" min={1} max={400} value={gen.cols} onChange={v => setGen({ ...gen, cols: v })} />
          </div>
        )}
        {gen?.kind === 'grid' && (
          <CheckField path={`${p}.generate.diagonals`} label="Include diagonals (links between corners too)" readOnly={ro}
            checked={gen.diagonals ?? false} onChange={on => setGen({ ...gen, diagonals: on })} />
        )}
        {gen?.kind === 'track' && (
          <>
            <NumberField path={`${p}.generate.count`} label="Steps on the track" min={1} max={400} value={gen.count} onChange={v => setGen({ ...gen, count: v })} />
            <CheckField path={`${p}.generate.loop`} label="Loops back to the start" readOnly={ro}
              checked={gen.loop ?? false} onChange={on => setGen({ ...gen, loop: on })} />
          </>
        )}
        {gen && (
          <p className="dz-hint">
            {gen.kind === 'grid' && 'Spaces are named like 2,3 (row, then column, counting from 0 at the top left) and linked n, e, s and w'}
            {gen.kind === 'grid' && (gen.diagonals ? ', plus ne, se, sw and nw.' : '.')}
            {gen.kind === 'hex' && 'Spaces are named like 2,3 (row, then column, counting from 0) and linked e, w, ne, nw, se and sw.'}
            {gen.kind === 'track' && 'Spaces are named 0, 1, 2 and so on, linked next and prev.'}
          </p>
        )}
        <DiagnosticList items={useFieldDiagnostics(`${p}.generate`).filter(d => d.path === `${p}.generate`)} />
      </div>
      </>}

      <div className="dz-grid-2">
        <CheckField path={`${p}.drawLinks`} label="Draw the links as lines" readOnly={ro} checked={board.drawLinks ?? false}
          onChange={on => edit(b => ({ ...b, drawLinks: on }))} />
        <CheckField path={`${p}.linkPlaces`} label="Pieces can sit on links" readOnly={ro} checked={board.linkPlaces ?? false}
          onChange={on => edit(b => ({ ...b, linkPlaces: on }))} />
      </div>
      {!(inDrawer && gen) && <Field path={`${p}.aspect`} label="Board shape (width divided by height)" hint={board.generate ? 'Leave empty to use the shape the starting layout gives.' : 'Leave empty for a square board. 1.5 is a board that is half as wide again as it is tall.'}>
        {a => (
          <input id={a.id} type="number" inputMode="decimal" step={0.1} min={0.2} max={5} readOnly={a.readOnly}
            placeholder={String(round1(aspect))} value={board.aspect ?? ''} aria-describedby={a.describedBy}
            onChange={e => {
              const n = Number(e.target.value)
              edit(b => { const nb = { ...b }; if (e.target.value === '' || !(n > 0)) delete nb.aspect; else nb.aspect = n; return nb })
            }} />
        )}
      </Field>}

      <p className={totalSpaces > MAX_SPACES || totalLinks > MAX_LINKS ? 'dz-count dz-count-warn' : 'dz-count'} aria-live="polite">
        {(totalSpaces > MAX_SPACES || totalLinks > MAX_LINKS) && <span aria-hidden="true">{'\u25B2'} </span>}
        {totalSpaces > MAX_SPACES || totalLinks > MAX_LINKS ? 'Warning: over the limit. ' : ''}
        Spaces: {totalSpaces} of {MAX_SPACES} ({preview.spaceCount} from the starting layout, {spaces.length} added).
        {' '}Links: {totalLinks} of {MAX_LINKS} ({preview.linkCount} from the starting layout, {links.length} added).
      </p>

      <h3 className="dz-subhead">Map</h3>
      <p className="dz-hint">
        Place spaces and links on the picture with the tools below. Every tool also works without a mouse or touch screen:
        use the spaces table and the links table under the map to add, change and remove things with the keyboard.
      </p>

      {!ro && (
        <div className="dz-seg dz-map-tools" role="radiogroup" aria-label="Map tool">
          {TOOLS.map(t => (
            <label key={t.id} className={`dz-seg-opt${tool === t.id ? ' on' : ''}`}>
              <input type="radio" name={toolName} checked={tool === t.id} onChange={() => { setTool(t.id); setPending(null) }} />
              {t.label}
            </label>
          ))}
        </div>
      )}
      <p className="dz-hint" aria-live="polite">
        {!ro && toolInfo ? toolInfo.help : 'You can look at the map but not change it.'}
        {pending !== null && ` Linking from ${pending}: choose the second space.`}
      </p>
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>

      <div className="dz-map-wrap">
        <div
          ref={canvasRef}
          className={`dz-map dz-map-tool-${tool}`}
          style={{ '--aspect': aspect } as React.CSSProperties}
          role="group"
          aria-label={`Map of ${board.label || board.id}. ${spaces.length} added spaces and ${links.length} added links. Use the tables below for keyboard editing.`}
          data-testid="map-canvas"
          onClick={e => {
            if (ro || tool !== 'add') return
            if ((e.target as HTMLElement).closest('.dz-map-space')) return
            const { x, y } = where(e)
            addSpaceAt(x, y)
          }}
        >
          {imageUrl && <img className="dz-map-img" src={imageUrl} alt="" draggable={false} />}
          <svg className="dz-map-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {board.drawLinks && preview.links.map(l => {
              const a = posById.get(l.from)
              const b = posById.get(l.to)
              if (!a || !b) return null
              return <line key={`g-${l.id}`} className="dz-map-link dz-map-link-gen" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
            })}
            {links.map((l, j) => {
              const a = posById.get(l.from)
              const b = posById.get(l.to)
              if (!a || !b) return null
              const on = sel?.kind === 'link' && sel.index === j
              return (
                <g key={`l-${j}`}>
                  <line className={`dz-map-link${on ? ' on' : ''}${l.oneWay ? ' oneway' : ''}${l.place || placesAll ? ' place' : ''}${board.drawLinks ? '' : ' faint'}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                  <line className="dz-map-hit" x1={a.x} y1={a.y} x2={b.x} y2={b.y} data-link={linkId(l)} onClick={() => onLink(j)} />
                </g>
              )
            })}
          </svg>
          {preview.spaces.map(s => (
            <div
              key={`g-${s.id}`}
              className={`dz-map-space dz-map-gen dz-outline-${s.outline}${pending === s.id ? ' pending' : ''}`}
              style={{ '--x': `${s.x}%`, '--y': `${s.y}%`, '--w': `${s.w}%`, '--h': `${s.h}%` } as React.CSSProperties}
              aria-hidden="true"
              onClick={() => { if (tool === 'link') onSpace(s.id, null) }}
            ><span className="dz-map-space-text">{s.id}</span></div>
          ))}
          {spaces.map((s, j) => {
            const on = sel?.kind === 'space' && sel.index === j
            return (
              <button
                key={`s-${j}`}
                type="button"
                className={`dz-map-space dz-outline-${s.outline ?? 'rect'}${on ? ' on' : ''}${pending === s.id ? ' pending' : ''}`}
                style={{ '--x': `${s.x}%`, '--y': `${s.y}%`, '--w': `${s.w ?? DEFAULT_SIZE}%`, '--h': `${s.h ?? DEFAULT_SIZE}%` } as React.CSSProperties}
                aria-label={`Space ${s.label || s.id}, at ${s.x} percent across and ${s.y} percent down`}
                aria-pressed={on}
                data-space={s.id}
                onClick={() => onSpace(s.id, j)}
                onKeyDown={e => onSpaceKey(e, j)}
                onPointerDown={e => onPointerDown(e, j)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              ><span className="dz-map-space-text">{s.label || s.id}</span></button>
            )
          })}
          {links.map((l, j) => {
            const a = posById.get(l.from)
            const b = posById.get(l.to)
            if (!a || !b || !(l.place || placesAll)) return null
            return <span key={`m-${j}`} className="dz-map-mid" aria-hidden="true" style={{ '--x': `${(a.x + b.x) / 2}%`, '--y': `${(a.y + b.y) / 2}%` } as React.CSSProperties} />
          })}
          {!imageUrl && spaces.length === 0 && preview.spaces.length === 0 && (
            <p className="dz-map-empty">{ro ? 'This board has no spaces.' : 'Pick the Add space tool, then click here to place your first space.'}</p>
          )}
        </div>
        {preview.skipped && <p className="dz-hint">The starting layout is too large to preview here. It is counted above.</p>}
      </div>

      {(selSpace || selLink) && (
        <div className="dz-subitem" role="region" aria-label="Selected item">
          {selSpace && sel && (
            <SpaceInspector path={`${p}.spaces[${sel.index}]`} s={selSpace} taken={allIds.filter(id => id !== selSpace.id)} readOnly={ro}
              onPatch={patch => setSpace(sel.index, patch)} onRename={v => renameSpace(sel.index, v)} onRemove={() => removeSpace(sel.index)} />
          )}
          {selLink && sel && (
            <LinkInspector path={`${p}.links[${sel.index}]`} l={selLink} placesAll={placesAll} readOnly={ro}
              onPatch={patch => setLink(sel.index, patch)} onRemove={() => removeLink(sel.index)} />
          )}
        </div>
      )}

      <SpacesTable boardPath={p} spaces={spaces} sel={sel} readOnly={ro} taken={allIds}
        onSelect={j => setSel({ kind: 'space', index: j })} onPatch={setSpace} onRename={renameSpace} onRemove={removeSpace}
        onAdd={() => { const n = spaces.length; addSpaceAt(10 + ((n * 12) % 80), 10 + (Math.floor((n * 12) / 80) * 12) % 80) }} />
      <LinksTable boardPath={p} links={links} sel={sel} readOnly={ro} ids={allIds} labels={new Map([...preview.spaces, ...spaces].map(s => [s.id, s.label || s.id]))}
        placesAll={placesAll}
        onSelect={j => setSel({ kind: 'link', index: j })} onPatch={setLink} onRemove={removeLink}
        onAdd={() => addLink(allIds[0] ?? '', allIds[1] ?? allIds[0] ?? '')} />
    </div>
  )
}

// ── inspectors ───────────────────────────────────────────────────────────────

function SpaceInspector({ path, s, taken, readOnly, onPatch, onRename, onRemove }: {
  path: string; s: Space; taken: string[]; readOnly: boolean
  onPatch: (p: Partial<Space>) => void; onRename: (v: string) => void; onRemove: () => void
}) {
  const dup = taken.includes(s.id)
  return (
    <>
      <h4 className="dz-subhead">Selected space: {s.label || s.id}</h4>
      <div className="dz-grid-2">
        <Field path={`${path}.id`} label="Space name (id)">
          {a => <input id={a.id} type="text" value={s.id} readOnly={a.readOnly} autoComplete="off" spellCheck={false} aria-invalid={dup || undefined} aria-describedby={a.describedBy} onChange={e => onRename(e.target.value)} />}
        </Field>
        <Field path={`${path}.label`} label="Label shown to players">
          {a => <input id={a.id} type="text" value={s.label ?? ''} readOnly={a.readOnly} aria-describedby={a.describedBy} onChange={e => onPatch({ label: e.target.value })} />}
        </Field>
      </div>
      {dup && <p className="dz-diag dz-diag-error"><span aria-hidden="true">{'\u2716'} </span>Error: Another space already uses this name.</p>}
      <div className="dz-grid-4">
        <Field path={`${path}.x`} label="Across (%)">{a => <input id={a.id} type="number" step={0.5} min={0} max={100} value={s.x} readOnly={a.readOnly} onChange={e => { const n = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(n)) onPatch({ x: n }) }} />}</Field>
        <Field path={`${path}.y`} label="Down (%)">{a => <input id={a.id} type="number" step={0.5} min={0} max={100} value={s.y} readOnly={a.readOnly} onChange={e => { const n = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(n)) onPatch({ y: n }) }} />}</Field>
        <Field path={`${path}.w`} label="Width (%)">{a => <input id={a.id} type="number" step={0.5} min={1} max={100} value={s.w ?? ''} placeholder={String(DEFAULT_SIZE)} readOnly={a.readOnly} onChange={e => onPatch({ w: e.target.value === '' ? undefined : Number(e.target.value) })} />}</Field>
        <Field path={`${path}.h`} label="Height (%)">{a => <input id={a.id} type="number" step={0.5} min={1} max={100} value={s.h ?? ''} placeholder={String(DEFAULT_SIZE)} readOnly={a.readOnly} onChange={e => onPatch({ h: e.target.value === '' ? undefined : Number(e.target.value) })} />}</Field>
      </div>
      <SelectField path={`${path}.outline`} label="Outline" value={s.outline ?? 'rect'} options={OUTLINES} onChange={v => onPatch({ outline: v })} />
      <KeyValueRows path={`${path}.props`} label="Properties of this space" hint="Facts your rules can read, such as region or cost."
        rows={s.props ?? {}} readOnly={readOnly} addLabel="Add a property" onChange={r => onPatch({ props: toProps(r) })} />
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm" onClick={onRemove}>Remove this space</button>}
    </>
  )
}

function LinkInspector({ path, l, placesAll, readOnly, onPatch, onRemove }: {
  path: string; l: Link; placesAll: boolean; readOnly: boolean
  onPatch: (p: Partial<Link>) => void; onRemove: () => void
}) {
  return (
    <>
      <h4 className="dz-subhead">Selected link: {linkId(l)}</h4>
      <p className="dz-hint">Joins {l.from} and {l.to}.</p>
      <div className="dz-grid-2">
        <Field path={`${path}.id`} label="Link name (id)">
          {a => <input id={a.id} type="text" value={l.id ?? ''} placeholder={`${l.from}-${l.to}`} readOnly={a.readOnly} autoComplete="off" spellCheck={false} aria-describedby={a.describedBy} onChange={e => onPatch({ id: e.target.value || undefined })} />}
        </Field>
        <Field path={`${path}.kind`} label="Kind of link" hint="A word your rules can look for, such as rail or road. Empty means plain link.">
          {a => <input id={a.id} type="text" value={l.kind ?? ''} placeholder="link" readOnly={a.readOnly} autoComplete="off" spellCheck={false} aria-describedby={a.describedBy} onChange={e => onPatch({ kind: e.target.value || undefined })} />}
        </Field>
      </div>
      <CheckField path={`${path}.oneWay`} label="One way (usable from the first space to the second only)" readOnly={readOnly} checked={l.oneWay ?? false} onChange={on => onPatch({ oneWay: on })} />
      <CheckField path={`${path}.place`} label={placesAll ? 'A place for pieces (on for every link on this board)' : 'A place for pieces'} readOnly={readOnly || placesAll} checked={placesAll || (l.place ?? false)} onChange={on => onPatch({ place: on })} />
      <KeyValueRows path={`${path}.props`} label="Properties of this link" hint="Facts your rules can read, such as length or colour."
        rows={l.props ?? {}} readOnly={readOnly} addLabel="Add a property" onChange={r => onPatch({ props: toProps(r) })} />
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm" onClick={onRemove}>Remove this link</button>}
    </>
  )
}

// ── tables (the keyboard path) ───────────────────────────────────────────────

function RowProblems({ path, cols }: { path: string; cols: number }) {
  const diags = useFieldDiagnostics(path)
  if (diags.length === 0) return null
  return <tr><td colSpan={cols}><DiagnosticList items={diags} /></td></tr>
}

function SpacesTable({ boardPath, spaces, sel, readOnly, taken, onSelect, onPatch, onRename, onRemove, onAdd }: {
  boardPath: string; spaces: Space[]; sel: Selection; readOnly: boolean; taken: string[]
  onSelect: (j: number) => void; onPatch: (j: number, p: Partial<Space>) => void; onRename: (j: number, v: string) => void
  onRemove: (j: number) => void; onAdd: () => void
}) {
  const num = (v: string): number | undefined => (v === '' || !Number.isFinite(Number(v)) ? undefined : Number(v))
  return (
    <div className="dz-field">
      <div className="dz-table-wrap">
        <table className="dz-table">
          <caption className="dz-label">Spaces you added ({spaces.length})</caption>
          <thead><tr><th scope="col">Name</th><th scope="col">Label</th><th scope="col">Across %</th><th scope="col">Down %</th><th scope="col">Width %</th><th scope="col">Height %</th><th scope="col">Outline</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {spaces.length === 0 && <tr><td colSpan={8} className="dz-hint">No spaces added yet.</td></tr>}
            {spaces.flatMap((s, j) => {
              const rp = `${boardPath}.spaces[${j}]`
              const nm = s.label || s.id
              const dup = taken.filter(id => id === s.id).length > 1
              return [
                <tr key={`r${j}`} id={fieldId(rp)} tabIndex={-1} className={sel?.kind === 'space' && sel.index === j ? 'on' : undefined}>
                  <td><input aria-label={`Name of space ${nm}`} type="text" value={s.id} readOnly={readOnly} aria-invalid={dup || undefined} onFocus={() => onSelect(j)} onChange={e => onRename(j, e.target.value)} /></td>
                  <td><input aria-label={`Label of space ${nm}`} type="text" value={s.label ?? ''} readOnly={readOnly} onChange={e => onPatch(j, { label: e.target.value })} /></td>
                  <td><input aria-label={`Across, percent, for space ${nm}`} type="number" step={0.5} min={0} max={100} value={s.x} readOnly={readOnly} onChange={e => { const n = num(e.target.value); if (n !== undefined) onPatch(j, { x: n }) }} /></td>
                  <td><input aria-label={`Down, percent, for space ${nm}`} type="number" step={0.5} min={0} max={100} value={s.y} readOnly={readOnly} onChange={e => { const n = num(e.target.value); if (n !== undefined) onPatch(j, { y: n }) }} /></td>
                  <td><input aria-label={`Width, percent, for space ${nm}`} type="number" step={0.5} min={1} max={100} value={s.w ?? ''} placeholder={String(DEFAULT_SIZE)} readOnly={readOnly} onChange={e => onPatch(j, { w: num(e.target.value) })} /></td>
                  <td><input aria-label={`Height, percent, for space ${nm}`} type="number" step={0.5} min={1} max={100} value={s.h ?? ''} placeholder={String(DEFAULT_SIZE)} readOnly={readOnly} onChange={e => onPatch(j, { h: num(e.target.value) })} /></td>
                  <td>
                    <select aria-label={`Outline for space ${nm}`} value={s.outline ?? 'rect'} disabled={readOnly} onChange={e => onPatch(j, { outline: e.target.value as SpaceOutline })}>
                      {OUTLINES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </td>
                  <td>{!readOnly && <button type="button" className="dz-icon-btn" aria-label={`Remove space ${nm}`} onClick={() => onRemove(j)}>{'\u2715'}</button>}</td>
                </tr>,
                <RowProblems key={`p${j}`} path={rp} cols={8} />,
              ]
            })}
          </tbody>
        </table>
      </div>
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm" onClick={onAdd}>Add a space</button>}
    </div>
  )
}

function LinksTable({ boardPath, links, sel, readOnly, ids, labels, placesAll, onSelect, onPatch, onRemove, onAdd }: {
  boardPath: string; links: Link[]; sel: Selection; readOnly: boolean; ids: string[]; labels: Map<string, string>; placesAll: boolean
  onSelect: (j: number) => void; onPatch: (j: number, p: Partial<Link>) => void; onRemove: (j: number) => void; onAdd: () => void
}) {
  const useSelect = ids.length <= 150
  const listId = useId()
  function ends(j: number, key: 'from' | 'to', nm: string, value: string) {
    const label = `${key === 'from' ? 'From' : 'To'} space for link ${nm}`
    if (useSelect) {
      return (
        <select aria-label={label} value={value} disabled={readOnly} onChange={e => onPatch(j, { [key]: e.target.value })}>
          {!ids.includes(value) && <option value={value}>{value || 'Choose a space'}</option>}
          {ids.map(id => <option key={id} value={id}>{labels.get(id) && labels.get(id) !== id ? `${id} (${labels.get(id)})` : id}</option>)}
        </select>
      )
    }
    return <input aria-label={label} type="text" list={listId} value={value} readOnly={readOnly} onChange={e => onPatch(j, { [key]: e.target.value })} />
  }
  return (
    <div className="dz-field">
      <div className="dz-table-wrap">
        <table className="dz-table">
          <caption className="dz-label">Links you added ({links.length})</caption>
          <thead><tr><th scope="col">Name</th><th scope="col">From</th><th scope="col">To</th><th scope="col">Kind</th><th scope="col">One way</th><th scope="col">Place for pieces</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {links.length === 0 && <tr><td colSpan={7} className="dz-hint">No links added yet.</td></tr>}
            {links.flatMap((l, j) => {
              const rp = `${boardPath}.links[${j}]`
              const nm = linkId(l)
              return [
                <tr key={`r${j}`} id={fieldId(rp)} tabIndex={-1} className={sel?.kind === 'link' && sel.index === j ? 'on' : undefined}>
                  <td><input aria-label={`Name of link ${nm}`} type="text" value={l.id ?? ''} placeholder={`${l.from}-${l.to}`} readOnly={readOnly} onFocus={() => onSelect(j)} onChange={e => onPatch(j, { id: e.target.value || undefined })} /></td>
                  <td>{ends(j, 'from', nm, l.from)}</td>
                  <td>{ends(j, 'to', nm, l.to)}</td>
                  <td><input aria-label={`Kind of link ${nm}`} type="text" value={l.kind ?? ''} placeholder="link" readOnly={readOnly} onChange={e => onPatch(j, { kind: e.target.value || undefined })} /></td>
                  <td><input aria-label={`Link ${nm} is one way`} type="checkbox" checked={l.oneWay ?? false} disabled={readOnly} onChange={e => onPatch(j, { oneWay: e.target.checked })} /></td>
                  <td><input aria-label={`Link ${nm} is a place for pieces`} type="checkbox" checked={placesAll || (l.place ?? false)} disabled={readOnly || placesAll} onChange={e => onPatch(j, { place: e.target.checked })} /></td>
                  <td>{!readOnly && <button type="button" className="dz-icon-btn" aria-label={`Remove link ${nm}`} onClick={() => onRemove(j)}>{'\u2715'}</button>}</td>
                </tr>,
                <RowProblems key={`p${j}`} path={rp} cols={7} />,
              ]
            })}
          </tbody>
        </table>
      </div>
      {!useSelect && <datalist id={listId}>{ids.map(id => <option key={id} value={id} />)}</datalist>}
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm" disabled={ids.length === 0} onClick={onAdd}>Add a link</button>}
      {!readOnly && ids.length === 0 && <p className="dz-hint">Add at least one space first.</p>}
    </div>
  )
}
