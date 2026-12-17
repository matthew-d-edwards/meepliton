import type { Diagnostic } from '../../engine/types'
import { tabForPath } from './context'
import { SettingNote } from './ui'

const TAB_NAMES = { basics: 'Basics', options: 'Options & variants', pieces: 'Pieces & places', rules: 'Rules', look: 'Look', test: 'Test', sharing: 'Sharing', json: 'JSON' } as const

export function sortDiagnostics(items: Diagnostic[]): Diagnostic[] {
  return items.slice().sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'error' ? -1 : 1
    return a.path.localeCompare(b.path)
  })
}

export function ProblemsList({ items, onJump }: { items: Diagnostic[]; onJump: (path: string) => void }) {
  return (
    <ul className="dz-problems">
      {sortDiagnostics(items).map((d, i) => (
        <li key={`${d.path}|${d.message}|${i}`}>
          <button type="button" className={`dz-problem dz-problem-${d.severity}`} onClick={() => onJump(d.path)}>
            <span aria-hidden="true">{d.severity === 'error' ? '\u2716 ' : '\u25B2 '}</span>
            <span className="dz-problem-where">
              {d.severity === 'error' ? 'Error' : 'Warning'} in {d.path ? `${TAB_NAMES[tabForPath(d.path)]}, ${d.path}` : 'the game'}:
            </span>{' '}
            {d.message}
            <SettingNote d={d} />
          </button>
        </li>
      ))}
    </ul>
  )
}

interface PanelProps { items: Diagnostic[]; onJump: (path: string) => void; onClose: () => void }

export function ProblemsPanel({ items, onJump, onClose }: PanelProps) {
  return (
    <aside className="dz-problems-panel" aria-label="Problems">
      <div className="dz-problems-head">
        <h2 className="dz-section-title">Problems ({items.length})</h2>
        <button type="button" className="dz-icon-btn" aria-label="Close problems" onClick={onClose}>{'\u2715'}</button>
      </div>
      <ProblemsList items={items} onJump={onJump} />
    </aside>
  )
}
