// "Choices to pick from" for an action's choice: a place, one of your own places, a short list typed in, or a rule written as text.
import { useId, useState } from 'react'
import type { Expr, GameDefinition } from '../../../engine/types'
import { ChipInput } from '../ui'
import { ExprSlot } from '../slots/RuleSlot'

const LIST = '__list__'
const WRITE = '__write__'

const asText = (v: Expr | undefined): string | null => (typeof v === 'string' ? v.trim() : v === undefined ? '' : null)

/** Reads `[1, 2, 5]` or `["red", "blue"]` back into its entries, or null when it is anything more complicated. */
export function readList(text: string): string[] | null {
  const m = /^\[(.*)\]$/s.exec(text)
  if (!m) return null
  const inner = m[1].trim()
  if (inner === '') return []
  const parts = inner.split(',').map(s => s.trim())
  const out: string[] = []
  for (const p of parts) {
    if (/^-?\d+$/.test(p)) out.push(p)
    else { const q = /^"([^"\\]*)"$/.exec(p); if (!q) return null; out.push(q[1]) }
  }
  return out
}

/** Writes entries back as source text: numbers stay numbers, anything else becomes a quoted word. */
export function writeList(values: string[]): string {
  return `[${values.map(v => (/^-?\d+$/.test(v) ? v : `"${v.replace(/["\\]/g, '')}"`)).join(', ')}]`
}

/** The ways a board can be a list of choices: its pieces (every piece the board holds, as a filter: a pick cannot take a bare board) or its spaces. A board of each player's is read through `me`. */
export function boardLists(def: GameDefinition): { value: string; label: string }[] {
  return (def.boards ?? []).filter(b => b.id).flatMap(b => {
    const at = b.scope === 'player' ? `me.${b.id}` : b.id
    const name = b.label || b.id
    return [{ value: `filter(${at}, x => true)`, label: `Pieces on ${b.scope === 'player' ? `your ${name.toLowerCase()}` : name}` }, { value: `spaces(${at})`, label: `Spaces of ${b.scope === 'player' ? `your ${name.toLowerCase()}` : name}` }]
  })
}

function currentMode(def: GameDefinition, value: Expr | undefined): string {
  const t = asText(value)
  if (t === null) return WRITE
  // A bare board is not a list a pick can take: show it as not yet chosen, so "Pieces on …" is one choice away.
  if (t === '' || (def.boards ?? []).some(b => b.id === t || `me.${b.id}` === t)) return ''
  if (boardLists(def).some(b => b.value === t)) return t
  if (def.zones.some(z => z.scope === 'shared' && z.id === t)) return t
  const own = /^me\.(\w+)$/.exec(t)
  if (own && def.zones.some(z => z.scope === 'player' && z.id === own[1])) return t
  if (readList(t) !== null) return LIST
  return WRITE
}

export function PickFrom({ path, def, value, params, readOnly, onChange }: {
  path: string; def: GameDefinition; value: Expr | undefined; params: string[]; readOnly: boolean; onChange: (v: Expr) => void
}) {
  const id = useId()
  // "Something else" has no value of its own to show until a rule is typed, so it is remembered here.
  const [writing, setWriting] = useState(false)
  const mode = writing ? WRITE : currentMode(def, value)
  const list = mode === LIST ? readList(asText(value) ?? '') ?? [] : []
  const shared = def.zones.filter(z => z.scope === 'shared' && z.id)
  const own = def.zones.filter(z => z.scope === 'player' && z.id)
  return (
    <div className="dz-field">
      <label className="dz-label" htmlFor={id}>Choices come from</label>
      <select id={id} value={mode} disabled={readOnly}
        onChange={e => {
          const v = e.target.value
          setWriting(v === WRITE)
          onChange(v === LIST ? '[]' : v === WRITE ? (asText(value) ?? '') : v)
        }}>
        <option value="" disabled>Choose where the choices come from</option>
        {shared.map(z => <option key={z.id} value={z.id}>{z.label || z.id}</option>)}
        {own.map(z => <option key={z.id} value={`me.${z.id}`}>{`Your ${z.label || z.id}`}</option>)}
        {boardLists(def).map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
        <option value={LIST}>A short list I type in (numbers or words)</option>
        <option value={WRITE}>Something else, written as a rule</option>
      </select>
      {mode === LIST && (
        <ChipInput id={`${id}-list`} label="The choices" values={list} readOnly={readOnly} placeholder="Type a choice and press Enter"
          onChange={vs => onChange(writeList(vs))} />
      )}
      {mode === WRITE && (
        <ExprSlot path={path} label="Choices to pick from" value={value} params={params}
          hint="A list of things to choose from, such as me.hand." onChange={v => onChange(v ?? '')} />
      )}
    </div>
  )
}
