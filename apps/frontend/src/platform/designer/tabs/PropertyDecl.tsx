// Declaring a changeable value: what kind it is and what it may be (format reference, section 21.1).
// One editor for a game value, a player value, a piece's values, a place's values and a board's space values.
import type { GameDefinition, Json, PropertyDecl, PropertyType } from '../../../engine/types'
import { CheckField, NumberField, SelectField, TextField, uniqueId } from '../fields'
import { useDesigner } from '../context'
import { DiagnosticList } from '../ui'
import { fieldId, useFieldDiagnostics } from '../context'
import { parseJson } from './kv'

/** A value as the editor sees it: the declaration plus where it starts. A bare starting value (no `type`) is a "plain" value. */
export type Decl = PropertyDecl & { initial?: Json }

export type UiType = 'number' | 'text' | 'toggle' | 'choice' | 'player' | 'piece' | 'place' | 'list' | 'any'

export const UI_TYPES: { value: UiType; label: string }[] = [
  { value: 'number', label: 'A number' },
  { value: 'choice', label: 'One of some choices' },
  { value: 'toggle', label: 'Yes or no' },
  { value: 'text', label: 'Text' },
  { value: 'player', label: 'A player' },
  { value: 'piece', label: 'A piece' },
  { value: 'place', label: 'A place' },
  { value: 'list', label: 'A list' },
  { value: 'any', label: 'Anything (plain value)' },
]

/** What a value looks like to the designer: declared types as they are, plain values by what they hold. */
export function uiTypeOf(d: Decl): UiType {
  if (d.type && d.type !== 'any') return d.type
  if (typeof d.initial === 'number') return 'number'
  if (typeof d.initial === 'boolean') return 'toggle'
  if (typeof d.initial === 'string') return 'text'
  return 'any'
}

/** A starting value in the engine's own words ("true", "null", a list) is read back; anything else is text. */
export function declOf(raw: Json | undefined): Decl {
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw) && typeof (raw as { type?: Json }).type === 'string') return raw as unknown as Decl
  return { initial: raw === undefined ? null : raw }
}

/** The JSON for a value: its declaration, or just the starting value when nothing is declared. */
export function rawOf(d: Decl): Json {
  const clean = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined))
  return d.type === undefined ? (d.initial === undefined ? null : d.initial) : (clean as unknown as Json)
}

const CHECKED = ['choice', 'player', 'piece', 'place', 'list']

/** Switch kind: what belongs to the old kind goes, the starting value is kept when it still fits. */
export function changeUiType(d: Decl, to: UiType): Decl {
  const out: Decl = {}
  const fits = (to === 'number' && typeof d.initial === 'number') || (to === 'text' && typeof d.initial === 'string') || (to === 'toggle' && typeof d.initial === 'boolean')
  if (CHECKED.includes(to)) out.type = to as PropertyType
  else if (to === 'toggle' && d.type === 'toggle') out.type = 'toggle'
  if (to === 'choice') { out.values = d.values && d.values.length > 0 ? d.values : ['first', 'second']; if (d.labels) out.labels = d.labels }
  if (to === 'piece' && d.kind) out.kind = d.kind
  if (to === 'list') { out.of = typeof d.of === 'string' ? d.of : 'number' }
  if (to === 'number') { out.initial = fits ? d.initial : 0; if (d.type === 'number') for (const k of ['min', 'max', 'step', 'clamp'] as const) if (d[k] !== undefined) (out as Record<string, unknown>)[k] = d[k]; if (out.min !== undefined || out.max !== undefined || out.step !== undefined || out.clamp !== undefined) out.type = 'number'; return out }
  if (to === 'text') { out.initial = fits ? d.initial : ''; if (d.type === 'text' && d.maxLength !== undefined) { out.type = 'text'; out.maxLength = d.maxLength } return out }
  if (to === 'toggle') { out.initial = fits ? d.initial : false; return out }
  if (to === 'choice') { const v = out.values?.[0]; out.initial = d.initial !== undefined && out.values?.includes(d.initial as string | number) ? d.initial : v; return out }
  if (to === 'list') { out.initial = []; return out }
  if (to === 'any') { out.initial = d.initial === undefined ? null : d.initial; return out }
  out.initial = null
  return out
}

