import { KeyboardEvent, PointerEvent, useMemo, useRef, useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import type { DisplayMode, GameDefinition } from '../../../../engine/types'
import { InfoButton } from '../../ui'
import { ActionMenu } from '../ActionMenu'
import * as A from '../arrangeModel'
import { useWorkshop } from '../ctx'
import type { MenuEntry } from '../menus'
import { PhoneLayout } from './PhoneLayout'
import './placeFrame.css'

type Update = (fn: (d: GameDefinition) => GameDefinition, label?: string) => void

interface Props { def: GameDefinition; update: Update; readOnly: boolean }

interface Drag { name: string; mode: 'move' | 'resize'; startX: number; startY: number; col: number; row: number; w: number; h: number; to: { col: number; row: number; w: number; h: number }; error: string | null }

const E = (id: string, label: string, group: MenuEntry['group'] = 'change', extra: Partial<MenuEntry> = {}): MenuEntry => ({ id, label, group, ...extra })
const SHOW_WORD: Record<DisplayMode, string> = { pieces: 'Show everything', count: 'Show only how many', none: 'Hide it' }
const HELP = `Each box is one part of the table, on a grid ${A.COLUMNS} columns wide. Drag a box by its handle, or its corner to resize it. `
  + 'With the keyboard, focus a box and use the arrow keys to move it, Shift and the arrow keys to resize it, or the Menu key for more. The buttons above do the same. Drag a place from Add onto the table to add one.'

/**
 * The table as boxes on its 12-column grid: move, resize, hide or group them. This is where places are laid out (it replaces the
 * old Arrange screen). Every drag has a keyboard twin (arrow keys on a box), a button twin (the bar above) and a menu twin.
 */
export function PlaceFrame({ def, update, readOnly }: Props) {
  const ws = useWorkshop()
  const gridRef = useRef<HTMLDivElement | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ name: string; at: { x: number; y: number }; opener: HTMLElement | null } | null>(null)
  const [phoneOpen, setPhoneOpen] = useState(false)
  const root = useDroppable({ id: 'drop:canvas', data: { type: 'root', area: 'canvas' } })
  const things = useMemo(() => A.thingsOf(def), [def])
  const resolved = useMemo(() => A.resolveFor(def), [def])
  const explicit = useMemo(() => new Set((def.table?.areas ?? []).map(a => a.show)), [def.table])
  const byId = (id: string): A.ArrangeThing | undefined => things.find(t => t.id === id)
  const nameOf = (id: string): string => (byId(id)?.label ?? id).replace(/ \(.*\)$/, '')
  const rows = Math.max(4, ...resolved.cells.map(c => c.row + c.h - 1)) + 1
  const cell = (name: string): A.Cell | undefined => resolved.cells.find(x => x.name === name)
  const picked = sel && cell(sel) ? sel : null

  function apply(edit: A.Edit, label: string): boolean {
    if (edit.error) { setProblem(edit.error); setSaid(edit.error); return false }
    setProblem(null)
    if (edit.def === def) return false
    update(() => edit.def, label)
    if (edit.message) setSaid(edit.message)
    return true
  }
  const place = (name: string, to: Parameters<typeof A.placeArea>[2]): boolean => apply(A.placeArea(def, name, to), `Arranged ${nameOf(name)}`)
  const refocus = (name: string): void => { window.setTimeout(() => document.querySelector<HTMLElement>(`[data-pf-area="${CSS.escape(name)}"]`)?.focus(), 30) }

  // ── pointer: drag the grip to move, the corner to resize ──
  function cellSize(): { w: number; h: number } {
    const g = gridRef.current
    if (!g) return { w: 60, h: 48 }
    const r = g.getBoundingClientRect()
    const cs = getComputedStyle(g)
    return { w: r.width / A.COLUMNS, h: (parseFloat(cs.gridAutoRows) || 44) + (parseFloat(cs.rowGap) || 0) }
  }
  function startDrag(e: PointerEvent<HTMLElement>, name: string, mode: Drag['mode']): void {
    if (readOnly) return
    const c = cell(name)
    if (!c) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setSel(name)
    setDrag({ name, mode, startX: e.clientX, startY: e.clientY, col: c.col, row: c.row, w: c.w, h: c.h, to: { col: c.col, row: c.row, w: c.w, h: c.h }, error: null })
  }
  function moveDrag(e: PointerEvent<HTMLElement>): void {
    if (!drag) return
    const s = cellSize()
    const dc = Math.round((e.clientX - drag.startX) / s.w), dr = Math.round((e.clientY - drag.startY) / s.h)
    const to = drag.mode === 'move'
      ? { col: Math.max(1, Math.min(A.COLUMNS - drag.w + 1, drag.col + dc)), row: Math.max(1, drag.row + dr), w: drag.w, h: drag.h }
      : { col: drag.col, row: drag.row, w: Math.max(1, Math.min(A.COLUMNS - drag.col + 1, drag.w + dc)), h: Math.max(1, drag.h + dr) }
    const hit = A.overlaps(resolved.cells.map(c => ({ show: c.name, col: c.col, row: c.row, w: c.w, h: c.h })), drag.name, to.col, to.row, to.w, to.h)
    setDrag({ ...drag, to, error: hit ? `That spot is taken by ${nameOf(hit)}.` : null })
  }
  function endDrag(): void {
    if (!drag) return
    const d = drag
    setDrag(null)
    if (d.error) { setProblem(d.error); setSaid(d.error); return }
    if (d.to.col !== d.col || d.to.row !== d.row || d.to.w !== d.w || d.to.h !== d.h) place(d.name, d.to)
  }

  // ── keyboard: arrows move, Shift+arrows resize ──
  function onKey(e: KeyboardEvent<HTMLElement>, name: string): void {
    if (readOnly) return
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault(); e.stopPropagation()
      const r = e.currentTarget.getBoundingClientRect()
      setMenu({ name, at: { x: r.left + 16, y: r.bottom }, opener: e.currentTarget })
      return
    }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!d || e.target !== e.currentTarget) return
    e.preventDefault(); e.stopPropagation()
    const c = cell(name)
    if (!c) return
    place(name, e.shiftKey ? { w: c.w + d[0], h: c.h + d[1] } : { col: c.col + d[0], row: c.row + d[1] })
    refocus(name)
  }

  function menuEntries(name: string): MenuEntry[] {
    const t = byId(name)
    if (!t || !cell(name)) return []
    const others = things.filter(x => (x.kind === 'zone' || x.kind === 'board') && x.id !== name && !def.table?.group?.some(g => g.show.includes(x.id)))
    const out: MenuEntry[] = [
      E('left', 'Move left'), E('right', 'Move right'), E('up', 'Move up'), E('down', 'Move down'),
      E('wider', 'Make wider'), E('narrower', 'Make narrower'), E('taller', 'Make taller'), E('shorter', 'Make shorter'),
    ]
    if (t.canDisplay) {
      out.push(E('show', 'What to show here', 'organise', { children: (['pieces', 'count', 'none'] as DisplayMode[]).map(m => E(`show-${m}`, `${SHOW_WORD[m]}${t.display === m ? ' (now)' : ''}`, 'organise')) }))
      if ((t.kind === 'zone' || t.kind === 'board') && others.length > 0 && !def.table?.group?.some(g => g.show.includes(name))) {
        out.push(E('group', 'Put in a group with...', 'organise', { children: others.map(o => E(`group-${o.id}`, o.label, 'organise')) }))
      }
    }
    if (t.kind === 'group') {
      const g = def.table?.group?.find(x => x.id === name)
      out.push(E('tabs', g?.tabs ? 'Show stacked, not in tabs' : 'Show in tabs', 'organise'), E('ungroup', 'Ungroup', 'remove'))
    }
    if (explicit.has(name)) out.push(E('auto', 'Let the table place it', 'remove'))
    return out
  }

  function pick(name: string, e: MenuEntry): void {
    const c = cell(name)
    if (!c) return
    const id = e.id
    if (id === 'left') place(name, { col: c.col - 1 }); else if (id === 'right') place(name, { col: c.col + 1 })
    else if (id === 'up') place(name, { row: c.row - 1 }); else if (id === 'down') place(name, { row: c.row + 1 })
    else if (id === 'wider') place(name, { w: c.w + 1 }); else if (id === 'narrower') place(name, { w: c.w - 1 })
    else if (id === 'taller') place(name, { h: c.h + 1 }); else if (id === 'shorter') place(name, { h: c.h - 1 })
    else if (id.startsWith('show-')) apply(A.setDisplay(def, name, id.slice(5) as DisplayMode), `Show ${nameOf(name)}`)
    else if (id.startsWith('group-')) apply(A.makeGroup(def, `${nameOf(name)} and ${nameOf(id.slice(6))}`, [name, id.slice(6)], true), 'Group things')
    else if (id === 'tabs') { const g = def.table?.group?.find(x => x.id === name); apply(A.changeGroup(def, name, { tabs: !g?.tabs }), 'Change group') }
    else if (id === 'ungroup') apply(A.ungroup(def, name), 'Ungroup')
    else if (id === 'auto') apply(A.unplace(def, name), 'Place automatically')
  }
  const closeMenu = (): void => {
    const o = menu?.opener
    setMenu(null)
    window.setTimeout(() => { if (o && document.contains(o)) o.focus() }, 0)
  }

  const t = picked ? byId(picked) : undefined
  const pc = picked ? cell(picked) : undefined
  const step = (label: string, run: () => void, disabled = false, key?: string): JSX.Element => (
    <button type="button" className="dz-quiet dz-pf-step" aria-label={label} title={label} disabled={disabled || readOnly} data-pf-step={key} onClick={run}>{key}</button>
  )

  return (
    <section className="dz-pf" aria-label="Table layout">
      <div className="dz-be-bar dz-pf-bar">
        {!readOnly && <button type="button" className="dz-quiet" onClick={() => apply(A.autoArrange(def), 'Arrange it for me')} title="Tidy everything into a sensible layout">Tidy</button>}
        {!readOnly && A.hasTable(def) && <button type="button" className="dz-quiet" onClick={() => apply(A.clearTable(def), 'Back to automatic layout')} title="Go back to the automatic layout">Reset</button>}
        <button type="button" className="dz-quiet" aria-expanded={phoneOpen} aria-controls="dz-pf-phone" onClick={() => setPhoneOpen(o => !o)}>Phone layout</button>
        <InfoButton label="How to lay out the table" text={HELP} />
        {picked && pc && t && (
          <div className="dz-pf-sel" role="group" aria-label={`Move or resize ${nameOf(picked)}`}>
            <strong className="dz-pf-selname">{nameOf(picked)}</strong>
            {step('Move left', () => place(picked, { col: pc.col - 1 }), pc.col <= 1, '\u25C0')}
            {step('Move up', () => place(picked, { row: pc.row - 1 }), pc.row <= 1, '\u25B2')}
            {step('Move down', () => place(picked, { row: pc.row + 1 }), false, '\u25BC')}
            {step('Move right', () => place(picked, { col: pc.col + 1 }), pc.col + pc.w > A.COLUMNS, '\u25B6')}
            <span className="dz-pf-sep" aria-hidden="true" />
            {step('Narrower', () => place(picked, { w: pc.w - 1 }), pc.w <= 1, '\u2194\u2212')}
            {step('Wider', () => place(picked, { w: pc.w + 1 }), pc.col + pc.w > A.COLUMNS, '\u2194+')}
            {step('Shorter', () => place(picked, { h: pc.h - 1 }), pc.h <= 1, '\u2195\u2212')}
            {step('Taller', () => place(picked, { h: pc.h + 1 }), false, '\u2195+')}
            {t.canDisplay && !readOnly && (
              <select className="dz-pf-show" aria-label={`What to show in ${nameOf(picked)}`} value={t.display} onChange={e => apply(A.setDisplay(def, picked, e.target.value as DisplayMode), `Show ${nameOf(picked)}`)}>
                {(['pieces', 'count', 'none'] as DisplayMode[]).map(m => <option key={m} value={m}>{SHOW_WORD[m]}</option>)}
              </select>
            )}
          </div>
        )}
      </div>
      <p className="sr-only" role="status">{said}</p>
      {problem && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>{problem}</p>}

      <div className="dz-pf-scroll">
        <div className="dz-pf-cols" aria-hidden="true">{Array.from({ length: A.COLUMNS }, (_, i) => <span key={i}>{i + 1}</span>)}</div>
        <div
          ref={n => { gridRef.current = n; root.setNodeRef(n) }}
          className={`dz-pf-grid${ws.dragging ? ' dz-pf-drop' : ''}${root.isOver ? ' dz-pf-over' : ''}`} style={{ gridTemplateRows: `repeat(${rows}, var(--pf-row))` }}
          role="group" aria-label="The table, as boxes on a grid"
        >
          {resolved.cells.map(c => {
            const th = byId(c.name)
            const g = def.table?.group?.find(x => x.id === c.name)
            const here = drag?.name === c.name ? drag.to : null
            const label = nameOf(c.name)
            return (
              <div key={c.name} className={`dz-pf-area dz-pf-${th?.kind ?? 'zone'}${explicit.has(c.name) ? '' : ' dz-pf-auto'}${picked === c.name ? ' dz-pf-picked' : ''}`} data-pf-area={c.name}
                style={{ gridColumn: `${c.col} / span ${c.w}`, gridRow: `${c.row} / span ${c.h}` }}
                tabIndex={0} role="group" aria-label={`${label}, column ${c.col}, row ${c.row}, ${c.w} wide, ${c.h} tall${explicit.has(c.name) ? '' : ', placed automatically'}${th?.display === 'count' ? ', only how many shown' : ''}`}
                aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown"
                onFocus={() => setSel(c.name)} onClick={() => setSel(c.name)}
                onKeyDown={e => onKey(e, c.name)}>
                <div className="dz-pf-head">
                  {!readOnly && <span className="dz-pf-grip" role="presentation" aria-hidden="true" title={`Drag ${label}`}
                    onPointerDown={e => startDrag(e, c.name, 'move')} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={() => setDrag(null)}>{'\u2807'}</span>}
                  <span className="dz-pf-name">{label}</span>
                  <span className="dz-pf-size" aria-hidden="true">{c.w}{'\u00D7'}{c.h}{th?.display === 'count' ? ' \u00B7 count' : ''}</span>
                  {!readOnly && (
                    <button type="button" className="dz-pf-menubtn" aria-label={`Actions for ${label}`} aria-haspopup="menu"
                      onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ name: c.name, at: { x: Math.max(8, r.left - 180), y: r.bottom }, opener: e.currentTarget }) }}>
                      <span aria-hidden="true">{'\u22EF'}</span>
                    </button>
                  )}
                </div>
                {g && <span className="dz-pf-size">{g.tabs ? 'Tabs' : 'Stacked'}: {g.show.map(nameOf).join(', ')}</span>}
                {!readOnly && <span className="dz-pf-corner" aria-hidden="true" title={`Resize ${label}`}
                  onPointerDown={e => startDrag(e, c.name, 'resize')} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={() => setDrag(null)} />}
                {here && <span className={`dz-pf-ghost${drag?.error ? ' dz-bad' : ''}`} aria-hidden="true">{drag?.error ?? `${here.w}\u00D7${here.h} at ${here.col}, ${here.row}`}</span>}
              </div>
            )
          })}
          {drag && (
            <div className={`dz-pf-target${drag.error ? ' dz-bad' : ''}`} aria-hidden="true" style={{ gridColumn: `${drag.to.col} / span ${drag.to.w}`, gridRow: `${drag.to.row} / span ${drag.to.h}` }} />
          )}
        </div>
      </div>
      {phoneOpen && <div id="dz-pf-phone"><PhoneLayout def={def} apply={apply} readOnly={readOnly} /></div>}
      {menu && <ActionMenu title={nameOf(menu.name)} entries={menuEntries(menu.name)} at={menu.at} onPick={e => { const n = menu.name; closeMenu(); pick(n, e) }} onClose={closeMenu} />}
    </section>
  )
}
