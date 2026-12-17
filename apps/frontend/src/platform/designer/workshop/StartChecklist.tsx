import type { GameDefinition } from '../../../engine/types'
import { GAME } from './model'
import { isBlankTemplate } from './recipes'
import type { SectionProps } from './sections'

export interface ChecklistItem {
  id: string
  /** What to do, in plain words (the done wording when `done`). */
  text: string
  done: boolean
  /** Where the link goes, said for screen readers ("Go to Rules"). */
  where: string
  go: () => void
}

/** True when any rule, action, routine or stage in the game says how it ends. */
function hasEnd(def: GameDefinition): boolean {
  if (def.result?.score) return true
  const text = JSON.stringify([def.rules ?? [], def.actions, def.procedures ?? [], def.phases])
  return text.includes('endGame')
}

/** What is left to do, computed from the definition, the problems and whether Try it was opened. No stored state. */
export function checklistItems(p: Pick<SectionProps, 'def' | 'diagnostics' | 'errorCount' | 'tried' | 'sharing' | 'goSection' | 'select' | 'jumpToProblem'>): ChecklistItem[] {
  const { def } = p
  /** The blank template carries a placeholder piece and action; they do not count as the person's own work. */
  const blank = isBlankTemplate(def)
  const firstError = p.diagnostics.find(d => d.severity === 'error')
  const items: ChecklistItem[] = [
    { id: 'name', text: def.meta.name.trim() ? 'Name the game' : 'Give the game a name', done: def.meta.name.trim().length > 0, where: 'the name field', go: () => p.select(GAME, 'meta.name') },
    { id: 'pieces', text: 'Add a board or pieces', done: !blank && (def.components.length > 0 || (def.boards ?? []).length > 0), where: 'Board & pieces', go: () => p.goSection('board') },
    { id: 'action', text: 'Add at least one action', done: !blank && def.actions.length > 0, where: 'Rules', go: () => p.goSection('rules') },
    { id: 'end', text: 'Say how the game ends', done: !blank && hasEnd(def), where: 'Rules', go: () => p.goSection('rules') },
    {
      id: 'problems',
      text: p.errorCount === 0 ? 'No problems to fix' : p.errorCount === 1 ? 'Fix 1 problem' : `Fix ${p.errorCount} problems`,
      done: p.errorCount === 0, where: 'the first problem',
      go: () => { if (firstError) p.jumpToProblem(firstError.path) },
    },
    { id: 'try', text: 'Try it once', done: p.tried, where: 'Try it', go: () => p.goSection('try') },
    { id: 'share', text: 'Share or play', done: p.sharing.visibility === 'public', where: 'Share', go: () => p.goSection('share') },
  ]
  return items
}

/** The "What is left to do" list: each line is a link that goes to the right place; a tick or a circle says if it is done. */
export function StartChecklist(props: SectionProps) {
  const items = checklistItems(props)
  const left = items.filter(i => !i.done).length
  return (
    <section className="dz-panel dz-slw-checklist" aria-labelledby="dz-start-left">
      <h3 id="dz-start-left" className="dz-panel-title">What is left to do</h3>
      <p className="dz-hint">{left === 0 ? 'Everything is done. Nice work.' : left === 1 ? 'One thing to go.' : `${left} things to go.`}</p>
      <ul className="dz-slw-list">
        {items.map(i => (
          <li key={i.id} className="dz-slw-item" data-done={i.done ? 'true' : 'false'} data-check={i.id}>
            <span className="dz-slw-mark" aria-hidden="true">{i.done ? '\u2713' : '\u25CB'}</span>
            <button type="button" className="dz-slw-link" onClick={i.go} aria-label={`${i.done ? 'Done: ' : 'To do: '}${i.text}. Go to ${i.where}.`}>
              <span>{i.text}</span>
              <span className="dz-slw-go" aria-hidden="true">{'\u2192'}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
