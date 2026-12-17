import { KeyboardEvent, useMemo, useRef, useState } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import * as C from './commands'
import * as K from './comfort'
import * as P from './promptModel'
import * as I from './inputCmds'
import type { GameDefinition } from '../../../engine/types'
import type { DragData, DropData, PresetKind } from './dnd'
import { menuTriggerProps, useWorkshop } from './ctx'
import type { ArtRequest } from './ctx'
import { KindIcon } from './icons'
import { useDesigner } from '../context'
import { KIND_WORD, SECTIONS, Thing, ThingKind, ThingRow, listThings, sameThing, thingKey } from './model'

export function ProblemBadge({ count, severity = 'error' }: { count: number; severity?: 'error' | 'warning' }) {
  if (count === 0) return null
  return (
    <span className={`dz-wbadge dz-wbadge-${severity}`}>
      <span aria-hidden="true">{severity === 'error' ? '\u25B2' : '\u25B3'} {count}</span>
      <span className="sr-only">, {count} {severity === 'error' ? 'problem' : 'warning'}{count === 1 ? '' : 's'}</span>
    </span>
  )
}

export function useThingProblems(t: Thing): { errors: number; warnings: number } {
  const ws = useWorkshop()
  const list = ws.problems.get(thingKey(t)) ?? []
  return { errors: list.filter(d => d.severity === 'error').length, warnings: list.filter(d => d.severity !== 'error').length }
}

// ── Add palette ──────────────────────────────────────────────────────────────

function PaletteItem({ drag, description, onAdd }: { drag: Extract<DragData, { type: 'preset' }>; description: string; onAdd: () => void }) {
  const ws = useWorkshop()
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `add:${drag.kind}:${drag.preset}`, data: drag, disabled: ws.readOnly })
  return (
    <li className="dz-palette-item">
      <button
        ref={setNodeRef} type="button" className={`dz-palette-btn${isDragging ? ' dz-dragging' : ''}`} disabled={ws.readOnly}
        {...attributes} {...listeners} role="button"
        aria-describedby="dz-palette-help"
        onClick={onAdd}
      >
        <KindIcon kind={drag.kind === 'piece' ? 'piece' : drag.kind === 'place' ? 'place' : drag.kind} />
        <span className="dz-palette-text">
          <span className="dz-palette-name">{drag.label}</span>
          <span className="dz-palette-desc">{description}</span>
        </span>
        <span className="dz-grip" aria-hidden="true">{'\u2807'}</span>
      </button>
    </li>
  )
}

/** The headings of the Add palette, so a section can show only its own. */
export type AddGroup = 'Ready-made patterns' | 'Pieces' | 'Places' | 'Values, stages and actions' | 'Calculations, routines and rules' | 'How players do it' | 'Questions' | 'Turn comfort' | 'Art'

