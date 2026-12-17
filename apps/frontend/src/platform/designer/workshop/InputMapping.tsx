// "How players do it": besides pressing the action's button, a piece can be dragged onto something, a key can take the action,
// or a double click / long press on a piece can (format reference, 21.3). Every one of these still has the button as its way in.
import { useState } from 'react'
import type { ActionDef, ActionInputDef, GameDefinition } from '../../../engine/types'
import { fieldId, useFieldDiagnostics } from '../context'
import { CheckField, SelectField } from '../fields'
import { paramsOf } from '../tabs/ParamEditor'
import { suggestKey } from './inputCmds'
import { DiagnosticList, InfoButton } from '../ui'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

export const KEY_RULE = 'Use one letter or digit, Enter, Space or an arrow key. The keys z, Escape, Tab and ? are kept by the table.'
const NAMED = ['Enter', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
const RESERVED: Record<string, string> = { z: '\u201CTake back\u201D', Escape: 'closing and cancelling', Tab: 'moving between buttons', '?': 'the list of keys' }

/** Why a key cannot be used (the same rule the checker applies), or null when it can. */
export function keyProblem(key: string): string | null {
  if (key in RESERVED) return `${key === ' ' ? 'Space' : key} is kept for ${RESERVED[key]}. Choose another key.`
  if (/^[A-Z]$/.test(key)) return `Use the lower-case letter ${key.toLowerCase()}.`
  if (!/^[a-z0-9]$/.test(key) && !NAMED.includes(key)) return `${key} cannot be a key. ${KEY_RULE}`
  return null
}

/** What a keypress means as a key of the format: a letter is lower-case, the space bar is Space. Null when it is only a modifier. */
export function keyFromEvent(e: { key: string }): string | null {
  if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Dead', 'Unidentified'].includes(e.key)) return null
  if (e.key === ' ') return 'Space'
  return e.key.length === 1 ? e.key.toLowerCase() : e.key
}

export const keyWord = (k: string): string => (k.startsWith('Arrow') ? `${k.slice(5)} arrow` : k)

function KeyCapture({ path, value, other, onChange, readOnly }: { path: string; value: string; other: string | null; onChange: (k: string | undefined) => void; readOnly: boolean }) {
  const [capturing, setCapturing] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const diags = useFieldDiagnostics(path)
  const own = value === '' ? null : keyProblem(value)
  return (
    <div className="dz-field">
      <label className="dz-label" htmlFor={fieldId(path)}>Key</label>
      <div className="dz-keyrow">
        <input id={fieldId(path)} className="dz-keybox" type="text" readOnly value={capturing ? '' : value ? keyWord(value) : ''}
          placeholder={capturing ? 'Press a key now. Escape cancels, Tab moves on.' : 'No key chosen'} aria-describedby={`${fieldId(path)}-rule`}
          onBlur={() => { setCapturing(false) }}
          onKeyDown={e => {
            if (!capturing) return
            if (e.key === 'Escape') { e.preventDefault(); setCapturing(false); setProblem(null); return }
            // Tab must always move on (WCAG 2.1.2): it ends the capture instead of being caught.
            if (e.key === 'Tab') { setCapturing(false); setProblem(null); return }
            if (e.ctrlKey || e.metaKey || e.altKey) return
            const k = keyFromEvent(e)
            if (k === null) return
            e.preventDefault()
            const bad = keyProblem(k)
            if (bad) { setProblem(bad); return }
            setProblem(null); setCapturing(false); onChange(k)
          }} />
        {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={e => { setCapturing(true); setProblem(null); (e.currentTarget.previousElementSibling as HTMLInputElement | null)?.focus() }}>{value ? 'Change key' : 'Choose a key'}</button>}
      </div>
      <p className="sr-only" role="status">{capturing ? 'Press a key now. Escape cancels, Tab moves on.' : value ? `The key is ${keyWord(value)}.` : ''}</p>
      <span id={`${fieldId(path)}-rule`} hidden>{KEY_RULE} Players can turn keyboard shortcuts off in the table settings.</span>
      <InfoButton label="About keys" text={`${KEY_RULE} Players can turn keyboard shortcuts off in the table settings.`} />
      {(problem || own) && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {problem ?? own}</p>}
      {other && <p className="dz-diag dz-diag-warning"><span aria-hidden="true">{'\u25B3'} </span>Warning: {other}</p>}
      <DiagnosticList items={diags} />
    </div>
  )
}

export function InputMapping({ def, action: a, index: i, update, readOnly }: { def: GameDefinition; action: ActionDef; index: number; update: Update; readOnly: boolean }) {
  const p = `actions[${i}].input`
  const params = paramsOf(a)
  const picks = params.filter(x => x.name && (x.kind === undefined || x.kind === 'pick'))
  const input: ActionInputDef = a.input ?? {}
  const upd = (n: ActionInputDef): void => update(d => ({
    ...d,
    actions: d.actions.map((x, j) => {
      if (j !== i) return x
      const out = { ...x }
      if (n.drag === undefined && n.key === undefined && n.gesture === undefined) delete out.input; else out.input = n
      return out
    }),
  }))
  const put = (patch: Partial<ActionInputDef>): void => {
    const n: ActionInputDef = { ...input, ...patch }
    for (const k of Object.keys(n) as (keyof ActionInputDef)[]) if (n[k] === undefined) delete n[k]
    upd(n)
  }
  const pickLabel = (name: string): string => params.find(x => x.name === name)?.label || name
  const targets = (piece: string): { value: string; label: string }[] => [
    ...picks.filter(x => x.name !== piece).map(x => ({ value: x.name, label: `Onto the ${pickLabel(x.name).toLowerCase()} the player picks` })),
    ...def.zones.filter(z => z.scope === 'shared' && z.id).map(z => ({ value: z.id, label: `Onto ${z.label || z.id}` })),
  ]
  const phases = def.phases.filter(ph => ph.actions?.includes(a.id))
  const sameKey = input.key
    ? def.actions.find(o => o.id !== a.id && o.input?.key === input.key && phases.some(ph => ph.actions?.includes(o.id)))
    : undefined
  const drag = input.drag
  const dragPiece = drag?.piece ?? picks[0]?.name ?? ''
  const opts = drag ? targets(drag.piece) : []
  return (
    <fieldset className="dz-card dz-howdo" aria-label="How players do it">
      <legend className="dz-card-label">How players do it<InfoButton label="About how players do it" text="Pressing the button always works. These are extra ways: each one only works when the move is allowed, and the button stays as a way in for everyone." /></legend>

      <CheckField path={`${p}.drag`} label="Players can drag a piece to do it" readOnly={readOnly || picks.length === 0} checked={drag !== undefined}
        onChange={on => {
          if (!on) { put({ drag: undefined }); return }
          const piece = dragPiece
          const first = targets(piece)[0]?.value
          put({ drag: { piece, to: first ?? '' } })
        }} />
      {picks.length === 0 && <p className="dz-hint">Add a pick choice first</p>}
      {drag && (
        <div className="dz-grid-2">
          <SelectField path={`${p}.drag.piece`} label="Drag which piece" value={drag.piece}
            options={[...(picks.some(x => x.name === drag.piece) ? [] : [{ value: drag.piece, label: drag.piece || 'Choose a piece' }]), ...picks.map(x => ({ value: x.name, label: pickLabel(x.name) }))]}
            onChange={v => put({ drag: { ...drag, piece: v, to: drag.to === v ? (targets(v)[0]?.value ?? '') : drag.to } })} />
          <SelectField path={`${p}.drag.to`} label="Drop it" value={drag.to}
            options={[...(opts.some(o => o.value === drag.to) ? [] : [{ value: drag.to, label: drag.to ? (drag.to.includes('@') ? `Onto the space ${drag.to.replace('@', ' / ')}` : drag.to) : 'Choose where' }]), ...opts]}
            onChange={v => put({ drag: { ...drag, to: v } })} />
        </div>
      )}

      <CheckField path={`${p}.key`} label="A key takes the action" readOnly={readOnly} checked={input.key !== undefined}
        onChange={on => put({ key: on ? suggestKey(def, a) : undefined })} />
      {input.key !== undefined && (
        <KeyCapture path={`${p}.key`} value={input.key} readOnly={readOnly}
          other={sameKey ? `${sameKey.label || sameKey.id} uses the same key in a stage where both can happen; the key does nothing when both are possible.` : null}
          onChange={k => put({ key: k })} />
      )}

      <SelectField path={`${p}.gesture`} label="A gesture on a piece" value={input.gesture ?? ''}
        hint={params[0] && (params[0].kind === undefined || params[0].kind === 'pick') ? `Acts on the ${pickLabel(params[0].name).toLowerCase()} the player picks first.` : 'A gesture needs a first choice that picks one thing.'}
        options={[{ value: '', label: 'None' }, { value: 'doubleClick', label: 'Double click or double tap' }, { value: 'longPress', label: 'Long press' }]}
        onChange={v => put({ gesture: v === '' ? undefined : v })} />
    </fieldset>
  )
}