const typeWord: Record<UiType, string> = { number: 'a number', text: 'text', toggle: 'yes or no', choice: 'one of some choices', player: 'a player', piece: 'a piece', place: 'a place', list: 'a list', any: 'anything' }
export const declSummary = (d: Decl): string => {
  const t = uiTypeOf(d)
  if (t === 'choice') return `one of ${(d.values ?? []).length} choices`
  if (t === 'number' && (d.min !== undefined || d.max !== undefined)) return `a number${d.min !== undefined ? ` from ${d.min}` : ''}${d.max !== undefined ? ` to ${d.max}` : ''}`
  return typeWord[t]
}

function ChoiceRows({ path, d, onChange, readOnly }: { path: string; d: Decl; onChange: (n: Decl) => void; readOnly: boolean }) {
  const values = d.values ?? []
  const labels = d.labels ?? {}
  const setValues = (vs: (string | number)[], ls: Record<string, string>): void => {
    const n: Decl = { ...d, values: vs }
    const keep = Object.fromEntries(Object.entries(ls).filter(([k, v]) => v !== '' && vs.some(x => String(x) === k)))
    if (Object.keys(keep).length > 0) n.labels = keep; else delete n.labels
    onChange(n)
  }
  return (
    <div className="dz-field" id={fieldId(`${path}.values`)} tabIndex={-1}>
      <span className="dz-label">The choices</span>
      <p className="dz-hint">What it can be. The words players see are optional; without them the choice itself is shown.</p>
      <ul className="dz-rows">
        {values.map((v, k) => (
          <li key={k} className="dz-row">
            <input aria-label={`Choice ${k + 1}`} type="text" value={String(v)} readOnly={readOnly}
              onChange={e => {
                const raw = e.target.value
                const next: string | number = typeof v === 'number' && /^-?\d+$/.test(raw) ? Number(raw) : raw
                const ls = { ...labels }
                if (String(v) in ls) { ls[String(next)] = ls[String(v)]; delete ls[String(v)] }
                const vs = values.map((x, j) => (j === k ? next : x))
                const n: Decl = { ...d, values: vs }
                if (Object.keys(ls).length > 0) n.labels = ls; else delete n.labels
                if (d.initial === v) n.initial = next
                onChange(n)
              }} />
            <input aria-label={`Words shown for choice ${k + 1}`} type="text" placeholder="Words shown" value={labels[String(v)] ?? ''} readOnly={readOnly}
              onChange={e => { const ls = { ...labels, [String(v)]: e.target.value }; setValues(values, ls) }} />
            {!readOnly && <button type="button" className="dz-icon-btn" aria-label={`Remove choice ${k + 1}`} onClick={() => setValues(values.filter((_, j) => j !== k), labels)}>{'\u2715'}</button>}
          </li>
        ))}
      </ul>
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setValues([...values, uniqueId('choice', values.map(String))], labels)}>Add a choice</button>}
    </div>
  )
}

