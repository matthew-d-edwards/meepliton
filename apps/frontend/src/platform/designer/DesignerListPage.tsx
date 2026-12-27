import { useNoWheelNumbers } from './noWheelNumbers'
import { assetUrl } from '../../games/custom/images'
import { HeldSelect } from './HeldSelect'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { DefinitionSummary, DefinitionVisibility } from '../../engine/types'
import { designerApi } from './api'
import { gameBadges, ownerLabel } from './badges'
import { useTableStarter } from './TableSetup'
import { whenNotBusy } from './useDefinitionEditor'
import { Dialog } from './ui'
import { problems } from './studio/model/problems'
import { objectName, type Def } from './studio/model/objects'
import './designer.css'

/** Studio opens the games made in it. */
const opens = (d: DefinitionSummary): boolean => !d.isExample && !d.extends && !!d.studio

/** A card's standing: ready to play, or in a few words what stands in the way. */
function Standing({ d }: { d: DefinitionSummary }) {
  const [what, setWhat] = useState('Not finished')
  useEffect(() => {
    if (d.isValid || !opens(d)) return undefined
    let on = true
    void designerApi.get(d.id)
      .then(det => whenNotBusy(() => designerApi.validate(det.content)).then(r => {
        const def = det.content as unknown as Def
        const at = problems(def, r.diagnostics).find(p => p.severity === 'error')?.at
        if (on) setWhat(!def.actions.length ? 'Nobody can move' : at ? `Check ${objectName(def, at.object)}` : 'Not finished')
      }))
      .catch(() => undefined)
    return () => { on = false }
  }, [d.id, d.isValid, d.updatedAt])
  if (d.isValid) return <span className="dz-valid">{'\u2714 Ready to play'}</span>
  return <span className="dz-todo">{`\u25CB ${what}`}</span>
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

  /** Who can play it and whether they may copy it: the owner's choice, saved as it is made. */
  async function share(d: DefinitionSummary, visibility: DefinitionVisibility, allowCopy: boolean): Promise<void> {
    setActionError(null)
    try {
      await designerApi.setSharing(d.id, { visibility, allowCopy })
      setItems(list => (list ?? []).map(x => (x.id === d.id ? { ...x, visibility, allowCopy } : x)))
      setMessage(`${d.name} is ${visibility}`)
    } catch (e) {
      setActionError(e instanceof Error ? `${d.name}: ${e.message}` : 'Could not change who can play.')
    }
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

  function card(d: DefinitionSummary) {
    return (
      <li key={d.id} className="dz-def-card">
        {d.cover && <img className="dz-def-cover" src={assetUrl(d.cover)} alt="" loading="lazy" />}
        <div className="dz-def-body">
          <h3 className="dz-def-name">{shownName.get(d.id)}</h3>
          <p className="dz-def-meta">
            <span className="dz-badges">{gameBadges(d).filter(b => d.myRole !== 'owner' || (b !== 'Private' && b !== 'Public')).map(b => <span key={b} className="dz-tag">{b}</span>)}</span>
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
          {opens(d) && <Link to={`/designer/${d.id}`} className="btn btn-secondary btn-sm dz-tap">{d.myRole === 'owner' || d.myRole === 'editor' ? 'Edit' : 'View'}<span className="sr-only"> {d.name}</span></Link>}
          <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={!d.isValid || busyId === d.id}
            title={d.isValid ? undefined : 'Not finished'} onClick={() => void play(d)}>Play<span className="sr-only"> {d.name}</span></button>
          {opens(d) && d.allowCopy && !d.isMine && <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={busyId === d.id} onClick={() => void copy(d)}>Make a copy<span className="sr-only"> of {d.name}</span></button>}
          {opens(d) && d.myRole === 'owner' && (
            <>
              <HeldSelect className="dz-tap" style={{ width: 'auto' }} aria-label={`Who can play ${d.name}`} value={d.visibility} onPick={v => void share(d, v as DefinitionVisibility, d.allowCopy)}>
                <option value="private">Private</option>
                <option value="public">Public</option>
              </HeldSelect>
              {d.visibility === 'public' && <label className="dz-check"><input type="checkbox" checked={d.allowCopy} onChange={e => void share(d, d.visibility, e.target.checked)} />can be copied<span className="sr-only">: {d.name}</span></label>}
            </>
          )}
          {!d.isExample && d.myRole === 'owner' && <button type="button" className="btn btn-danger btn-sm dz-tap" onClick={() => setToDelete(d)}>Delete<span className="sr-only"> {d.name}</span></button>}
        </div>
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
            ) : <ul className="dz-defs">{mine.map(card)}</ul>}
          </section>
          {shared.length > 0 && (
            <section aria-labelledby="dz-shared">
              <h2 className="dz-section-title" id="dz-shared">Shared with me</h2>
              <ul className="dz-defs">{shared.map(card)}</ul>
            </section>
          )}
          {publicGames.length > 0 && (
            <section aria-labelledby="dz-public">
              <h2 className="dz-section-title" id="dz-public">Public games</h2>
              <ul className="dz-defs">{publicGames.map(card)}</ul>
            </section>
          )}
          <section aria-labelledby="dz-examples">
            <h2 className="dz-section-title" id="dz-examples">Examples</h2>
            {examples.length === 0 ? <p className="dz-hint">No examples</p> : <ul className="dz-defs">{examples.map(card)}</ul>}
          </section>
        </>
      )}

      {starter.dialog}
      {newOpen && <NewGameDialog onClose={() => setNewOpen(false)} onCreated={id => navigate(`/designer/${id}`)} />}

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

function NewGameDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  // Players: asked here, changed later on the Game object.
  const [min, setMin] = useState(2)
  const [max, setMax] = useState(4)
  const bad = min < 1 || max < min
  useNoWheelNumbers()

  async function create(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    try {
      const r = await designerApi.create(name.trim() ? { name: name.trim() } : {})
      if (min !== 2 || max !== 4) {
        const d = await designerApi.get(r.id)
        await designerApi.save(r.id, { ...d.content, meta: { ...d.content.meta, minPlayers: min, maxPlayers: max } }, d.revision)
      }
      onCreated(r.id)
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
            <span className="dz-label" id="dz-new-players">Players</span>
            {/* Enter in a number box is not "Create": the other number may still be to type. */}
            <span role="group" aria-labelledby="dz-new-players" style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }}>
              <input type="number" min={1} max={8} value={min} aria-label="Fewest players" style={{ width: '5em' }} onChange={e => setMin(Math.trunc(Number(e.target.value)) || 0)} />
              {'\u2013'}
              <input type="number" min={1} max={8} value={max} aria-label="Most players" style={{ width: '5em' }} onChange={e => setMax(Math.trunc(Number(e.target.value)) || 0)} />
            </span>
        </div>
        {err && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {err}</p>}
        <div className="dz-actions">
          <button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary dz-tap" disabled={busy || bad}>{busy ? 'Creating\u2026' : 'Create'}</button>
        </div>
      </form>
    </Dialog>
  )
}
