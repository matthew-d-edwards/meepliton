import { useCallback, useEffect, useRef, useState } from 'react'
import {
  EXPIRY_OPTIONS,
  MAX_TOKENS,
  NAME_MAX,
  buildSnippet,
  formatExpiry,
  formatLastUsed,
  mcpUrl,
  nextRadioIndex,
  type CreatedToken,
  type ExpiryDays,
  type TokenRow,
} from './tokens'

type ListState = 'loading' | 'error' | 'ready'

async function readMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string }
    if (body.message) return body.message
  } catch {
    // fall through
  }
  return fallback
}

export default function AiAssistants() {
  const [listState, setListState] = useState<ListState>('loading')
  const [tokens, setTokens] = useState<TokenRow[]>([])
  const [status, setStatus] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [days, setDays] = useState<ExpiryDays>(90)
  const [creating, setCreating] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  // The secret lives only in this state while the one-time panel is open.
  const [created, setCreated] = useState<CreatedToken | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [listError, setListError] = useState<string | null>(null)

  const newBtnRef = useRef<HTMLButtonElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const radioRefs = useRef<(HTMLButtonElement | null)[]>([])
  const confirmBtnRef = useRef<HTMLButtonElement>(null)
  const revokeBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  const load = useCallback(() => {
    setListState('loading')
    fetch('/api/auth/me/tokens', { credentials: 'include' })
      .then(async r => {
        if (!r.ok) {
          setListState('error')
          return
        }
        setTokens((await r.json()) as TokenRow[])
        setListState('ready')
      })
      .catch(() => setListState('error'))
  }, [])

  useEffect(load, [load])

  // Where the server says it is reached, when that is not this site's own address.
  const [publicUrl, setPublicUrl] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/auth/me/tokens/info', { credentials: 'include' })
      .then(async r => { if (r.ok) setPublicUrl(((await r.json()) as { mcpUrl: string | null }).mcpUrl) })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (formOpen) nameRef.current?.focus()
  }, [formOpen])

  const hadPanel = useRef(false)
  useEffect(() => {
    if (created) {
      hadPanel.current = true
      panelRef.current?.focus()
    } else if (hadPanel.current) {
      hadPanel.current = false
      newBtnRef.current?.focus()
    }
  }, [created])

  useEffect(() => {
    if (confirmId) confirmBtnRef.current?.focus()
  }, [confirmId])

  const atMax = tokens.length >= MAX_TOKENS

  function closeForm() {
    setFormOpen(false)
    setFormError(null)
    setName('')
    setDays(90)
    // The button is not there again until the form has gone.
    setTimeout(() => newBtnRef.current?.focus())
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (trimmed.length === 0) {
      setFormError('Enter a name.')
      nameRef.current?.focus()
      return
    }
    setCreating(true)
    setFormError(null)
    try {
      const res = await fetch('/api/auth/me/tokens', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed, expiresInDays: days }),
      })
      if (res.status === 201) {
        const data = (await res.json()) as CreatedToken
        setCreated(data)
        setFormOpen(false)
        setName('')
        setDays(90)
        setStatus('Token created. It is shown once.')
        load()
      } else if (res.status === 409) {
        setFormError(await readMessage(res, `Limit reached: ${MAX_TOKENS} tokens.`))
      } else {
        setFormError(await readMessage(res, "Couldn't create the token."))
      }
    } catch {
      setFormError('Network error.')
    } finally {
      setCreating(false)
    }
  }

  function closePanel() {
    setCreated(null)
    setStatus('Token hidden.')
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text)
      setStatus(`${label} copied.`)
    } catch {
      setStatus('Copy failed. Select the text instead.')
    }
  }

  async function handleRevoke(t: TokenRow) {
    setListError(null)
    try {
      const res = await fetch(`/api/auth/me/tokens/${encodeURIComponent(t.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      if (res.status === 204 || res.status === 404) {
        setConfirmId(null)
        setTokens(prev => prev.filter(x => x.id !== t.id))
        setStatus(`${t.name} revoked.`)
        newBtnRef.current?.focus()
      } else {
        setListError("Couldn't revoke. Try again.")
      }
    } catch {
      setListError('Network error.')
    }
  }

  function onRadioKey(e: React.KeyboardEvent, index: number) {
    const next = nextRadioIndex(e.key, index, EXPIRY_OPTIONS.length)
    if (next === null) return
    e.preventDefault()
    setDays(EXPIRY_OPTIONS[next])
    radioRefs.current[next]?.focus()
  }

  const url = publicUrl ?? mcpUrl(window.location.origin)

  return (
    <section aria-labelledby="ai-title">
      <h2 id="ai-title" className="account-section-title">AI assistants</h2>
      <div className="account-card">
        <p className="ai-status" role="status" aria-live="polite">{status}</p>

        {created && (
          <div
            ref={panelRef}
            tabIndex={-1}
            role="group"
            aria-label="New token, shown once"
            className="ai-panel"
          >
            <div className="ai-panel-head">
              <span className="ai-once">Shown once</span>
              <span className="ai-panel-name">{created.name}</span>
            </div>
            <code className="ai-secret" data-testid="ai-secret">{created.token}</code>
            <div className="ai-row-actions">
              <button type="button" className="btn btn-primary" onClick={() => copy(created.token, 'Token')}>
                Copy token
              </button>
            </div>
            <div className="ai-url-row">
              <code className="ai-url">{url}</code>
              <button type="button" className="btn btn-secondary" onClick={() => copy(url, 'URL')}>
                Copy URL
              </button>
            </div>
            <pre className="ai-snippet" tabIndex={0} aria-label="MCP client config">
              {buildSnippet(url, created.token)}
            </pre>
            <div className="ai-row-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => copy(buildSnippet(url, created.token), 'Config')}
              >
                Copy config
              </button>
              <button type="button" className="btn btn-secondary" onClick={closePanel}>
                Done
              </button>
            </div>
          </div>
        )}

        {listState === 'loading' && (
          <div className="account-loading">
            <span className="account-spinner" aria-hidden="true" />
            Loading…
          </div>
        )}
        {listState === 'error' && (
          <div>
            <p className="account-error" role="alert">Couldn't load tokens.</p>
            <button className="btn btn-secondary" onClick={load}>Retry</button>
          </div>
        )}

        {listState === 'ready' && tokens.length > 0 && (
          <ul className="ai-list" aria-label="Active tokens">
            {tokens.map(t => (
              <li key={t.id} className="ai-item">
                <div className="ai-item-main">
                  <span className="ai-item-name">{t.name}</span>
                  <span className="ai-item-meta">
                    <code>{t.prefix}…</code>
                    <span>{formatExpiry(t.expiresAt)}</span>
                    <span>{formatLastUsed(t.lastUsedAt)}</span>
                  </span>
                </div>
                {confirmId === t.id ? (
                  <div className="ai-confirm" role="group" aria-label={`Revoke ${t.name}?`}>
                    <button
                      ref={confirmBtnRef}
                      type="button"
                      className="btn btn-danger"
                      onClick={() => handleRevoke(t)}
                    >
                      Revoke {t.name}?
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        setConfirmId(null)
                        setTimeout(() => revokeBtnRefs.current[t.id]?.focus())
                      }}
                    >
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    ref={el => {
                      revokeBtnRefs.current[t.id] = el
                    }}
                    type="button"
                    className="btn btn-secondary"
                    aria-label={`Revoke ${t.name}`}
                    onClick={() => setConfirmId(t.id)}
                  >
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {listError && <p className="account-error" role="alert">{listError}</p>}

        {listState === 'ready' && !formOpen && (
          <div className="account-form-actions">
            <button
              ref={newBtnRef}
              type="button"
              className="btn btn-primary"
              disabled={atMax || created !== null}
              onClick={() => setFormOpen(true)}
            >
              New token
            </button>
            {atMax && <span className="ai-max">{MAX_TOKENS} of {MAX_TOKENS} used</span>}
          </div>
        )}

        {formOpen && (
          <form className="account-form" onSubmit={handleCreate} noValidate aria-label="New token">
            <div className="account-field">
              <label htmlFor="ai-name" className="account-label">Name</label>
              <input
                id="ai-name"
                ref={nameRef}
                className="account-input"
                type="text"
                value={name}
                maxLength={NAME_MAX}
                autoComplete="off"
                disabled={creating}
                aria-describedby={formError ? 'ai-form-error' : undefined}
                aria-invalid={formError ? true : undefined}
                onChange={e => {
                  setName(e.target.value)
                  setFormError(null)
                }}
              />
            </div>
            <div className="account-field">
              <span id="ai-expiry-label" className="account-label">Expires</span>
              <div role="radiogroup" aria-labelledby="ai-expiry-label" className="ai-chips">
                {EXPIRY_OPTIONS.map((d, i) => (
                  <button
                    key={d}
                    ref={el => {
                      radioRefs.current[i] = el
                    }}
                    type="button"
                    role="radio"
                    aria-checked={days === d}
                    tabIndex={days === d ? 0 : -1}
                    className={`ai-chip${days === d ? ' ai-chip-on' : ''}`}
                    onClick={() => setDays(d)}
                    onKeyDown={e => onRadioKey(e, i)}
                  >
                    {d === 365 ? '1 year' : `${d} days`}
                  </button>
                ))}
              </div>
            </div>
            {formError && <p id="ai-form-error" className="account-error" role="alert">{formError}</p>}
            <div className="account-form-actions">
              <button type="submit" className="btn btn-primary" disabled={creating || name.trim().length === 0}>
                {creating ? 'Creating…' : 'Create'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={closeForm} disabled={creating}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  )
}
