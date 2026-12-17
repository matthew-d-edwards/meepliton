// Arrange mode: lay out the table on its 12-column grid, group things into tabs, choose what is shown, order the phone list.
// Every pointer action has a keyboard twin (arrow keys on a box) and a menu twin (the box's menu) and a form twin (the numbers below).
import { KeyboardEvent, PointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import type { DisplayMode, GameDefinition } from '../../../engine/types'
import { ActionMenu } from './ActionMenu'
import type { MenuEntry } from './menus'
import * as A from './arrangeModel'

type Update = (fn: (d: GameDefinition) => GameDefinition, label?: string) => void

interface Props {
  def: GameDefinition
  update: Update
  readOnly: boolean
  onDone: () => void
}

const E = (id: string, label: string, group: MenuEntry['group'] = 'change', extra: Partial<MenuEntry> = {}): MenuEntry => ({ id, label, group, ...extra })

interface Drag { name: string; mode: 'move' | 'resize'; startX: number; startY: number; col: number; row: number; w: number; h: number; to: { col: number; row: number; w: number; h: number }; error: string | null }

/** A number box that applies when you leave it or press Enter, so typing 12 does not first try 1. */
function NumBox({ label, value, onApply, disabled }: { label: string; value: number; onApply: (n: number) => void; disabled: boolean }) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])
  const apply = (): void => { const n = Math.trunc(Number(draft)); if (Number.isFinite(n) && n !== value) onApply(n); else setDraft(String(value)) }
  return (
    <label className="dz-arr-num"><span>{label}</span>
      <input type="number" inputMode="numeric" value={draft} disabled={disabled} onChange={e => setDraft(e.target.value)} onBlur={apply} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); apply() } }} />
    </label>
  )
}

