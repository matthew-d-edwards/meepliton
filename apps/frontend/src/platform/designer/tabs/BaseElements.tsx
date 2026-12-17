import { useState } from 'react'
import type { GameDefinition } from '../../../engine/types'
import { useDesigner } from '../context'

export type ExpansionSection = 'components' | 'boards' | 'zones' | 'vars' | 'functions' | 'procedures' | 'rules' | 'phases' | 'actions'

interface Row { id: string; label?: string }

function rowsOf(d: GameDefinition, section: ExpansionSection): Row[] {
  const list = ((d as unknown as Record<string, unknown>)[section] as Row[] | undefined) ?? []
  return list.filter(r => r && typeof r.id === 'string' && r.id !== '')
}

interface Props {
  section: ExpansionSection
  /** Singular noun for this section: "zone", "stage"... */
  noun: string
  def: GameDefinition
  update: (fn: (d: GameDefinition) => GameDefinition) => void
}

/**
 * Section 16.3: the base game's elements of one section, read-only, with "Replace" and "Remove".
 * Replacing copies the element into this expansion under the same id (an element with an existing
 * id replaces the base's whole). Removing adds `section/id` to `remove`. Nothing is shown for an
 * ordinary game.
 */
export function BaseElements({ section, noun, def, update }: Props) {
  const { base, baseProblem, readOnly } = useDesigner()
  const [message, setMessage] = useState('')
  if (!def.extends) return null
  if (!base) {
    return baseProblem ? <p className="dz-hint">{baseProblem}</p> : <p className="dz-hint" aria-busy="true">Loading the base game{'\u2026'}</p>
  }
  const baseRows = rowsOf(base, section)
  if (baseRows.length === 0) return null
  const own = new Set(rowsOf(def, section).map(r => r.id))
  const removed = new Set(def.remove ?? [])

  function replace(id: string): void {
    const original = ((base as unknown as Record<string, unknown>)[section] as Row[]).find(r => r.id === id)
    if (!original) return
    const copy = JSON.parse(JSON.stringify(original)) as Row
    update(d => ({ ...d, [section]: [...(((d as unknown as Record<string, unknown>)[section] as Row[] | undefined) ?? []), copy] }))
    setMessage(`Copied ${noun} ${id} into this expansion. Change it in the list above.`)
  }
  function useBase(id: string): void {
    update(d => ({ ...d, [section]: (((d as unknown as Record<string, unknown>)[section] as Row[] | undefined) ?? []).filter(r => r.id !== id) }))
    setMessage(`This expansion now uses the base game's ${noun} ${id} again.`)
  }
  function remove(id: string): void {
    update(d => ({ ...d, remove: [...(d.remove ?? []), `${section}/${id}`] }))
    setMessage(`Removed ${noun} ${id} from the base game.`)
  }
  function bringBack(id: string): void {
    update(d => {
      const next = (d.remove ?? []).filter(x => x !== `${section}/${id}`)
      const n = { ...d }
      if (next.length === 0) delete n.remove; else n.remove = next
      return n
    })
    setMessage(`Brought back ${noun} ${id}.`)
  }

  return (
    <details className="dz-base">
      <summary>From the base game: {baseRows.length} {noun}{baseRows.length === 1 ? '' : 's'} (read only)</summary>
      <p className="sr-only" role="status" aria-live="polite">{message}</p>
      <ul className="dz-base-list" aria-label={`${noun}s from the base game`}>
        {baseRows.map(r => {
          const isRemoved = removed.has(`${section}/${r.id}`)
          const isReplaced = own.has(r.id)
          return (
            <li key={r.id} className="dz-base-row">
              <span className="dz-base-name">{r.id}{r.label && r.label !== r.id ? <span className="dz-base-label"> {r.label}</span> : null}</span>
              <span className="dz-tag">{isRemoved ? 'Removed here' : isReplaced ? 'Replaced here' : 'Kept as is'}</span>
              {!readOnly && (
                <span className="dz-base-tools">
                  {!isRemoved && !isReplaced && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => replace(r.id)}>Replace<span className="sr-only"> {noun} {r.id}</span></button>}
                  {!isRemoved && !isReplaced && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => remove(r.id)}>Remove<span className="sr-only"> {noun} {r.id}</span></button>}
                  {isReplaced && !isRemoved && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => useBase(r.id)}>Use the base version again<span className="sr-only"> for {noun} {r.id}</span></button>}
                  {isRemoved && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => bringBack(r.id)}>Bring back<span className="sr-only"> {noun} {r.id}</span></button>}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </details>
  )
}

/** Short tag for an element of an expansion that has the same id as a base element. */
export function replacesTag(def: GameDefinition, base: GameDefinition | null, section: ExpansionSection, id: string): string[] {
  if (!def.extends || !base || !id) return []
  return rowsOf(base, section).some(r => r.id === id) ? ['Replaces the base game\u2019s version'] : []
}
