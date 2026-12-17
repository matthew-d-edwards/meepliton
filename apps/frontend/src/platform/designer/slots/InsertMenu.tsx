import { useId } from 'react'
import type { Catalog, GameDefinition } from '../../../engine/types'

interface Props {
  catalog: Catalog | null
  definition: GameDefinition
  params: string[]
  kind: 'expr' | 'script'
  allowRandom: boolean
  disabled: boolean
  onInsert: (snippet: string) => void
}

function template(name: string, params: { name: string; kind: 'expr' | 'lambda' }[], statement: boolean): string {
  const args = params.map(p => (p.kind === 'lambda' ? `x => ${p.name}` : p.name)).join(', ')
  return `${name}(${args})${statement ? ';' : ''}`
}

/** "Insert..." helper: lists names and catalog entries by category, inserts template text. */
export function InsertMenu({ catalog, definition, params, kind, allowRandom, disabled, onInsert }: Props) {
  const id = useId()
  if (!catalog) return null

  const groups = new Map<string, { label: string; text: string }[]>()
  const add = (group: string, label: string, text: string): void => {
    groups.set(group, [...(groups.get(group) ?? []), { label, text }])
  }
  params.forEach(n => add('Available here', n, n))
  catalog.values.forEach(v => add('Built-in values', v.name, v.name))
  definition.vars.filter(v => v.id).forEach(v => add('Variables', v.id, v.id))
  definition.zones.filter(z => z.id).forEach(z => add('Zones', z.scope === 'player' ? `me.${z.id}` : z.id, z.scope === 'player' ? `me.${z.id}` : z.id))
  ;(definition.functions ?? []).filter(f => f.id).forEach(f => add('Your helpers', f.id, template(f.id, f.params.map(p => ({ name: p, kind: 'expr' as const })), false)))
  ;(definition.procedures ?? []).filter(f => f.id).forEach(f => {
    if (kind === 'script') add('Your reusable steps', f.id, template(f.id, f.params.map(p => ({ name: p, kind: 'expr' as const })), true))
  })
  if (!catalog.values.some(v => v.name === 'order')) add('Built-in values', 'order', 'order')
  catalog.functions
    .filter(f => allowRandom || f.name !== 'random')
    .forEach(f => add(f.category, f.name, template(f.name, f.params, false)))
  if (kind === 'script') {
    add('Steps', 'if', 'if (condition) {\n  \n}')
    add('Steps', 'for each', 'foreach (p in players) {\n  \n}')
    add('Steps', 'set up a value', 'var n = 0;')
    catalog.commands.forEach(c => add(`Actions: ${c.category}`, c.name, template(c.name, c.params, true)))
  }

  return (
    <div className="dz-insert">
      <label htmlFor={id} className="dz-label">Insert{'\u2026'}</label>
      <select
        id={id}
        value=""
        disabled={disabled}
        onChange={e => { if (e.target.value) onInsert(e.target.value) }}
      >
        <option value="">Choose something to insert{'\u2026'}</option>
        {[...groups.entries()].map(([group, items]) => (
          <optgroup key={group} label={group}>
            {items.map(i => <option key={`${group}-${i.label}`} value={i.text}>{i.label}</option>)}
          </optgroup>
        ))}
      </select>
    </div>
  )
}
