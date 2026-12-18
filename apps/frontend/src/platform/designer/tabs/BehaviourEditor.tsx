import { useState } from 'react'
import type { AbilityMap, Expr, PieceRuleDef, Script } from '../../../engine/types'
import { uniqueId } from '../fields'
import { useDesigner, fieldId, useFieldDiagnostics } from '../context'
import { DiagnosticList } from '../ui'
import { LambdaField } from '../slots/LambdaField'
import { RuleFields } from '../slots/RuleFields'
import { ExprSlot, ScriptSlot } from '../slots/RuleSlot'
import { SLUG } from '../fields'
import { renameKey, replaceAt } from './kv'

export type AbilityKind = 'script' | 'expr'

/**
 * Abilities are stored without a tag: a script and an expression are both "a rule slot". The
 * designer works out which one a stored value is (steps from blocks are a list, a formula from
 * blocks is an object) and, for plain text, looks for step marks. Empty text follows the name:
 * onSomething is steps, anything else is a value.
 */
export function inferKind(name: string, value: Script | Expr | undefined): AbilityKind {
  if (Array.isArray(value)) return 'script'
  if (value !== null && typeof value === 'object') return 'expr'
  if (typeof value === 'string' && value.trim() !== '') return /[;{]|^\s*(if|foreach|var)\b/.test(value) ? 'script' : 'expr'
  return /^on[A-Z]/.test(name) ? 'script' : 'expr'
}

const KIND_TEXT: Record<AbilityKind, string> = { script: 'Does something (steps)', expr: 'Works something out (a value)' }

export interface Behaviour {
  abilities?: AbilityMap
  rules?: PieceRuleDef[]
  modifiers?: Record<string, Expr>
}

interface Props {
  /** Definition path of the piece type or item, for diagnostics. */
  path: string
  scope: 'type' | 'item'
  value: Behaviour
  /** For an item: the piece type's own abilities and modifiers (the defaults it can override). */
  defaults?: Behaviour
  onChange: (next: Behaviour) => void
}

function isUnsetValue(v: Script | Expr | undefined): boolean {
  return v === undefined || v === '' || (Array.isArray(v) && v.length === 0)
}

export function AbilityRow({ path, name, value, kind, onKind, onValue, onRename, onRemove, note, canRename = true }: {
  path: string
  name: string
  value: Script | Expr | undefined
  kind: AbilityKind
  onKind: (k: AbilityKind) => void
  onValue: (v: Script | Expr | undefined) => void
  onRename?: (n: string) => void
  onRemove: () => void
  note?: string
  canRename?: boolean
}) {
  const { readOnly } = useDesigner()
  const slotPath = `${path}.abilities.${name}`
  const bad = name !== '' && !SLUG.test(name)
  const empty = isUnsetValue(value)
  const radioName = `kind-${slotPath}`
  return (
    <li className="dz-subitem">
      <div className="dz-ability-head">
        {canRename && onRename ? (
          <div className="dz-field">
            <label className="dz-label" htmlFor={`${fieldId(slotPath)}-name`}>Ability name</label>
            <input id={`${fieldId(slotPath)}-name`} type="text" value={name} readOnly={readOnly} autoComplete="off" spellCheck={false}
              aria-invalid={bad || undefined} onChange={e => onRename(e.target.value)} />
            {bad && <p className="dz-diag dz-diag-error"><span aria-hidden="true">{'\u2716'} </span>Error: Use letters and numbers only, starting with a lower-case letter (for example onPlay).</p>}
          </div>
        ) : <p className="dz-ability-name"><b>{name}</b></p>}
        {note && <span className="dz-tag">{note}</span>}
      </div>
      <fieldset className="dz-field dz-fieldset">
        <legend className="dz-label">What kind of ability is {name || 'this'}?</legend>
        <div className="dz-seg">
          {(['script', 'expr'] as const).map(k => (
            <label key={k} className={`dz-seg-opt${kind === k ? ' on' : ''}${(!empty || readOnly) && kind !== k ? ' off' : ''}`}>
              <input type="radio" name={radioName} checked={kind === k} disabled={readOnly || (!empty && kind !== k)} onChange={() => onKind(k)} />
              {KIND_TEXT[k]}
            </label>
          ))}
        </div>
        {!empty && <p className="dz-hint">You can change the kind only while the ability is empty.</p>}
      </fieldset>
      {kind === 'script'
        ? <ScriptSlot path={slotPath} label={`Steps for ${name || 'this ability'}`} optional value={value as Script | undefined} params={['self', 'me', 'args']}
            hint="Runs when something calls run(piece, name). self is this piece, me is the player acting. Example: move(last(next(me).hand), me.hand);"
            onChange={onValue} />
        : <ExprSlot path={slotPath} label={`Value of ${name || 'this ability'}`} optional value={value as Expr | undefined} params={['self']}
            hint="Worked out when something calls ask(piece, name). self is this piece. Example: count(me.hand)"
            onChange={onValue} />}
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={onRemove}>{note ? 'Use the default again' : 'Remove this ability'}<span className="sr-only"> {name}</span></button>}
    </li>
  )
}

