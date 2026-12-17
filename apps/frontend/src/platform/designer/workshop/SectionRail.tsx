import { MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from './icons'
import { SECTION_IDS, SECTION_META, SectionId } from './sectionMap'

/** The section rail: six places, each a link (`aria-current="page"` on the one you are in). A dot shows where problems are. */
export function SectionRail({ current, problemsIn, hrefFor, onPick }: {
  current: SectionId
  problemsIn: Record<SectionId, number>
  hrefFor: (s: SectionId) => string
  onPick: (s: SectionId) => void
}) {
  return (
    <nav className="dz-sections" aria-label="Workshop sections">
      <ul>
        {SECTION_IDS.map(s => {
          const m = SECTION_META[s]
          const n = problemsIn[s]
          return (
            <li key={s}>
              <Link to={hrefFor(s)} replace className={`dz-section-link${s === current ? ' dz-on' : ''}`} aria-current={s === current ? 'page' : undefined}
                aria-keyshortcuts={`Control+Shift+${m.shortcut}`} title={`${m.label} (Ctrl+Shift+${m.shortcut})`}
                onClick={(e: MouseEvent<HTMLAnchorElement>) => { if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); onPick(s) }}>
                <Icon name={m.icon} />
                <span className="dz-section-word">{m.label}</span>
                <span className="dz-section-short" aria-hidden="true">{m.short}</span>
                {n > 0 && <span className="dz-section-dot" aria-hidden="true">{'\u25B2'} {n}</span>}
                {n > 0 && <span className="sr-only">, {n} problem{n === 1 ? '' : 's'}</span>}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
