import { BasicsTab } from '../../tabs/BasicsTab'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'

/** Start: the basics and the ready-made patterns. (Stub: step 8 adds the starters and the checklist.) */
export function StartSection({ section, def, update, readOnly, openRecipes }: SectionProps) {
  return (
    <>
      <SectionHeader section={section} />
      <div className="dz-section-body dz-narrow">
        <section className="dz-panel" aria-labelledby="dz-start-basics">
          <h3 id="dz-start-basics" className="dz-panel-title">The basics</h3>
          <BasicsTab def={def} update={update} />
        </section>
        <section className="dz-panel" aria-labelledby="dz-start-patterns">
          <h3 id="dz-start-patterns" className="dz-panel-title">Add a ready-made pattern</h3>
          <p className="dz-hint">Deal cards, take turns, draw, play a card, score, bid, roll a die.</p>
          <button type="button" className="btn btn-secondary dz-tap" disabled={readOnly} onClick={() => openRecipes()}>Choose a pattern{'\u2026'}</button>
        </section>
      </div>
    </>
  )
}
