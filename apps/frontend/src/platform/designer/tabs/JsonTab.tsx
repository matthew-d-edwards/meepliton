import { useEffect, useState } from 'react'
import type { GameDefinition } from '../../../engine/types'
import { upgraded } from '../api'
import { withSections } from '../withSections'

interface Props {
  def: GameDefinition
  readOnly: boolean
  onApply: (d: GameDefinition) => void
  announce: (msg: string) => void
}

function describeError(text: string, e: unknown): string {
  const msg = e instanceof Error ? e.message : 'Not valid JSON'
  const m = msg.match(/position (\d+)/)
  if (m) {
    const line = text.slice(0, Number(m[1])).split('\n').length
    return `${msg} (line ${line})`
  }
  return msg
}

export function JsonTab({ def, readOnly, onApply, announce }: Props) {
  const pretty = JSON.stringify(def, null, 2)
  const [text, setText] = useState(pretty)
  const [error, setError] = useState<string | null>(null)
  const [edited, setEdited] = useState(false)

  useEffect(() => {
    if (!edited) setText(pretty)
  }, [pretty, edited])

  async function apply(): Promise<void> {
    try {
      const parsed: unknown = JSON.parse(text)
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('The game must be a JSON object.')
      const next = await upgraded(parsed as GameDefinition)
      setError(null)
      setEdited(false)
      onApply(withSections(next))
      announce('Changes applied')
    } catch (e) {
      setError(describeError(text, e))
    }
  }

  async function copy(): Promise<void> {
    try { await navigator.clipboard.writeText(text); announce('Copied') } catch { announce('Could not copy') }
  }

  function download(): void {
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${(def.meta.name || 'game').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="dz-form">
      <p className="dz-hint">Advanced. Applying replaces everything you changed in the other tabs.</p>
      <div className="dz-field">
        <label htmlFor="dz-json" className="dz-label">Game as JSON</label>
        <textarea
          id="dz-json"
          className="dz-textarea dz-code dz-json"
          wrap="off"
          spellCheck={false}
          readOnly={readOnly}
          value={text}
          aria-invalid={error !== null || undefined}
          aria-describedby={error ? 'dz-json-err' : undefined}
          onChange={e => { setText(e.target.value); setEdited(true) }}
        />
        {error && <p id="dz-json-err" className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {error}</p>}
      </div>
      <div className="dz-actions">
        {!readOnly && <button type="button" className="btn btn-primary btn-sm dz-tap" onClick={() => void apply()} disabled={!edited}>Apply changes</button>}
        <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => void copy()}>Copy JSON</button>
        <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={download}>Download</button>
      </div>
    </div>
  )
}