export function AddPalette({ groups }: { groups?: AddGroup[] } = {}) {
  const ws = useWorkshop()
  const show = (g: AddGroup): boolean => !groups || groups.includes(g)
  const add = (cmd: C.Cmd, label: string): void => { ws.commit(label, cmd) }
  const preset = (kind: PresetKind, id: string, label: string): Extract<DragData, { type: 'preset' }> => ({ type: 'preset', kind, preset: id, label })
  return (
    <div className="dz-palette">
      <p id="dz-palette-help" className="dz-hint">
        Press Enter to add. Drag onto the table or the Outline, or press Space to pick up, arrow keys to choose where, Space to drop.
      </p>
      {show('Ready-made patterns') && (
        <>
      <h3 className="dz-rail-group">Ready-made patterns</h3>
      <button type="button" className="btn btn-primary dz-tap" disabled={ws.readOnly} onClick={() => ws.openRecipes()}>Choose a recipe...</button>
      <p className="dz-hint">Deal cards, take turns, draw, play a card, score, bid, roll a die.</p>
        </>
      )}
      {show('Pieces') && (
        <>
      <h3 className="dz-rail-group">Pieces</h3>
      <ul className="dz-palette-list">
        {C.PIECE_PRESETS.map(p => <PaletteItem key={p.id} drag={preset('piece', p.id, p.label)} description={p.description} onAdd={() => add(d => C.addPiece(d, p.id), `Add ${p.label}`)} />)}
      </ul>
        </>
      )}
      {show('Places') && (
        <>
      <h3 className="dz-rail-group">Places</h3>
      <ul className="dz-palette-list">
        {C.PLACE_PRESETS.map(p => <PaletteItem key={p.id} drag={preset('place', p.id, p.label)} description={p.description} onAdd={() => add(d => C.addPlace(d, p.id), `Add ${p.label}`)} />)}
      </ul>
        </>
      )}
      {show('Values, stages and actions') && (
        <>
      <h3 className="dz-rail-group">Values, stages and actions</h3>
      <ul className="dz-palette-list">
        <PaletteItem drag={preset('value', 'value', 'A value (like score)')} description="A number each player keeps." onAdd={() => add(d => C.addValue(d), 'Add a value')} />
        <li className="dz-palette-item"><button type="button" className="dz-palette-btn" disabled={ws.readOnly} onClick={() => add(d => C.addValue(d, 'global', 'choice'), 'Add a value with choices')}><KindIcon kind="value" /><span className="dz-palette-text"><span className="dz-palette-name">A value with choices</span><span className="dz-palette-desc">One of a list, such as the weather, with a word for each.</span></span></button></li>
        <PaletteItem drag={preset('stage', 'stage', 'A stage')} description="A part of a turn or round." onAdd={() => add(d => C.addStage(d), 'Add a stage')} />
        <PaletteItem drag={preset('action', 'action', 'Something players can do')} description="Drop it on a stage to allow it there." onAdd={() => add(d => C.addAction(d, ws.stageHint), 'Add an action')} />
      </ul>
        </>
      )}
      {show('Calculations, routines and rules') && (
        <>
      <h3 className="dz-rail-group">Calculations, routines and rules</h3>
      <ul className="dz-palette-list">
        <li className="dz-palette-item"><button type="button" className="dz-palette-btn" disabled={ws.readOnly} onClick={() => add(d => C.addCalc(d), 'Add a calculation')}><KindIcon kind="calc" /><span className="dz-palette-text"><span className="dz-palette-name">A calculation</span><span className="dz-palette-desc">A named number worked out from other things.</span></span></button></li>
        <li className="dz-palette-item"><button type="button" className="dz-palette-btn" disabled={ws.readOnly} onClick={() => add(d => C.addRoutine(d), 'Add a routine')}><KindIcon kind="routine" /><span className="dz-palette-text"><span className="dz-palette-name">A routine</span><span className="dz-palette-desc">Steps you can run from several places.</span></span></button></li>
        <li className="dz-palette-item"><button type="button" className="dz-palette-btn" disabled={ws.readOnly} onClick={() => add(d => C.whenWatched(d, d.zones.some(z => z.scope === 'shared') ? `count(${d.zones.find(z => z.scope === 'shared')?.id})` : 'count(players)', 'a count'), 'Add a change rule')}><KindIcon kind="rule" /><span className="dz-palette-text"><span className="dz-palette-name">A rule for when something changes</span><span className="dz-palette-desc">A value of a piece or place, or a count such as a pile running out.</span></span></button></li>
        <li className="dz-palette-item"><button type="button" className="dz-palette-btn" disabled={ws.readOnly} onClick={() => add(d => C.asSoonAs(d), 'Add an always-checked rule')}><KindIcon kind="rule" /><span className="dz-palette-text"><span className="dz-palette-name">An always-checked rule</span><span className="dz-palette-desc">Checked all the time, such as when the game ends.</span></span></button></li>
      </ul>
        </>
      )}
      {show('How players do it') && (
        <>
      <h3 className="dz-rail-group">How players do it</h3>
      <ul className="dz-palette-list">
        {([
          ['A key for the selected action', 'Pressing a key takes the action.', (d: GameDefinition, id: string) => I.addKeyInput(d, id)],
          ['Drag a piece for the selected action', 'Drag a piece onto its target.', (d: GameDefinition, id: string) => I.addDragInput(d, id)],
          ['Double click for the selected action', 'Double click a piece to do it.', (d: GameDefinition, id: string) => I.addGestureInput(d, id, 'doubleClick')],
        ] as [string, string, (d: GameDefinition, id: string) => ReturnType<C.Cmd>][]).map(([name, desc, fn]) => (
          <li key={name} className="dz-palette-item"><button type="button" className="dz-palette-btn" disabled={ws.readOnly || ws.selected.kind !== 'action'} onClick={() => add(d => fn(d, ws.selected.id), name)}><KindIcon kind="action" /><span className="dz-palette-text"><span className="dz-palette-name">{name}</span><span className="dz-palette-desc">{ws.selected.kind === 'action' ? desc : 'Select an action in the Outline first.'}</span></span></button></li>
        ))}
      </ul>
        </>
      )}
      {show('Questions') && (
        <>
      <h3 className="dz-rail-group">Questions</h3>
      <ul className="dz-palette-list">
        {P.KIND_OPTIONS.map(o => (
          <li key={o.value} className="dz-palette-item"><button type="button" className="dz-palette-btn" disabled={ws.readOnly} onClick={() => add(d => P.addPrompt(d, o.value), `Add a question: ${o.label}`)}><KindIcon kind="prompt" /><span className="dz-palette-text"><span className="dz-palette-name">Question: {o.label.toLowerCase()}</span><span className="dz-palette-desc">{o.hint}</span></span></button></li>
        ))}
      </ul>
        </>
      )}
      {show('Turn comfort') && (
        <>
      <h3 className="dz-rail-group">Turn comfort</h3>
      <ul className="dz-palette-list">
        {([
          ['Let players take moves back', 'One step, or the whole turn.', (d: GameDefinition) => K.setUndo(d, 'turn')],
          ['Players press End turn', 'A turn ends when the player says so.', (d: GameDefinition) => K.setEndModeAll(d, 'manual')],
          ['Ask \u201Care you sure?\u201D at the end of a turn', 'Before a move that ends the turn or the game.', (d: GameDefinition) => K.setConfirmMeta(d, 'last')],
        ] as [string, string, C.Cmd][]).map(([name, desc, cmd]) => (
          <li key={name} className="dz-palette-item"><button type="button" className="dz-palette-btn" disabled={ws.readOnly} onClick={() => add(cmd, name)}><KindIcon kind="game" /><span className="dz-palette-text"><span className="dz-palette-name">{name}</span><span className="dz-palette-desc">{desc}</span></span></button></li>
        ))}
      </ul>
        </>
      )}
      {show('Art') && (
        <>
      <h3 className="dz-rail-group">Art</h3>
      <ul className="dz-palette-list">
        {([
          ['Art library...', 'Add, rename and replace pictures; cut sheets.', { kind: 'library' }],
          ['Give a piece a picture...', 'Plain, picture with name, or full picture.', { kind: 'faces' }],
          ['Use a sheet for a piece...', 'A different picture for each piece.', { kind: 'sheetUse' }],
          ['Put a board on a picture...', 'Place spaces by hand on a map.', { kind: 'board' }],
          ['Icons...', 'Pictures for values and words.', { kind: 'icons' }],
          ['Table background and colours...', 'Background picture and colours.', { kind: 'look' }],
        ] as [string, string, ArtRequest][]).map(([name, desc, req]) => (
          <li key={name} className="dz-palette-item"><button type="button" className="dz-palette-btn" onClick={() => ws.openArt(req)}><KindIcon kind="piece" /><span className="dz-palette-text"><span className="dz-palette-name">{name}</span><span className="dz-palette-desc">{desc}</span></span></button></li>
        ))}
      </ul>
        </>
      )}
    </div>
  )
}

