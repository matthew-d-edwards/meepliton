import { BasicsTab } from '../../tabs/BasicsTab'
import { STARTERS } from '../recipes'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'
import './start-look-share.css'

/** A small picture for each way to start. Decorative: the card's title is its name. */
function StarterIcon({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {id === 'cards' && <><rect x="4" y="5" width="11" height="15" rx="2" /><path d="M9 3h8a2 2 0 0 1 2 2v12" /></>}
      {id === 'board' && <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18M15 3v18" /></>}
      {id === 'dice' && <><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="9" cy="9" r="1" /><circle cx="15" cy="15" r="1" /><circle cx="12" cy="12" r="1" /></>}
      {id === 'empty' && <path d="M12 5v14M5 12h14" />}
    </svg>
  )
}

/** Game: the basics (name, description, players) and, for a blank game, the ways to start. */
export function StartSection(props: SectionProps) {
  const { section, def, update, readOnly, isExample, starters } = props
  return (
    <>
      <SectionHeader section={section} />
      <div className="dz-slw">
        {readOnly && <p className="dz-slw-note" role="note">{isExample ? 'Example \u2014 make a copy to edit.' : 'Read only.'}</p>}

        {starters.visible && (
          <section className="dz-panel" aria-label="Ways to start">
            <ul className="dz-slw-cards dz-slw-starters">
              {STARTERS.map(s => (
                <li key={s.id}>
                  <button type="button" className="dz-slw-card dz-slw-starter dz-tap" data-starter={s.id} title={s.summary} onClick={() => starters.apply(s.id)}>
                    <StarterIcon id={s.id} />
                    <span className="dz-slw-card-title">{s.title}</span>
                  </button>
                </li>
              ))}
            </ul>
            {starters.error && <p className="dz-diag dz-diag-error" role="alert">Error: {starters.error}</p>}
            <div><button type="button" className="dz-quiet" onClick={starters.dismiss}>Skip</button></div>
          </section>
        )}

        <section className="dz-panel dz-slw-basics" aria-label="Game basics">
          <BasicsTab def={def} update={update} />
        </section>
      </div>
    </>
  )
}
