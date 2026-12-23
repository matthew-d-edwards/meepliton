import type { Diagnostic } from '../../engine/types'
import { SettingNote } from './ui'

function sortDiagnostics(items: Diagnostic[]): Diagnostic[] {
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
              {d.severity === 'error' ? 'Error' : 'Warning'} in {d.path || 'the game'}:
            </span>{' '}
            {d.message}
            <SettingNote d={d} />
          </button>
        </li>
      ))}
    </ul>
  )
}
