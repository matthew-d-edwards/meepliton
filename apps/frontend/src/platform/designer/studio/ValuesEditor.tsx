// The words of a list property, editable after it is made. Renaming one rewrites the cells and rules that use it; one in use
// cannot be removed.
import { useState } from 'react'
import { addValue, removeValue, renameValue, valuesOf, type Def, type ListTarget } from './model/objects'

interface Props { def: Def; target: ListTarget; name: string; commit: (label: string, next: Def) => void; onUsed: (uses: string[]) => void }

export function ValuesEditor({ def, target, name, commit, onUsed }: Props) {
  const values = valuesOf(def, target)
  const [added, setAdded] = useState('')
  const add = () => { if (added.trim()) { commit('Add value', addValue(def, { target, value: added.trim() })); setAdded('') } }
  return (
    <details className="st-list-values">
      <summary aria-label={`${name}: list of values`}>list ({values.length})</summary>
      <ul>
        {values.map((v, i) => (
          <li key={v}>
            <input type="text" aria-label={`${name} value ${i + 1}`} defaultValue={v}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
              onBlur={e => {
                const to = e.target.value.trim()
                if (to && to !== v && !values.includes(to)) commit('Rename value', renameValue(def, { target, from: v, to }))
                else e.target.value = v
              }} />
            <button type="button" className="st-icon" aria-label={`Remove ${v}`} disabled={values.length < 2} onClick={() => {
              const result = removeValue(def, { target, value: v })
              if ('uses' in result) onUsed(result.uses)
              else commit('Remove value', result.def)
            }}>×</button>
          </li>
        ))}
        <li>
          <input type="text" aria-label={`New ${name} value`} placeholder="New value" value={added} onChange={e => setAdded(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
          <button type="button" className="st-quiet" disabled={!added.trim()} onClick={add}>Add</button>
        </li>
      </ul>
    </details>
  )
}
