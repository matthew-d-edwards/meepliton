import { useCallback, useEffect, useRef, useState } from 'react'
import { Avatar } from '@meepliton/ui'
import type { DefinitionMember, DefinitionVisibility } from '../../../engine/types'
import { ApiError, designerApi } from '../api'
import { Dialog, InfoButton } from '../ui'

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
    ? 'Fix problems first.'
    : dirty ? 'Save first.' : ''

  async function apply(nextVisibility: DefinitionVisibility, nextCopy: boolean): Promise<void> {
    setBusy(true)
    setStatusFailed(false)
    const prevVisibility = visibility
    const prevCopy = allowCopy
    onChanged(nextVisibility, nextCopy)
    try {
      await designerApi.setSharing(definitionId, { visibility: nextVisibility, allowCopy: nextCopy })
      setStatus('Saved')
      announce('Saved')
    } catch (e) {
      onChanged(prevVisibility, prevCopy)
      setStatusFailed(true)
      const msg = `Not saved. ${e instanceof Error ? e.message : ''}`.trim()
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
      setPeopleStatus(`${m.displayName} added`)
    } catch (ex) {
      setAddError(ex instanceof ApiError && ex.status === 404
        ? 'No account uses that email address.'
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
      setPeopleStatus(`${m.displayName} removed`)
    } catch (ex) {
      setPeopleStatus(`Could not remove ${m.displayName}. ${ex instanceof Error ? ex.message : ''}`.trim())
    } finally { setToRemove(null) }
  }

  const locked = !isOwner || busy

  return (
    <div className="dz-form dz-sharing">
      <section className="dz-share-section" aria-labelledby="dz-share-who">
        <h2 className="dz-section-title" id="dz-share-who">Visibility<InfoButton label="About visibility" text="Private: only you and the people you add can see and play it. Public: anyone with an account can find it in the lobby and play it." /></h2>
        {!isOwner && <p className="dz-hint">Owner only</p>}
        <fieldset className="dz-fieldset" disabled={locked}>
          <legend className="sr-only">Visibility</legend>
          <label className="dz-radio dz-radio-block">
            <input type="radio" name="dz-visibility" checked={visibility === 'private'} onChange={() => void apply('private', allowCopy)} />
            <span><b>Private</b></span>
          </label>
          <label className="dz-radio dz-radio-block">
            <input type="radio" name="dz-visibility" checked={visibility === 'public'} aria-describedby="dz-public-block"
              disabled={visibility !== 'public' && publicBlocked} onChange={() => void apply('public', allowCopy)} />
            <span><b>Public</b></span>
          </label>
          <p className="dz-hint" id="dz-public-block">{visibility !== 'public' && publicBlocked ? blockReason : ''}</p>
        </fieldset>
        <label className="dz-check">
          <input type="checkbox" checked={allowCopy} disabled={locked} onChange={e => void apply(visibility, e.target.checked)} />
          Allow copies
        </label>
        <p className={statusFailed ? 'dz-diag dz-diag-error' : 'dz-hint'} role="status" aria-live="polite">
          {statusFailed && status ? <span aria-hidden="true">{'\u2716'} </span> : null}{status}
        </p>
      </section>

      <section className="dz-share-section" aria-labelledby="dz-share-people">
        <h2 className="dz-section-title" id="dz-share-people">People<InfoButton label="About people and roles" text="People you add can see this game even while it is private. Owner: everything. Editor: sees, plays and changes the game. Tester: sees and plays. Anyone else: plays only when it is public." /></h2>
        {membersError && (
          <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {membersError}{' '}
            <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={loadMembers}>Retry</button></p>
        )}
        {members === null && !membersError && <p className="dz-hint" aria-busy="true">Loading{'\u2026'}</p>}
        {members !== null && members.length === 0 && <p className="dz-hint">No one added</p>}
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
              <label className="dz-label" htmlFor="dz-member-email">Email</label>
              <input id="dz-member-email" ref={emailRef} type="email" value={email} autoComplete="off"
                aria-invalid={addError ? true : undefined} aria-describedby={addError ? 'dz-member-error' : undefined}
                onChange={e => setEmail(e.target.value)} />
            </div>
            <div className="dz-field">
              <label className="dz-label" htmlFor="dz-member-role">Role</label>
              <select id="dz-member-role" value={newRole} onChange={e => setNewRole(e.target.value as NewRole)}>
                <option value="editor">Editor</option>
                <option value="tester">Tester</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary dz-tap" disabled={adding}>{adding ? 'Adding\u2026' : 'Add member'}</button>
            {addError && <p className="dz-diag dz-diag-error dz-add-error" id="dz-member-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {addError}</p>}
          </form>
        )}
      </section>

      {toRemove && (
        <Dialog title={`Remove ${toRemove.displayName}?`} onClose={() => setToRemove(null)} initialFocusSelector="[data-initial]">
          <div className="dz-actions">
            <button type="button" data-initial className="btn btn-secondary dz-tap" onClick={() => setToRemove(null)}>Cancel</button>
            <button type="button" className="btn btn-danger dz-tap" onClick={() => void confirmRemove()}>Remove</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
