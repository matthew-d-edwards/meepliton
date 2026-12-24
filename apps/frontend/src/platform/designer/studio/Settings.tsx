// The game's "chosen before play" rows, and the "only when" picker used wherever something can be left out.
import { useState } from 'react'
import type { OptionDef } from '../../../engine/types'
import type { WhenChoice } from '../options'
import { AddForm, NumberInput } from './Pick'
import { addOption, removeOption, setOption, words, type OptionKind } from './model/settings'
import type { Def } from './model/objects'

const KINDS: [OptionKind, string][] = [['toggle', 'yes/no'], ['number', 'number'], ['choice', 'one of a list']]

interface Props { def: Def; commit: (label: string, next: Def, coalesce?: boolean) => void; onUsed: (uses: string[]) => void }

export function Options({ def, commit, onUsed }: Props) {
  const [kind, setKind] = useState<OptionKind>('toggle')
  return (
    <div role="group" aria-label="Chosen before play" className="st-facts">
      <h3>Chosen before play</h3>
      <ul className="st-behaviours">
        {(def.options ?? []).map(o => <Row key={o.id} def={def} o={o} commit={commit} onUsed={onUsed} />)}
      </ul>
      <span className="st-row">
        <AddForm label="New setting" row onAdd={name => commit('Add setting', addOption(def, { name, kind }))}>
          <select aria-label="Setting type" value={kind} onChange={e => setKind(e.target.value as OptionKind)}>
            {KINDS.map(([v, w]) => <option key={v} value={v}>{w}</option>)}
          </select>
        </AddForm>
      </span>
    </div>
  )
}

function Row({ def, o, commit, onUsed }: Props & { o: OptionDef }) {
  const name = o.label || o.id
  const set = (to: Partial<OptionDef>) => commit('Setting', setOption(def, o.id, to), true)
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <li className="st-behaviour st-row st-word">
      <input type="text" className="st-name" aria-label={`Name of setting ${name}`} value={o.label} onChange={e => set({ label: e.target.value })} />
      {o.kind === 'toggle' && (
        <label><input type="checkbox" checked={o.default === true} onChange={e => set({ default: e.target.checked })} /> {name} starts on</label>
      )}
      {o.kind === 'number' && (
        <>
          from <NumberInput label={`Lowest ${name}`} value={o.min ?? 0} onCommit={n => set({ min: n })} />
          to <NumberInput label={`Highest ${name}`} value={o.max ?? 0} onCommit={n => set({ max: n })} />
          usually <NumberInput label={`Usual ${name}`} value={Number(o.default)} onCommit={n => set({ default: n })} />
        </>
      )}
      {o.kind === 'choice' && (
        <>
          <input type="text" aria-label={`Words of ${name}, separated by commas`} value={typed ?? (o.choices ?? []).map(c => c.value).join(', ')}
            onChange={e => setTyped(e.target.value)}
            onBlur={() => { if (typed !== null) { set({ choices: words(typed) }); setTyped(null) } }}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
          usually <select aria-label={`Usual ${name}`} value={String(o.default)} onChange={e => set({ default: e.target.value })}>
            {(o.choices ?? []).map(c => <option key={c.value} value={c.value}>{c.value}</option>)}
          </select>
        </>
      )}
      <button type="button" className="st-icon st-end" aria-label={`Delete setting ${name}`} onClick={() => {
        const out = removeOption(def, o.id)
        if ('uses' in out) onUsed(out.uses)
        else commit('Delete setting', out.def)
      }}>×</button>
    </li>
  )
}

/** "Only when …": nothing is drawn while the game has no settings. */
export function WhenPick({ def, of, value, onPick }: { def: Def; of: string; value: WhenChoice; onPick: (next: WhenChoice) => void }) {
  const options = def.options ?? []
  if (!options.length) return null
  const choices: [string, string, WhenChoice][] = [['', 'always', { kind: 'always' }], ...options.flatMap((o): [string, string, WhenChoice][] => {
    const name = o.label || o.id
    if (o.kind === 'toggle') return [true, false].map(on => [`${o.id}:${on}`, `only when ${name} is ${on ? 'on' : 'off'}`, { kind: 'toggle', option: o.id, on }])
    if (o.kind === 'choice') return (o.choices ?? []).map(c => [`${o.id}=${c.value}`, `only when ${name} is ${c.value}`, { kind: 'choice', option: o.id, value: c.value }])
    return [[`${o.id}>`, `only when ${name} is at least…`, { kind: 'atLeast', option: o.id, n: value.kind === 'atLeast' && value.option === o.id ? value.n : Number(o.default) }]]
  })]
  const key = value.kind === 'toggle' ? `${value.option}:${value.on}` : value.kind === 'choice' ? `${value.option}=${value.value}` : value.kind === 'atLeast' ? `${value.option}>` : ''
  return (
    <span className="st-row st-word">
      <select aria-label={`When ${of} is in the game`} value={key} onChange={e => onPick(choices.find(c => c[0] === e.target.value)![2])}>
        {choices.map(([k, w]) => <option key={k} value={k}>{w}</option>)}
      </select>
      {value.kind === 'atLeast' && <NumberInput label={`At least, for ${of}`} value={value.n} onCommit={n => onPick({ ...value, n })} />}
    </span>
  )
}
