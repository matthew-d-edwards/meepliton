import { BasicsTab } from '../../tabs/BasicsTab'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'
import './start-look-share.css'

/** Game: the basics (name, description, players). */
export function StartSection(props: SectionProps) {
  const { section, def, update, readOnly, isExample } = props
  return (
    <>
      <SectionHeader section={section} />
      <div className="dz-slw">
        {readOnly && <p className="dz-slw-note" role="note">{isExample ? 'Example \u2014 make a copy to edit.' : 'Read only.'}</p>}

        <section className="dz-panel dz-slw-basics" aria-label="Game basics">
          <BasicsTab def={def} update={update} />
        </section>
      </div>
    </>
  )
}