/** Abilities, piece rules and modifiers of one piece type or one item (section 15.2). */
export function BehaviourEditor({ path, scope, value, defaults, onChange }: Props) {
  const { readOnly } = useDesigner()
  const [kinds, setKinds] = useState<Record<string, AbilityKind>>({})
  const abilities = value.abilities ?? {}
  const rules = value.rules ?? []
  const modifiers = value.modifiers ?? {}
  const inherited = scope === 'item' ? (defaults?.abilities ?? {}) : {}
  const inheritedMods = scope === 'item' ? (defaults?.modifiers ?? {}) : {}
  const ruleDiags = useFieldDiagnostics(`${path}.rules`)
  const abilityDiags = useFieldDiagnostics(`${path}.abilities`).filter(d => d.path === `${path}.abilities`)
  const modDiags = useFieldDiagnostics(`${path}.modifiers`).filter(d => d.path === `${path}.modifiers`)

  const set = (patch: Behaviour): void => {
    const next: Behaviour = { ...value, ...patch }
    if (next.abilities && Object.keys(next.abilities).length === 0) delete next.abilities
    if (next.rules && next.rules.length === 0) delete next.rules
    if (next.modifiers && Object.keys(next.modifiers).length === 0) delete next.modifiers
    for (const k of Object.keys(next) as (keyof Behaviour)[]) if (next[k] === undefined) delete next[k]
    onChange(next)
  }
  const kindOf = (name: string): AbilityKind => kinds[name] ?? inferKind(name, abilities[name] ?? inherited[name])

  function addAbility(kind: AbilityKind): void {
    const name = uniqueId(kind === 'script' ? 'onPlay' : 'worth', [...Object.keys(abilities), ...Object.keys(inherited)])
    setKinds(k => ({ ...k, [name]: kind }))
    set({ abilities: { ...abilities, [name]: kind === 'script' ? [] : '' } })
  }
  function override(name: string): void {
    const base = inherited[name]
    setKinds(k => ({ ...k, [name]: inferKind(name, base) }))
    set({ abilities: { ...abilities, [name]: base === undefined ? '' : JSON.parse(JSON.stringify(base)) as Script | Expr } })
  }
  const dropAbility = (name: string): void => { const n = { ...abilities }; delete n[name]; set({ abilities: n }) }

  const ownOnly = Object.keys(abilities).filter(n => !(n in inherited))
  const inheritedNames = Object.keys(inherited)

  return (
    <div className="dz-behaviour">
      <h3 className="dz-subhead">Abilities</h3>
      <p className="dz-hint">
        {scope === 'type'
          ? 'An ability is something every piece of this type can do or be asked, such as what happens when it is played or what it is worth. Single items below can override it.'
          : 'Abilities this item has of its own. It uses the piece type\u2019s version of any ability it does not override.'}
      </p>
      <ul className="dz-sublist" aria-label={scope === 'type' ? 'Abilities of this piece type' : 'Abilities of this item'}>
        {scope === 'item' && inheritedNames.map(name => {
          const mine = name in abilities
          return mine ? (
            <AbilityRow key={`i-${name}`} path={path} name={name} value={abilities[name]} kind={kindOf(name)} canRename={false} note="Overrides the piece type"
              onKind={k => { setKinds(x => ({ ...x, [name]: k })); set({ abilities: { ...abilities, [name]: k === 'script' ? [] : '' } }) }}
              onValue={v => set({ abilities: { ...abilities, [name]: v ?? (kindOf(name) === 'script' ? [] : '') } })}
              onRemove={() => dropAbility(name)} />
          ) : (
            <li key={`i-${name}`} className="dz-subitem dz-ability-inherited">
              <p><b>{name}</b> <span className="dz-tag">Uses the piece type{'\u2019'}s version</span></p>
              {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => override(name)}>Override<span className="sr-only"> {name} for this item</span></button>}
            </li>
          )
        })}
        {ownOnly.map((name, idx) => (
          <AbilityRow key={`o-${idx}`} path={path} name={name} value={abilities[name]} kind={kindOf(name)}
            note={scope === 'item' ? 'Only this item has it' : undefined}
            onKind={k => { setKinds(x => ({ ...x, [name]: k })); set({ abilities: { ...abilities, [name]: k === 'script' ? [] : '' } }) }}
            onValue={v => set({ abilities: { ...abilities, [name]: v ?? (kindOf(name) === 'script' ? [] : '') } })}
            onRename={n => { setKinds(x => ({ ...x, [n]: kindOf(name) })); set({ abilities: renameKey(abilities, name, n) as AbilityMap }) }}
            onRemove={() => dropAbility(name)} />
        ))}
      </ul>
      {Object.keys(abilities).length === 0 && inheritedNames.length === 0 && <p className="dz-hint">No abilities yet.</p>}
      {!readOnly && (
        <div className="dz-actions">
          <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => addAbility('script')}>Add an ability that does something</button>
          <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => addAbility('expr')}>Add an ability that works something out</button>
        </div>
      )}
      <DiagnosticList items={abilityDiags} />

      <h3 className="dz-subhead">Piece rules</h3>
      <p className="dz-hint">
        Rules that belong to {scope === 'type' ? 'every piece of this type' : 'this item'}. They work like the game{'\u2019'}s own rules, with the extra name{' '}
        <code className="dz-name-chip">self</code> for the piece. They only run while the piece is in a zone or board marked {'\u201C'}live{'\u201D'}.
      </p>
      <ul className="dz-sublist" id={fieldId(`${path}.rules`)} tabIndex={-1} aria-label="Piece rules">
        {rules.map((r, k) => (
          <li key={k} className="dz-subitem">
            <RuleFields path={`${path}.rules[${k}]`} rule={r} extraNames={['self']} allowAlways noun="piece rule"
              onChange={n => set({ rules: replaceAt(rules, k, n) })} />
            {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => set({ rules: rules.filter((_, j) => j !== k) })}>Remove this piece rule<span className="sr-only"> {r.id}</span></button>}
          </li>
        ))}
      </ul>
      {rules.length === 0 && <p className="dz-hint">No piece rules yet.</p>}
      {!readOnly && (
        <button type="button" className="btn btn-secondary btn-sm dz-tap"
          onClick={() => set({ rules: [...rules, { id: uniqueId('pieceRule', rules.map(x => x.id)), on: 'turn', do: [] }] })}>Add a piece rule</button>
      )}
      <DiagnosticList items={ruleDiags.filter(d => d.path === `${path}.rules`)} />

      <h3 className="dz-subhead">Modifiers</h3>
      <p className="dz-hint">
        A modifier changes a number or value that another rule asks for. A rule that calls modified({'"'}cost{'"'}, base) passes the value through the {'\u201C'}cost{'\u201D'} modifier of every live piece.
        {scope === 'item' && inheritedMods && Object.keys(inheritedMods).length > 0 ? ` The piece type already has: ${Object.keys(inheritedMods).join(', ')}.` : ''}
      </p>
      <ul className="dz-sublist" id={fieldId(`${path}.modifiers`)} tabIndex={-1} aria-label="Modifiers">
        {Object.entries(modifiers).map(([name, f], idx) => (
          <li key={idx} className="dz-subitem">
            <div className="dz-field">
              <label className="dz-label" htmlFor={`${fieldId(`${path}.modifiers.${name}`)}-name`}>Modifier name</label>
              <input id={`${fieldId(`${path}.modifiers.${name}`)}-name`} type="text" value={name} readOnly={readOnly} autoComplete="off" spellCheck={false}
                onChange={e => set({ modifiers: renameKey(modifiers, name, e.target.value) })} />
            </div>
            <LambdaField path={`${path}.modifiers.${name}`} label={`How ${name || 'it'} changes the value`} value={f} param="v"
              paramHelp="v is the value being changed (subject is also available). For example: v - 1 makes something cost one less."
              onChange={v => set({ modifiers: { ...modifiers, [name]: v ?? '' } })} />
            {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => { const n = { ...modifiers }; delete n[name]; set({ modifiers: n }) }}>Remove this modifier<span className="sr-only"> {name}</span></button>}
          </li>
        ))}
      </ul>
      {Object.keys(modifiers).length === 0 && <p className="dz-hint">No modifiers yet.</p>}
      {!readOnly && (
        <button type="button" className="btn btn-secondary btn-sm dz-tap"
          onClick={() => set({ modifiers: { ...modifiers, [uniqueId('cost', Object.keys(modifiers))]: 'v => v' } })}>Add a modifier</button>
      )}
      <DiagnosticList items={modDiags} />
    </div>
  )
}
