import { useCallback, useEffect, useRef, useState } from 'react'
import { Avatar } from '@meepliton/ui'
import type { DefinitionMember, DefinitionVisibility } from '../../../engine/types'
import { ApiError, designerApi } from '../api'
import { Dialog } from '../ui'

interface Props {
  definitionId: string
  role: 'owner' | 'editor'
  visibility: DefinitionVisibility
  allowCopy: boolean
  onChanged: (visibility: DefinitionVisibility, allowCopy: boolean) => void
  dirty: boolean
  errorCount: number
  announce: (msg: string) => void
}

type NewRole = 'editor' | 'tester'

const ROLE_TEXT: Record<'editor' | 'tester', string> = { editor: 'Editor', tester: 'Tester' }

export function SharingTab({ definitionId, role, visibility, allowCopy, onChanged, dirty, errorCount, announce }: Props) {
  const isOwner = role === 'owner'
  const [status, setStatus] = useState('')
  const [statusFailed, setStatusFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  const [members, setMembers] = useState<DefinitionMember[] | null>(null)
  const [membersError, setMembersError] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [newRole, setNewRole] = useState<NewRole>('tester')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [toRemove, setToRemove] = useState<DefinitionMember | null>(null)
  const [peopleStatus, setPeopleStatus] = useState('')
  const emailRef = useRef<HTMLInputElement>(null)

  const loadMembers = useCallback(() => {
    setMembersError(null)
    designerApi.listMembers(definitionId).then(setMembers)
      .catch(e => setMembersError(e instanceof Error ? e.message : 'Could not load the list of people.'))
  }, [definitionId])
  useEffect(loadMembers, [loadMembers])

  const publicBlocked = errorCount > 0 || dirty
  const blockReason = errorCount > 0
    ? 'Fix the problems in this game before making it public.'
    : dirty ? 'Save your changes before making this game public.' : ''

  async function apply(nextVisibility: DefinitionVisibility, nextCopy: boolean): Promise<void> {
    setBusy(true)
    setStatusFailed(false)
    const prevVisibility = visibility
    const prevCopy = allowCopy
    onChanged(nextVisibility, nextCopy)
    try {
      await designerApi.setSharing(definitionId, { visibility: nextVisibility, allowCopy: nextCopy })
      setStatus('Sharing settings saved.')
      announce('Sharing settings saved.')
    } catch (e) {
      onChanged(prevVisibility, prevCopy)
      setStatusFailed(true)
      const msg = `Sharing settings were not saved. ${e instanceof Error ? e.message : ''}`.trim()
      setStatus(msg)
      announce(msg)
    } finally { setBusy(false) }
  }

  async function addMember(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    const address = email.trim()
    if (!address) { setAddError('Enter an email address.'); emailRef.current?.focus(); return }
    setAdding(true)
    setAddError(null)
    try {
      const m = await designerApi.addMember(definitionId, { email: address, role: newRole })
      setMembers(list => [...(list ?? []).filter(x => x.userId !== m.userId), m])
      setEmail('')
      setPeopleStatus(`${m.displayName} added as ${ROLE_TEXT[m.role].toLowerCase()}.`)
    } catch (ex) {
      setAddError(ex instanceof ApiError && ex.status === 404
        ? 'No account uses that email address. Ask them to sign up to Meepliton first, then add them.'
        : ex instanceof Error ? ex.message : 'Could not add that person.')
      emailRef.current?.focus()
    } finally { setAdding(false) }
  }

  async function confirmRemove(): Promise<void> {
    const m = toRemove
    if (!m) return
    try {
      await designerApi.removeMember(definitionId, m.userId)
      setMembers(list => (list ?? []).filter(x => x.userId !== m.userId))
      setPeopleStatus(`${m.displayName} removed.`)
    } catch (ex) {
      setPeopleStatus(`Could not remove ${m.displayName}. ${ex instanceof Error ? ex.message : ''}`.trim())
    } finally { setToRemove(null) }
  }

  const locked = !isOwner || busy

  return (
    <div className="dz-form dz-sharing">
      <section className="dz-share-section" aria-labelledby="dz-share-who">
        <h2 className="dz-section-title" id="dz-share-who">Who can see and play this game</h2>
        {!isOwner && <p className="dz-hint">Only the owner can change these settings.</p>}
        <fieldset className="dz-fieldset" disabled={locked}>
          <legend className="dz-label">Visibility</legend>
          <label className="dz-radio dz-radio-block">
            <input type="radio" name="dz-visibility" checked={visibility === 'private'} onChange={() => void apply('private', allowCopy)} />
            <span><b>Private</b><span className="dz-radio-note">Only you and the people you add below can see and play it.</span></span>
          </label>
          <label className="dz-radio dz-radio-block">
            <input type="radio" name="dz-visibility" checked={visibility === 'public'} aria-describedby="dz-public-block"
              disabled={visibility !== 'public' && publicBlocked} onChange={() => void apply('public', allowCopy)} />
            <span><b>Public</b><span className="dz-radio-note">Anyone with an account can find it in the lobby and play it.</span></span>
          </label>
          <p className="dz-hint" id="dz-public-block">{visibility !== 'public' && publicBlocked ? blockReason : ''}</p>
        </fieldset>
        <label className="dz-check">
          <input type="checkbox" checked={allowCopy} disabled={locked} onChange={e => void apply(visibility, e.target.checked)} />
          Let other people make their own copy
        </label>
        <p className={statusFailed ? 'dz-diag dz-diag-error' : 'dz-hint'} role="status" aria-live="polite">
          {statusFailed && status ? <span aria-hidden="true">{'\u2716'} </span> : null}{status}
        </p>
      </section>

      <section className="dz-share-section" aria-labelledby="dz-share-people">
        <h2 className="dz-section-title" id="dz-share-people">People</h2>
        <p className="dz-hint">People you add can see this game even while it is private.</p>
        {membersError && (
          <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {membersError}{' '}
            <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={loadMembers}>Retry</button></p>
        )}
        {members === null && !membersError && <p className="dz-hint" aria-busy="true">Loading people{'\u2026'}</p>}
        {members !== null && members.length === 0 && <p className="dz-hint">You have not added anyone yet.</p>}
        {members !== null && members.length > 0 && (
          <ul className="dz-members" aria-label="People with access">
            {members.map(m => (
              <li key={m.userId} className="dz-member">
                <Avatar url={m.avatarUrl} displayName={m.displayName} size="sm" />
                <span className="dz-member-name">{m.displayName}</span>
                <span className="dz-member-role">{ROLE_TEXT[m.role]}</span>
                {isOwner && (
                  <button type="button" className="btn btn-secondary btn-sm dz-tap" aria-label={`Remove ${m.displayName}`} onClick={() => setToRemove(m)}>Remove</button>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="sr-only" role="status" aria-live="polite">{peopleStatus}</p>
        {peopleStatus && <p className="dz-hint" aria-hidden="true">{peopleStatus}</p>}

        {isOwner && (
          <form className="dz-add-member" onSubmit={e => void addMember(e)} noValidate>
            <div className="dz-field">
              <label className="dz-label" htmlFor="dz-member-email">Email address</label>
              <input id="dz-member-email" ref={emailRef} type="email" value={email} autoComplete="off"
                aria-invalid={addError ? true : undefined} aria-describedby={addError ? 'dz-member-error' : undefined}
                onChange={e => setEmail(e.target.value)} />
            </div>
            <div className="dz-field">
              <label className="dz-label" htmlFor="dz-member-role">Role</label>
              <select id="dz-member-role" value={newRole} onChange={e => setNewRole(e.target.value as NewRole)}>
                <option value="editor">Editor {'\u2014'} can change the game</option>
                <option value="tester">Tester {'\u2014'} can play it</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary dz-tap" disabled={adding}>{adding ? 'Adding\u2026' : 'Add person'}</button>
            {addError && <p className="dz-diag dz-diag-error dz-add-error" id="dz-member-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {addError}</p>}
          </form>
        )}
      </section>

      <section className="dz-share-section" aria-labelledby="dz-share-roles">
        <h2 className="dz-section-title" id="dz-share-roles">What each role can do</h2>
        <div className="dz-table-wrap">
          <table className="dz-roles-table">
            <thead>
              <tr><th scope="col">Role</th><th scope="col">See and play</th><th scope="col">Change the game</th><th scope="col">Share and delete</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">Owner</th><td>Yes</td><td>Yes</td><td>Yes</td></tr>
              <tr><th scope="row">Editor</th><td>Yes</td><td>Yes</td><td>No</td></tr>
              <tr><th scope="row">Tester</th><td>Yes</td><td>No</td><td>No</td></tr>
              <tr><th scope="row">Anyone else</th><td>Only when public</td><td>No</td><td>No</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      {toRemove && (
        <Dialog title={`Remove ${toRemove.displayName}?`} onClose={() => setToRemove(null)} initialFocusSelector="[data-initial]">
          <p>They will no longer be able to see this game unless it is public.</p>
          <div className="dz-actions">
            <button type="button" data-initial className="btn btn-secondary dz-tap" onClick={() => setToRemove(null)}>Cancel</button>
            <button type="button" className="btn btn-danger dz-tap" onClick={() => void confirmRemove()}>Remove</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