// ── Outline ──────────────────────────────────────────────────────────────────

/** Parts of the base game, shown in an add-on: read only, with plain buttons to replace or take them out. */
function BaseRows({ s }: { s: (typeof SECTIONS)[number] }) {
  const ws = useWorkshop()
  const { base } = useDesigner()
  if (!ws.def.extends || !base || s.kind === 'option') return null
  const baseRows = ((base as unknown as Record<string, { id: string; label?: string }[] | undefined>)[s.root] ?? []).filter(r => r.id)
  if (baseRows.length === 0) return null
  const own = new Set((((ws.def as unknown as Record<string, { id: string }[] | undefined>)[s.root]) ?? []).map(r => r.id))
  const removed = new Set(ws.def.remove ?? [])
  const noun = KIND_WORD[s.kind]
  return (
    <>
      {baseRows.filter(r => !own.has(r.id)).map(r => {
        const gone = removed.has(`${s.root}/${r.id}`)
        const name = r.label || r.id
        return (
          <li key={`base:${r.id}`} role="none" className="dz-row dz-row-base" data-dz-base={`${s.root}/${r.id}`}>
            <span className="dz-row-main">
              <KindIcon kind={s.kind} />
              <span className="dz-row-name">{name}</span>
              <span className="dz-row-summary">{gone ? 'Base game, taken out here' : 'Base game, read only'}</span>
            </span>
            {!ws.readOnly && (gone
              ? <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => ws.commit('Keep again', d => C.bringBackBasePart(d, s.root, r.id, noun))}>Keep it<span className="sr-only"> {name}</span></button>
              : (
                <>
                  <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => ws.commit('Replace in add-on', d => C.replaceBasePart(d, base, s.root, r.id, noun))}>Replace in this add-on<span className="sr-only">: {name}</span></button>
                  <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => ws.commit('Remove in add-on', d => C.removeBasePart(d, s.root, r.id, noun))}>Remove in this add-on<span className="sr-only">: {name}</span></button>
                </>
              ))}
          </li>
        )
      })}
    </>
  )
}