export function ArrangePanel({ def, update, readOnly, onDone }: Props) {
  const gridRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [said, setSaid] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ name: string; at: { x: number; y: number }; opener: HTMLElement | null } | null>(null)
  const [grouping, setGrouping] = useState(false)
  const [gLabel, setGLabel] = useState('')
  const [gTabs, setGTabs] = useState(true)
  const [gMembers, setGMembers] = useState<string[]>([])
  const things = useMemo(() => A.thingsOf(def), [def])
  const resolved = useMemo(() => A.resolveFor(def), [def])
  const explicit = useMemo(() => new Set((def.table?.areas ?? []).map(a => a.show)), [def.table])
  const byId = (id: string): A.ArrangeThing | undefined => things.find(t => t.id === id)
  const nameOf = (id: string): string => (byId(id)?.label ?? id).replace(/ \(.*\)$/, '')
  const rows = Math.max(4, ...resolved.cells.map(c => c.row + c.h - 1)) + 1

  function apply(edit: A.Edit, label: string): boolean {
    if (edit.error) { setProblem(edit.error); setSaid(edit.error); return false }
    setProblem(null)
    if (edit.def === def) return false
    update(() => edit.def, label)
    if (edit.message) setSaid(edit.message)
    return true
  }
  const place = (name: string, to: Parameters<typeof A.placeArea>[2]): boolean => apply(A.placeArea(def, name, to), `Arranged ${nameOf(name)}`)

  // ── pointer: drag the grip to move, the corner to resize ──────────────────
  function cellSize(): { w: number; h: number } {
    const g = gridRef.current
    if (!g) return { w: 60, h: 48 }
    const r = g.getBoundingClientRect()
    const cs = getComputedStyle(g)
    return { w: r.width / A.COLUMNS, h: (parseFloat(cs.gridAutoRows) || 44) + (parseFloat(cs.rowGap) || 0) }
  }
  function startDrag(e: PointerEvent<HTMLElement>, name: string, mode: Drag['mode']): void {
    if (readOnly) return
    const c = resolved.cells.find(x => x.name === name)
    if (!c) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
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

  // ── keyboard: arrows move, Shift+arrows resize ─────────────────────────────
  function onKey(e: KeyboardEvent<HTMLElement>, name: string): void {
    if (readOnly) return
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault()
      const r = e.currentTarget.getBoundingClientRect()
      setMenu({ name, at: { x: r.left + 16, y: r.bottom }, opener: e.currentTarget })
      return
    }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!d || e.target !== e.currentTarget) return
    e.preventDefault()
    const c = resolved.cells.find(x => x.name === name)
    if (!c) return
    place(name, e.shiftKey ? { w: c.w + d[0], h: c.h + d[1] } : { col: c.col + d[0], row: c.row + d[1] })
    // The box is redrawn in its new place; keep the keyboard on it.
    window.setTimeout(() => document.querySelector<HTMLElement>(`[data-arr-area="${CSS.escape(name)}"]`)?.focus(), 30)
  }

  function menuEntries(name: string): MenuEntry[] {
    const t = byId(name)
    const c = resolved.cells.find(x => x.name === name)
    if (!t || !c) return []
    const others = things.filter(x => (x.kind === 'zone' || x.kind === 'board') && x.id !== name && !def.table?.group?.some(g => g.show.includes(x.id)))
    const out: MenuEntry[] = [
      E('left', 'Move left', 'change'), E('right', 'Move right', 'change'), E('up', 'Move up', 'change'), E('down', 'Move down', 'change'),
      E('wider', 'Make wider', 'change'), E('narrower', 'Make narrower', 'change'), E('taller', 'Make taller', 'change'), E('shorter', 'Make shorter', 'change'),
    ]
    if (t.canDisplay) {
      out.push(E('show', 'What to show here', 'organise', {
        children: (['pieces', 'count', 'none'] as DisplayMode[]).map(m => E(`show-${m}`, `${DISPLAY_LABEL[m]}${t.display === m ? ' (now)' : ''}`, 'organise')),
      }))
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
    const c = resolved.cells.find(x => x.name === name)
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

  const groupable = things.filter(t => (t.kind === 'zone' || t.kind === 'board') && t.display !== 'none' && !def.table?.group?.some(g => g.show.includes(t.id)))
  const phone = A.phoneOrderOf(def)
  const panel = A.playerPanelOf(def)
  const playerVars = def.vars.filter(v => v.scope === 'player')

  return (
    <section className="dz-table dz-arrange" aria-labelledby="dz-table-h">
      <div className="dz-table-bar">
        <h2 id="dz-table-h" className="dz-region-title" tabIndex={-1}>Arrange the table</h2>
        <button type="button" className="btn btn-primary btn-sm dz-tap" onClick={onDone}>Done arranging</button>
        {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => apply(A.autoArrange(def), 'Arrange it for me')}>Arrange it for me</button>}
        {!readOnly && A.hasTable(def) && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => apply(A.clearTable(def), 'Back to automatic layout')}>Back to the automatic layout</button>}
      </div>
      <p className="dz-hint">
        Each box is one part of the table, on a grid {A.COLUMNS} columns wide. Drag a box by its handle, or drag its corner to resize it. With the keyboard, focus a box and use the arrow keys to move it,
        Shift and the arrow keys to resize it, or the Menu key for more. The numbers below do the same.
        {!A.hasTable(def) && ' The table is laid out automatically until you change something.'}
      </p>
      <p className="sr-only" role="status">{said}</p>
      {problem && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>{problem}</p>}

      <div className="dz-arr-wrap">
        <div className="dz-arr-cols" aria-hidden="true">{Array.from({ length: A.COLUMNS }, (_, i) => <span key={i}>{i + 1}</span>)}</div>
        <div ref={gridRef} className="dz-arr-grid" style={{ gridTemplateRows: `repeat(${rows}, var(--arr-row))` }} role="group" aria-label="The table, as boxes on a grid">
          {resolved.cells.map(c => {
            const t = byId(c.name)
            const g = def.table?.group?.find(x => x.id === c.name)
            const here = drag?.name === c.name ? drag.to : null
            const label = nameOf(c.name)
            return (
              <div key={c.name} className={`dz-arr-area dz-arr-${t?.kind ?? 'zone'}${explicit.has(c.name) ? '' : ' dz-arr-auto'}`} data-arr-area={c.name}
                style={{ gridColumn: `${c.col} / span ${c.w}`, gridRow: `${c.row} / span ${c.h}` }}
                tabIndex={0} role="group" aria-label={`${label}, column ${c.col}, row ${c.row}, ${c.w} wide, ${c.h} tall${explicit.has(c.name) ? '' : ', placed automatically'}`}
                aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown"
                onKeyDown={e => onKey(e, c.name)}>
                <div className="dz-arr-head">
                  {!readOnly && <span className="dz-arr-grip dz-tap" role="presentation" aria-hidden="true" title={`Drag ${label}`}
                    onPointerDown={e => startDrag(e, c.name, 'move')} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={() => setDrag(null)}>{'\u2807'}</span>}
                  <span className="dz-arr-name">{label}</span>
                  {!readOnly && (
                    <button type="button" className="dz-icon-btn dz-tap" aria-label={`Actions for ${label}`} aria-haspopup="menu"
                      onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ name: c.name, at: { x: r.left - 180, y: r.bottom }, opener: e.currentTarget }) }}>
                      <span aria-hidden="true">{'\u22EF'}</span>
                    </button>
                  )}
                </div>
                <span className="dz-arr-size">{c.w} wide, {c.h} tall{t?.display === 'count' ? ', count only' : ''}{explicit.has(c.name) ? '' : ', placed automatically'}</span>
                {g && <span className="dz-arr-size">{g.tabs ? 'Tabs' : 'Stacked'}: {g.show.map(nameOf).join(', ')}</span>}
                {!readOnly && <span className="dz-arr-corner" aria-hidden="true" title={`Resize ${label}`}
                  onPointerDown={e => startDrag(e, c.name, 'resize')} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={() => setDrag(null)} />}
                {here && <span className={`dz-arr-ghost${drag?.error ? ' dz-bad' : ''}`} aria-hidden="true">{drag?.error ?? `${here.w} x ${here.h}, column ${here.col}, row ${here.row}`}</span>}
              </div>
            )
          })}
          {drag && drag.name && (
            <div className={`dz-arr-target${drag.error ? ' dz-bad' : ''}`} aria-hidden="true" style={{ gridColumn: `${drag.to.col} / span ${drag.to.w}`, gridRow: `${drag.to.row} / span ${drag.to.h}` }} />
          )}
        </div>
      </div>

      <h3 className="dz-subhead">Every part of the table</h3>
      <ul className="dz-arr-list">
        {things.map(t => {
          const c = resolved.cells.find(x => x.name === t.id)
          const inGroup = def.table?.group?.find(g => g.show.includes(t.id))
          const label = nameOf(t.id)
          return (
            <li key={t.id} className="dz-arr-item">
              <h4 className="dz-arr-item-name">{label}</h4>
              {inGroup && <p className="dz-hint">Drawn inside the group {inGroup.label}.</p>}
              {t.display === 'none' && <p className="dz-hint">Hidden: it is in the game but not drawn.</p>}
              {c && (
                <fieldset className="dz-arr-fields" disabled={readOnly}>
                  <legend className="sr-only">Where {label} goes</legend>
                  <NumBox label="Column" value={c.col} disabled={readOnly} onApply={n => place(t.id, { col: n })} />
                  <NumBox label="Row" value={c.row} disabled={readOnly} onApply={n => place(t.id, { row: n })} />
                  <NumBox label="Wide" value={c.w} disabled={readOnly} onApply={n => place(t.id, { w: n })} />
                  <NumBox label="Tall" value={c.h} disabled={readOnly} onApply={n => place(t.id, { h: n })} />
                </fieldset>
              )}
              {t.canDisplay && (
                <label className="dz-arr-show"><span>What to show</span>
                  <select value={t.display} disabled={readOnly} onChange={e => apply(A.setDisplay(def, t.id, e.target.value as DisplayMode), `Show ${label}`)}>
                    {(['pieces', 'count', 'none'] as DisplayMode[]).map(m => <option key={m} value={m}>{DISPLAY_LABEL[m]}</option>)}
                  </select>
                </label>
              )}
              {c && explicit.has(t.id) && !readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => apply(A.unplace(def, t.id), 'Place automatically')}>Let the table place {label}</button>}
            </li>
          )
        })}
      </ul>

      <h3 className="dz-subhead">Groups and tabs</h3>
      {(def.table?.group ?? []).map(g => (
        <div key={g.id} className="dz-arr-item">
          <label className="dz-arr-show"><span>Name of the group</span>
            <input type="text" defaultValue={g.label} disabled={readOnly} key={`${g.id}-${g.label}`} onBlur={e => { if (e.target.value !== g.label) apply(A.changeGroup(def, g.id, { label: e.target.value }), 'Rename group') }} />
          </label>
          <label className="dz-check"><input type="checkbox" checked={g.tabs === true} disabled={readOnly} onChange={e => apply(A.changeGroup(def, g.id, { tabs: e.target.checked }), 'Change group')} /><span>Show each in its own tab</span></label>
          <fieldset className="dz-fieldset"><legend className="dz-label">In this group</legend>
            {things.filter(t => (t.kind === 'zone' || t.kind === 'board') && (g.show.includes(t.id) || !def.table?.group?.some(o => o.show.includes(t.id)))).map(t => (
              <label key={t.id} className="dz-check"><input type="checkbox" checked={g.show.includes(t.id)} disabled={readOnly}
                onChange={e => apply(A.changeGroup(def, g.id, { show: e.target.checked ? [...g.show, t.id] : g.show.filter(x => x !== t.id) }), 'Change group')} /><span>{nameOf(t.id)}</span></label>
            ))}
          </fieldset>
          {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => apply(A.ungroup(def, g.id), 'Ungroup')}>Ungroup {g.label}</button>}
        </div>
      ))}
      {!readOnly && !grouping && groupable.length >= 2 && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => { setGrouping(true); setGMembers([]); setGLabel('') }}>Group things into one area</button>}
      {grouping && (
        <div className="dz-arr-item" role="group" aria-label="Make a group">
          <label className="dz-arr-show"><span>Name of the group</span><input type="text" value={gLabel} onChange={e => setGLabel(e.target.value)} /></label>
          <fieldset className="dz-fieldset"><legend className="dz-label">Which things go in it?</legend>
            {groupable.map(t => (
              <label key={t.id} className="dz-check"><input type="checkbox" checked={gMembers.includes(t.id)} onChange={e => setGMembers(m => (e.target.checked ? [...m, t.id] : m.filter(x => x !== t.id)))} /><span>{nameOf(t.id)}</span></label>
            ))}
          </fieldset>
          <label className="dz-check"><input type="checkbox" checked={gTabs} onChange={e => setGTabs(e.target.checked)} /><span>Show each in its own tab</span></label>
          <div className="dz-actions">
            <button type="button" className="btn btn-primary btn-sm dz-tap" onClick={() => { if (apply(A.makeGroup(def, gLabel, gMembers, gTabs), 'Group things')) setGrouping(false) }}>Make the group</button>
            <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setGrouping(false)}>Cancel</button>
          </div>
        </div>
      )}
      {(def.table?.group ?? []).length === 0 && !grouping && <p className="dz-hint">A group shows several places or boards in one box, side by side as tabs or stacked.</p>}

      <h3 className="dz-subhead" id="dz-arr-phone-h">Order on a phone</h3>
      <p className="dz-hint">On a narrow screen everything is one column. This is its order, top to bottom.</p>
      <ol className="dz-arr-order" aria-labelledby="dz-arr-phone-h">
        {phone.map((n, i) => (
          <li key={n}>
            <span>{nameOf(n)}</span>
            {!readOnly && (
              <span className="dz-arr-order-btns">
                <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={i === 0} aria-label={`Move ${nameOf(n)} up`} onClick={() => { apply(A.movePhone(def, n, -1), 'Phone order'); window.setTimeout(() => (document.querySelector(`[data-arr-up="${CSS.escape(n)}"]`) as HTMLElement | null)?.focus(), 30) }} data-arr-up={n}>Up</button>
                <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={i === phone.length - 1} aria-label={`Move ${nameOf(n)} down`} onClick={() => { apply(A.movePhone(def, n, 1), 'Phone order'); window.setTimeout(() => (document.querySelector(`[data-arr-down="${CSS.escape(n)}"]`) as HTMLElement | null)?.focus(), 30) }} data-arr-down={n}>Down</button>
              </span>
            )}
          </li>
        ))}
      </ol>

      {panel.length > 1 && (
        <>
          <h3 className="dz-subhead" id="dz-arr-panel-h">Inside each player{'\u2019'}s panel</h3>
          <ol className="dz-arr-order" aria-labelledby="dz-arr-panel-h">
            {panel.map((n, i) => (
              <li key={n}>
                <span>{def.vars.find(v => v.id === n)?.label || def.zones.find(z => z.id === n)?.label || n}</span>
                {!readOnly && (
                  <span className="dz-arr-order-btns">
                    <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={i === 0} aria-label={`Move ${n} up`} onClick={() => apply(A.movePanel(def, n, -1), 'Panel order')}>Up</button>
                    <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={i === panel.length - 1} aria-label={`Move ${n} down`} onClick={() => apply(A.movePanel(def, n, 1), 'Panel order')}>Down</button>
                  </span>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
      {playerVars.length > 0 && (
        <fieldset className="dz-fieldset"><legend className="dz-label">Values shown for each player</legend>
          {playerVars.map(v => (
            <label key={v.id} className="dz-check"><input type="checkbox" checked={v.display !== 'none'} disabled={readOnly} onChange={e => apply(A.hideValue(def, v.id, !e.target.checked), `Show ${v.id}`)} /><span>{v.label || v.id}</span></label>
          ))}
        </fieldset>
      )}

      {menu && <ActionMenu title={nameOf(menu.name)} subtitle="On the table" entries={menuEntries(menu.name)} at={menu.at} onPick={e => { const n = menu.name; closeMenu(); pick(n, e) }} onClose={closeMenu} />}
    </section>
  )
}

const DISPLAY_LABEL: Record<DisplayMode, string> = { pieces: 'Show everything', count: 'Show only how many', none: 'Hide it' }
