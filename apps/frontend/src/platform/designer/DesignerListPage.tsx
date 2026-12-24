import { useNoWheelNumbers } from './workshop/noWheelNumbers'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { DefinitionSummary } from '../../engine/types'
import { designerApi } from './api'
import { gameBadges, ownerLabel } from './badges'
import { useTableStarter } from './TableSetup'
import { Dialog } from './ui'
import { problemsOf } from './workshop/problemWords'
import './designer.css'

function canEdit(d: DefinitionSummary): boolean {
  return !d.isExample && (d.myRole === 'owner' || d.myRole === 'editor')
}

/** A card's standing: valid, only things still to do, or what is to fix (found by checking the game the way the Workshop does). */
function Standing({ d }: { d: DefinitionSummary }) {
  const [n, setN] = useState<{ todo: number; fix: number } | null>(null)
  useEffect(() => {
    if (d.isValid) return undefined
    let on = true
    void designerApi.get(d.id)
      .then(det => designerApi.validate(det.content).then(r => {
        const ps = problemsOf(det.content, r.diagnostics)
        if (on) setN({ todo: ps.filter(p => p.severity === 'todo').length, fix: ps.filter(p => p.severity !== 'todo').length })
      }))
      .catch(() => undefined)
    return () => { on = false }
  }, [d.id, d.isValid, d.updatedAt])
  if (d.isValid) return <span className="dz-valid">{'\u2714 Valid'}</span>
  if (n && n.fix === 0) return <span className="dz-todo">{`\u25CB ${n.todo} to do`}</span>
  return <span className="dz-invalid">{n ? `\u2716 ${n.fix} to fix` : '\u25CB Not finished'}</span>
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

export default function DesignerListPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<DefinitionSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [newOpen, setNewOpen] = useState(false)
  const [toDelete, setToDelete] = useState<DefinitionSummary | null>(null)
  const [message, setMessage] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const starter = useTableStarter()

  const load = useCallback(() => {
    setError(null)
    setItems(null)
    designerApi.list().then(setItems).catch(e => setError(e instanceof Error ? e.message : 'Could not load games.'))
  }, [])
  useEffect(load, [load])

  const all = items ?? []
  const mine = all.filter(i => !i.isExample && i.myRole === 'owner')
  const shared = all.filter(i => !i.isExample && (i.myRole === 'editor' || i.myRole === 'tester'))
  const publicGames = all.filter(i => !i.isExample && i.myRole !== 'owner' && i.myRole !== 'editor' && i.myRole !== 'tester')
  const examples = all.filter(i => i.isExample)
  const byId = new Map(all.map(i => [i.id, i]))
  // Games with the same name get 2, 3… so they can be told apart (stable: by id).
  const shownName = new Map<string, string>()
  const seen = new Map<string, number>()
  for (const d of [...all].sort((a, b) => a.id.localeCompare(b.id))) {
    const key = (d.name || 'Untitled game').trim().toLowerCase()
    const n = (seen.get(key) ?? 0) + 1
    seen.set(key, n)
    shownName.set(d.id, n > 1 ? `${d.name || 'Untitled game'} ${n}` : d.name || 'Untitled game')
  }

  async function play(d: DefinitionSummary): Promise<void> {
    setBusyId(d.id)
    setActionError(null)
    try {
      await starter.begin(d)
    } catch (e) {
      setActionError(e instanceof Error ? `${d.name}: ${e.message}` : 'Could not start a room.')
    } finally { setBusyId(null) }
  }

  async function makeExpansion(d: DefinitionSummary): Promise<void> {
    setBusyId(d.id)
    setActionError(null)
    try {
      const r = await designerApi.makeExpansion(d)
      navigate(`/designer/${r.id}#options`)
    } catch (e) {
      setActionError(e instanceof Error ? `${d.name}: ${e.message}` : 'Could not make an add-on.')
    } finally { setBusyId(null) }
  }

  async function copy(d: DefinitionSummary): Promise<void> {
    setBusyId(d.id)
    try {
      const r = await designerApi.create({ templateId: d.id })
      navigate(`/designer/${r.id}`)
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not make a copy.')
    } finally { setBusyId(null) }
  }

  async function confirmDelete(): Promise<void> {
    const d = toDelete
    if (!d) return
    try {
      await designerApi.remove(d.id)
      setItems(list => (list ?? []).filter(x => x.id !== d.id))
      setToDelete(null)
      setMessage(`Deleted ${d.name}`)
      requestAnimationFrame(() => headingRef.current?.focus())
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not delete this game.')
      setToDelete(null)
    }
  }

  /** Section 16.3: expansions are listed under their base game when both are in the same group. */
  function group(list: DefinitionSummary[]) {
    const inList = new Set(list.map(i => i.id))
    const kids = new Map<string, DefinitionSummary[]>()
    for (const d of list) if (d.extends && inList.has(d.extends)) kids.set(d.extends, [...(kids.get(d.extends) ?? []), d])
    const roots = list.filter(d => !(d.extends && inList.has(d.extends)))
    return roots.map(d => card(d, kids.get(d.id) ?? []))
  }

  function card(d: DefinitionSummary, expansions: DefinitionSummary[] = []) {
    const baseName = d.extends ? byId.get(d.extends)?.name : undefined
    const mayCopy = (d.isExample || d.allowCopy || d.myRole === 'owner') && !d.extends
    return (
      <li key={d.id} className="dz-def-card">
        <div className="dz-def-body">
          <h3 className="dz-def-name">{shownName.get(d.id)}</h3>
          <p className="dz-def-meta">
            <span className="dz-badges">{gameBadges(d).map(b => <span key={b} className="dz-tag">{b}</span>)}{d.extends && <span className="dz-tag">Add-on{baseName ? ` of ${baseName}` : ''}</span>}</span>
            {ownerLabel(d) && <> <span className="dz-def-owner">{ownerLabel(d)}</span></>}
          </p>
          {d.description && <p className="dz-def-desc">{d.description}</p>}
          <p className="dz-def-meta">
            {d.minPlayers}{'\u2013'}{d.maxPlayers} players
            {' \u00b7 '}
            <Standing d={d} />
            {d.updatedAt && <> {' \u00b7 '} <span className="dz-date">{formatDate(d.updatedAt)}</span></>}
          </p>
        </div>
        <div className="dz-def-actions">
          <Link to={`/designer/${d.id}`} className="btn btn-secondary btn-sm dz-tap">{canEdit(d) ? 'Edit' : 'View'}</Link>
          {canEdit(d) && !d.extends && d.studio && <Link to={`/designer/${d.id}/studio`} className="btn btn-secondary btn-sm dz-tap">Open in Studio</Link>}
          <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={!d.isValid || busyId === d.id}
            title={d.isValid ? (d.extends ? 'Play with its base game' : undefined) : 'Fix problems first'} onClick={() => void play(d)}>Play</button>
          {mayCopy && <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={busyId === d.id} onClick={() => void makeExpansion(d)}>Make an add-on<span className="sr-only"> of {d.name}</span></button>}
          {(d.isExample || d.allowCopy) && !d.isMine && <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={busyId === d.id} onClick={() => void copy(d)}>Make a copy</button>}
          {!d.isExample && d.myRole === 'owner' && <button type="button" className="btn btn-danger btn-sm dz-tap" onClick={() => setToDelete(d)}>Delete</button>}
        </div>
        {expansions.length > 0 && (
          <div className="dz-def-expansions">
            <h4 className="dz-subhead">Add-ons ({expansions.length})</h4>
            <ul className="dz-defs dz-defs-nested" aria-label={`Add-ons of ${d.name}`}>{expansions.map(x => card(x))}</ul>
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="dz-page">
      <p className="sr-only" role="status" aria-live="polite">{message}</p>
      <div className="dz-list-head">
        <h1 className="dz-page-title" ref={headingRef} tabIndex={-1}>Game designer</h1>
        <button type="button" className="btn btn-primary dz-tap" onClick={() => setNewOpen(true)}>New game</button>
      </div>

      {error && (
        <div className="info-box info-error" role="alert">
          <b>Could not load your games.</b> {error}{' '}
          <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={load}>Retry</button>
        </div>
      )}
      {actionError && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {actionError}</p>}

      {items === null && !error && (
        <ul className="dz-defs" aria-busy="true" aria-label="Loading games">
          {[0, 1, 2].map(i => <li key={i} className="dz-def-card dz-skeleton" />)}
        </ul>
      )}

      {items !== null && (
        <>
          <section aria-labelledby="dz-mine">
            <h2 className="dz-section-title" id="dz-mine">My games</h2>
            {mine.length === 0 ? (
              <div className="dz-empty">
                <p>No games</p>
                <button type="button" className="btn btn-primary btn-sm dz-tap" onClick={() => setNewOpen(true)}>New game</button>
              </div>
            ) : <ul className="dz-defs">{group(mine)}</ul>}
          </section>
          {shared.length > 0 && (
            <section aria-labelledby="dz-shared">
              <h2 className="dz-section-title" id="dz-shared">Shared with me</h2>
              <ul className="dz-defs">{group(shared)}</ul>
            </section>
          )}
          {publicGames.length > 0 && (
            <section aria-labelledby="dz-public">
              <h2 className="dz-section-title" id="dz-public">Public games</h2>
              <ul className="dz-defs">{group(publicGames)}</ul>
            </section>
          )}
          <section aria-labelledby="dz-examples">
            <h2 className="dz-section-title" id="dz-examples">Examples</h2>
            {examples.length === 0 ? <p className="dz-hint">No examples</p> : <ul className="dz-defs">{group(examples)}</ul>}
          </section>
        </>
      )}

      {starter.dialog}
      {newOpen && <NewGameDialog examples={examples} onClose={() => setNewOpen(false)} onCreated={(id, isBlank) => navigate(`/designer/${id}${isBlank ? '/studio' : ''}`)} />}

      {toDelete && (
        <Dialog title={`Delete ${toDelete.name}?`} onClose={() => setToDelete(null)} initialFocusSelector="[data-initial]">
          <div className="dz-actions">
            <button type="button" data-initial className="btn btn-secondary dz-tap" onClick={() => setToDelete(null)}>Cancel</button>
            <button type="button" className="btn btn-danger dz-tap" onClick={() => void confirmDelete()}>Delete game</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

function NewGameDialog({ examples, onClose, onCreated }: { examples: DefinitionSummary[]; onClose: () => void; onCreated: (id: string, blank: boolean) => void }) {
  const [template, setTemplate] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  // Players: asked here, changed later on the Game page. Only for a blank game (a copy keeps the players it has).
  const [min, setMin] = useState(2)
  const [max, setMax] = useState(4)
  const bad = !template && (min < 1 || max < min)
  useNoWheelNumbers()

  async function create(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    try {
      const body: { name?: string; templateId?: string } = {}
      if (name.trim()) body.name = name.trim()
      if (template) body.templateId = template
      const r = await designerApi.create(body)
      if (!template && (min !== 2 || max !== 4)) {
        const d = await designerApi.get(r.id)
        await designerApi.save(r.id, { ...d.content, meta: { ...d.content.meta, minPlayers: min, maxPlayers: max } }, d.revision)
      }
      onCreated(r.id, !template)
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Could not create the game.')
      setBusy(false)
    }
  }

  return (
    <Dialog title="New game" onClose={onClose}>
      <form onSubmit={e => void create(e)}>
        <div className="dz-field">
          <label className="dz-label" htmlFor="dz-new-name">Name</label>
          <input id="dz-new-name" type="text" value={name} onChange={e => setName(e.target.value)} autoComplete="off" autoFocus />
        </div>
        <div className="dz-field">
          <label className="dz-label" htmlFor="dz-new-from">Start from</label>
          <select id="dz-new-from" value={template} onChange={e => setTemplate(e.target.value)}>
            <option value="">Blank</option>
            <optgroup label="A copy of">
              {examples.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
            </optgroup>
          </select>
        </div>
        {!template && (
          <div className="dz-field">
            <span className="dz-label" id="dz-new-players">Players</span>
            {/* Enter in a number box is not "Create": the other number may still be to type. */}
            <span role="group" aria-labelledby="dz-new-players" style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }}>
              <input type="number" min={1} max={8} value={min} aria-label="Fewest players" style={{ width: '5em' }} onChange={e => setMin(Math.trunc(Number(e.target.value)) || 0)} />
              {'\u2013'}
              <input type="number" min={1} max={8} value={max} aria-label="Most players" style={{ width: '5em' }} onChange={e => setMax(Math.trunc(Number(e.target.value)) || 0)} />
            </span>
          </div>
        )}
        {err && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {err}</p>}
        <div className="dz-actions">
          <button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary dz-tap" disabled={busy || bad}>{busy ? 'Creating\u2026' : 'Create'}</button>
        </div>
      </form>
    </Dialog>
  )
}