function OutlineRow({ row, active, setActive, onNav }: { row: ThingRow; active: boolean; setActive: () => void; onNav: (e: KeyboardEvent<HTMLButtonElement>) => void }) {
  const ws = useWorkshop()
  const t = row.thing
  const selected = sameThing(ws.selected, t)
  const { errors, warnings } = useThingProblems(t)
  const dragData: DragData = { type: 'thing', thing: t, label: row.name }
  const drag = useDraggable({ id: `row:${thingKey(t)}`, data: dragData, disabled: ws.readOnly })
  const dropData: DropData = { type: 'thing', thing: t }
  const drop = useDroppable({ id: `drop:${thingKey(t)}`, data: dropData })
  const over = drop.isOver && ws.dragging !== null
  const trigger = menuTriggerProps(ws, t)
  const [fileOver, setFileOver] = useState(false)
  const { base } = useDesigner()
  const sec = SECTIONS.find(x => x.kind === t.kind)
  const replaces = !!(ws.def.extends && base && sec && ((base as unknown as Record<string, { id: string }[] | undefined>)[sec.root] ?? []).some(b => b.id === t.id))
  return (
    <li
      ref={drop.setNodeRef}
      onDragOver={e => { if (t.kind === 'piece' || t.kind === 'board') { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); setFileOver(true) } } }}
      onDragLeave={() => setFileOver(false)}
      onDrop={e => { setFileOver(false); if (e.dataTransfer.files.length > 0 && (t.kind === 'piece' || t.kind === 'board')) { e.preventDefault(); ws.dropFiles(Array.from(e.dataTransfer.files), t) } }}
      role="treeitem" aria-selected={selected} aria-level={2}
      className={`dz-row${fileOver ? ' dz-file-over' : ''}${selected ? ' dz-row-selected' : ''}${over ? ' dz-drop-over' : ''}${drag.isDragging ? ' dz-dragging' : ''}`}
      data-dz-row={thingKey(t)} data-dz-kind={t.kind} data-dz-id={t.id}
    >
      {!ws.readOnly && (
        <button ref={drag.setNodeRef} type="button" className="dz-handle dz-tap"
          aria-label={`Drag ${row.name}`} {...drag.attributes} tabIndex={active ? 0 : -1} {...drag.listeners}>
          <span aria-hidden="true">{'\u283F'}</span>
        </button>
      )}
      <button type="button" className="dz-row-main dz-tap" tabIndex={active ? 0 : -1} data-dz-focus={thingKey(t)}
        onFocus={setActive} onClick={() => ws.select(t)} {...trigger}
        onKeyDown={e => { onNav(e); if (!e.defaultPrevented) trigger.onKeyDown(e) }}>
        <KindIcon kind={t.kind} />
        <span className="dz-row-name">{row.name}</span>
        <span className="dz-row-summary">{row.summary}{replaces ? ' \u00b7 replaces the base game\u2019s' : ''}</span>
        <ProblemBadge count={errors} />
        <ProblemBadge count={warnings} severity="warning" />
      </button>
      <button type="button" className="dz-icon-btn dz-tap dz-row-more" tabIndex={active ? 0 : -1} aria-label={`Actions for ${row.name}`} aria-haspopup="menu"
        onClick={e => { const r = e.currentTarget.getBoundingClientRect(); ws.openMenu(t, { x: r.left - 220, y: r.bottom }, e.currentTarget) }}>
        <span aria-hidden="true">{'\u22EF'}</span>
      </button>
    </li>
  )
}