/** The kind picker and the fields that go with the kind. `startLabel` says what the starting value is called. */
export function PropertyFields({ path, value: d, onChange, startLabel = 'Starts as', noun = 'value', readOnly, def }: {
  path: string; value: Decl; onChange: (n: Decl) => void; startLabel?: string; noun?: string; readOnly: boolean; def: GameDefinition
}) {
  const t = uiTypeOf(d)
  const diags = useFieldDiagnostics(`${path}.initial`)
  const set = (patch: Decl): void => {
    const n: Decl = { ...d, ...patch }
    for (const k of Object.keys(n) as (keyof Decl)[]) if (n[k] === undefined) delete n[k]
    onChange(n)
  }
  /** Limits make a number a declared one; without any it stays a plain number. */
  const numberLimits = (patch: Decl): void => {
    const n: Decl = { ...d, ...patch }
    for (const k of Object.keys(n) as (keyof Decl)[]) if (n[k] === undefined) delete n[k]
    if (n.min !== undefined || n.max !== undefined || n.step !== undefined || n.clamp) n.type = 'number'; else delete n.type
    if (!n.clamp) delete n.clamp
    onChange(n)
  }
  const optNum = (key: 'min' | 'max' | 'step', label: string, hint?: string): JSX.Element => (
    <div className="dz-field">
      <label className="dz-label" htmlFor={fieldId(`${path}.${key}`)}>{label}</label>
      <input id={fieldId(`${path}.${key}`)} type="number" inputMode="numeric" value={d[key] ?? ''} readOnly={readOnly} placeholder="No limit"
        onChange={e => numberLimits({ [key]: e.target.value === '' || !Number.isFinite(Number(e.target.value)) ? undefined : Math.trunc(Number(e.target.value)) })} />
      {hint && <p className="dz-hint">{hint}</p>}
    </div>
  )
  const comps = def.components.map(c => c.id).filter(Boolean)
  const initialNum = typeof d.initial === 'number' ? d.initial : d.min ?? 0
  return (
    <>
      <SelectField path={`${path}.type`} label={`Kind of ${noun}`} value={t} options={UI_TYPES} onChange={v => onChange(changeUiType(d, v))} />
      {t === 'number' && (
        <>
          <NumberField path={`${path}.initial`} label={startLabel} value={initialNum} onChange={n => set({ initial: n })} />
          <div className="dz-grid-2">
            {optNum('min', 'Smallest allowed (optional)')}
            {optNum('max', 'Largest allowed (optional)')}
          </div>
          {(d.min !== undefined || d.max !== undefined) && (
            <CheckField path={`${path}.clamp`} label="Stop at the limits (a bigger number becomes the largest) instead of refusing it" readOnly={readOnly}
              checked={d.clamp === true} onChange={on => numberLimits({ clamp: on ? true : undefined })} />
          )}
          {optNum('step', 'Moves in steps of (optional)', 'For example 5 allows 0, 5, 10.')}
        </>
      )}
      {t === 'toggle' && (
        <SelectField path={`${path}.initial`} label={startLabel} value={d.initial === true ? 'yes' : 'no'} options={[{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }]} onChange={x => set({ initial: x === 'yes' })} />
      )}
      {t === 'text' && (
        <>
          <TextField path={`${path}.initial`} label={startLabel} value={typeof d.initial === 'string' ? d.initial : ''} onChange={x => set({ initial: x })} />
          <NumberField path={`${path}.maxLength`} label="Longest allowed, in letters (optional)" min={1} max={1000} value={d.maxLength ?? 200}
            hint="Text can be up to 200 letters long unless you set a lower limit here." onChange={n => set({ maxLength: n, type: 'text' })} />
          {d.type === 'text' && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => { const n = { ...d }; delete n.type; delete n.maxLength; onChange(n) }}>Remove the length limit</button>}
        </>
      )}
      {t === 'choice' && (
        <>
          <ChoiceRows path={path} d={d} onChange={onChange} readOnly={readOnly} />
          <SelectField path={`${path}.initial`} label={startLabel} value={d.initial === undefined || d.initial === null ? 'first' : `v:${String(d.initial)}`}
            options={[{ value: 'first', label: 'The first choice' }, ...(d.values ?? []).map(v => ({ value: `v:${String(v)}`, label: d.labels?.[String(v)] || (String(v) === '' ? '(empty)' : String(v)) }))]}
            onChange={x => { if (x === 'first') { const n = { ...d }; delete n.initial; onChange(n) } else { const raw = x.slice(2); set({ initial: (d.values ?? []).find(y => String(y) === raw) ?? raw }) } }} />
        </>
      )}
      {t === 'piece' && (
        <SelectField path={`${path}.kind`} label="Which kind of piece" value={d.kind ?? ''} options={[{ value: '', label: 'Any piece' }, ...comps.map(c => ({ value: c, label: c }))]} onChange={x => set({ kind: x || undefined })} />
      )}
      {t === 'list' && (
        <>
          <SelectField path={`${path}.of`} label="What the list holds" value={typeof d.of === 'string' ? d.of : 'number'}
            options={(['number', 'text', 'toggle', 'player', 'piece', 'place'] as const).map(v => ({ value: v, label: UI_TYPES.find(u => u.value === v)?.label ?? v }))} onChange={x => set({ of: x as PropertyType })} />
          <NumberField path={`${path}.max`} label="Most entries it can hold (optional)" min={1} max={1000} value={d.max ?? 100} onChange={n => set({ max: n })} />
        </>
      )}
      {(t === 'player' || t === 'piece' || t === 'place') && <p className="dz-hint">It starts empty (nobody, no piece or no place) until a rule sets it.</p>}
      {t === 'any' && (
        <div className="dz-field">
          <label className="dz-label" htmlFor={fieldId(`${path}.initial`)}>{startLabel}</label>
          <input id={fieldId(`${path}.initial`)} type="text" value={d.initial === null || d.initial === undefined ? 'null' : typeof d.initial === 'object' ? JSON.stringify(d.initial) : String(d.initial)} readOnly={readOnly}
            onChange={e => set({ initial: parseJson(e.target.value) })} />
          <p className="dz-hint">A plain value is not checked for mistakes. Type null to leave it empty.</p>
        </div>
      )}
      <DiagnosticList items={diags} />
    </>
  )
}

