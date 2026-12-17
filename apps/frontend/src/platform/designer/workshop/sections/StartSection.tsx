import { BasicsTab } from '../../tabs/BasicsTab'
import { RECIPES, STARTERS } from '../recipes'
import { StartChecklist } from '../StartChecklist'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'
import './start-look-share.css'

/** Start: the front door. Starters for a blank game, the basics, what is left to do, and ready-made patterns. */
export function StartSection(props: SectionProps) {
  const { section, def, update, readOnly, isExample, openRecipes, starters } = props
  const blank = starters.visible
  return (
    <>
      <SectionHeader section={section} />
      <div className="dz-slw">
        {readOnly && <p className="dz-slw-note" role="note">{isExample ? 'This is an example \u2014 make a copy to change it.' : 'You can look at this game, but not change it.'}</p>}

        {blank && (
          <section className="dz-panel" aria-labelledby="dz-start-how">
            <h3 id="dz-start-how" className="dz-panel-title">How would you like to start?</h3>
            <p className="dz-hint">Pick one and the table is set up for you. You can change everything afterwards, and undo it.</p>
            <ul className="dz-slw-cards" aria-label="Ways to start">
              {STARTERS.map(s => (
                <li key={s.id}>
                  <button type="button" className="dz-slw-card dz-tap" data-starter={s.id} onClick={() => starters.apply(s.id)}>
                    <span className="dz-slw-card-title">{s.title}</span>
                    <span className="dz-slw-card-sum">{s.summary}</span>
                  </button>
                </li>
              ))}
            </ul>
            {starters.error && <p className="dz-diag dz-diag-error" role="alert">Error: {starters.error}</p>}
            <div><button type="button" className="dz-quiet" onClick={starters.dismiss}>Not now, I will build it myself</button></div>
          </section>
        )}

        <div className="dz-slw-two">
          <section className="dz-panel" aria-labelledby="dz-start-basics">
            <h3 id="dz-start-basics" className="dz-panel-title">The basics</h3>
            <p className="dz-hint">The name and short description players see, and how many can play.</p>
            <BasicsTab def={def} update={update} />
          </section>
          <StartChecklist {...props} />
        </div>

        <section className="dz-panel" aria-labelledby="dz-start-patterns">
          <h3 id="dz-start-patterns" className="dz-panel-title">Add a ready-made pattern</h3>
          <p className="dz-hint">{readOnly ? 'Patterns can be added once you have your own copy.' : 'Pick a pattern, answer a question or two, and it is added for you in one step you can undo.'}</p>
          <ul className="dz-slw-cards dz-slw-small" aria-label="Ready-made patterns">
            {RECIPES.map(r => (
              <li key={r.id}>
                <button type="button" className="dz-slw-card dz-tap" disabled={readOnly} data-recipe={r.id} onClick={() => openRecipes(r.id)}>
                  <span className="dz-slw-card-title">{r.title}</span>
                  <span className="dz-slw-card-sum">{r.summary}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