export function Outline({ kinds, showGame = true }: { kinds?: ThingKind[]; showGame?: boolean } = {}) {
  const ws = useWorkshop()
  const designer = useDesigner()
  const [query, setQuery] = useState('')
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const root = useDroppable({ id: 'drop:outline', data: { type: 'root', area: 'outline' } satisfies DropData })
  const rows = useMemo(() => listThings(ws.def).filter(r => !kinds || kinds.includes(r.thing.kind)), [ws.def, kinds])
  const q = query.trim().toLowerCase()
  const shown = q ? rows.filter(r => `${r.name} ${r.thing.id} ${r.summary} ${r.group}`.toLowerCase().includes(q)) : rows
  const activeResolved = activeKey && shown.some(r => thingKey(r.thing) === activeKey) ? activeKey : shown[0] ? thingKey(shown[0].thing) : null

  function nav(e: KeyboardEvent<HTMLButtonElement>): void {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const keys = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[data-dz-focus]') ?? [])
    const at = keys.indexOf(e.currentTarget)
    let to = -1
    if (e.key === 'ArrowDown') to = Math.min(keys.length - 1, at + 1)
    else if (e.key === 'ArrowUp') to = Math.max(0, at - 1)
    else if (e.key === 'Home') to = 0
    else if (e.key === 'End') to = keys.length - 1
    if (to >= 0) { e.preventDefault(); keys[to].focus() }
  }

  const baseHas = (root: string): boolean => !!(ws.def.extends && designer.base && (((designer.base as unknown as Record<string, unknown[] | undefined>)[root] ?? []).length > 0))
  const groups = SECTIONS.filter(s => !kinds || kinds.includes(s.kind)).map(s => ({ s, items: shown.filter(r => r.group === s.group) })).filter(g => g.items.length > 0 || (!q && g.s.kind !== 'option' && baseHas(g.s.root)) || (!q && ['Pieces', 'Places', 'Values', 'Stages', 'Actions', 'Questions', 'Rules'].includes(g.s.group)))
  return (
    <div className={`dz-outline${root.isOver && ws.dragging ? ' dz-drop-over' : ''}`} ref={root.setNodeRef}>
      <div className="dz-field dz-search">
        <label htmlFor="dz-outline-search" className="dz-label">Find in this game</label>
        <input id="dz-outline-search" type="search" value={query} placeholder="A piece, place, rule..." autoComplete="off" onChange={e => setQuery(e.target.value)} />
      </div>
      <p className="sr-only" role="status">{q ? `${shown.length} result${shown.length === 1 ? '' : 's'}` : ''}</p>
      {showGame && (
        <button type="button" className={`dz-row-main dz-game-row dz-tap${sameThing(ws.selected, { kind: 'game', id: '' }) ? ' dz-row-selected' : ''}`}
          onClick={() => ws.select({ kind: 'game', id: '' })} {...menuTriggerProps(ws, { kind: 'game', id: '' })}>
          <KindIcon kind="game" /><span className="dz-row-name">The game</span><span className="dz-row-summary">name, players, how it ends, options, look</span>
        </button>
      )}
      <ul ref={listRef} role="tree" aria-label="Everything in this game" className="dz-tree">
        {groups.map(({ s, items }) => (
          <li key={s.group} role="treeitem" aria-expanded="true" aria-level={1} aria-selected={false} className="dz-tree-group">
            <h3 className="dz-rail-group">{s.group} <span className="dz-count-chip">{items.length}</span></h3>
            <ul role="group">
              {items.map(r => <OutlineRow key={thingKey(r.thing)} row={r} active={thingKey(r.thing) === activeResolved} setActive={() => setActiveKey(thingKey(r.thing))} onNav={nav} />)}
              {!q && <BaseRows s={s} />}
              {items.length === 0 && !(ws.def.extends && !q) && <li role="none" className="dz-hint dz-empty-row">None yet. Add one from the Add list.</li>}
            </ul>
          </li>
        ))}
      </ul>
      {q && shown.length === 0 && <p className="dz-hint">Nothing matches {'\u201C'}{query}{'\u201D'}.</p>}
    </div>
  )
}