/** A list of named values, each with its kind (for a piece type, a place, or the spaces of a board). */
export function DeclaredValues({ path, label, hint, addLabel, rows, onChange, def }: {
  path: string; label: string; hint: string; addLabel: string; rows: Record<string, Json>; onChange: (r: Record<string, Json>) => void; def: GameDefinition
}) {
  const { readOnly } = useDesigner()
  const diags = useFieldDiagnostics(path)
  const names = Object.keys(rows)
  const rename = (from: string, to: string): void => {
    const out: Record<string, Json> = {}
    for (const [k, v] of Object.entries(rows)) out[k === from ? to : k] = v
    onChange(out)
  }
  return (
    <div className="dz-field" id={fieldId(path)} tabIndex={-1}>
      <span className="dz-label">{label}</span>
      <p className="dz-hint">{hint}</p>
      <ul className="dz-sublist">
        {names.map(k => {
          const d = declOf(rows[k])
          return (
            <li key={k} className="dz-subitem">
              <TextField path={`${path}.${k}.name`} slug label="Name" value={k} onChange={v => { if (v !== k) rename(k, v) }} />
              <PropertyFields path={`${path}.${k}`} value={d} noun="value" readOnly={readOnly} def={def}
                onChange={n => onChange({ ...rows, [k]: rawOf(n) })} />
              {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => { const n = { ...rows }; delete n[k]; onChange(n) }}>Remove {k}</button>}
            </li>
          )
        })}
      </ul>
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onChange({ ...rows, [uniqueId('value', names)]: 0 })}>{addLabel}</button>}
      <DiagnosticList items={diags} />
    </div>
  )
}

const DECL_KEYS = ['type', 'min', 'max', 'step', 'clamp', 'values', 'labels', 'maxLength', 'kind', 'of', 'initial']
/** A game value without its declaration fields (the rest of it stays as it is). */
export function stripDecl<T extends object>(v: T): T {
  const out: Record<string, unknown> = { ...(v as Record<string, unknown>) }
  for (const k of DECL_KEYS) delete out[k]
  return out as T
}
