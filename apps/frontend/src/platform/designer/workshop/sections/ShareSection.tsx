import { OptionsTab } from '../../tabs/OptionsTab'
import { SharingTab } from '../../tabs/SharingTab'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'
import './start-look-share.css'

/** Share: who can see and copy it, people, options and add-ons, and Play now. */
export function ShareSection({ section, gameId, def, update, readOnly, isExample, role, canShare, canMakeAddOn, dirty, errorCount, announce, sharing, addOn, play }: SectionProps) {
  return (
    <>
      <SectionHeader section={section} />
      <div className="dz-slw dz-slw-wide">
        {play.error && <p className="dz-diag dz-diag-error" role="alert">Error: {play.error}</p>}
        <div className="dz-slw-two">
          <section className="dz-panel" aria-labelledby="dz-sh-who">
            <h3 id="dz-sh-who" className="dz-panel-title">Access</h3>
            {canShare
              ? <SharingTab definitionId={gameId} role={role === 'owner' ? 'owner' : 'editor'} visibility={sharing.visibility} allowCopy={sharing.allowCopy}
                  onChanged={sharing.setLocal} dirty={dirty} errorCount={errorCount} announce={announce} />
              : <p role="note" className="dz-slw-note">{isExample ? 'Example \u2014 make a copy to change.' : role === 'tester' ? 'Testers cannot change this.' : 'Owner and editors only.'}</p>}
          </section>
          <section className="dz-panel" aria-labelledby="dz-sh-options">
            <h3 id="dz-sh-options" className="dz-panel-title">Options and add-ons</h3>
            <OptionsTab def={def} update={update} expansions={addOn.expansions} canMakeExpansion={canMakeAddOn}
              makingExpansion={addOn.making} onMakeExpansion={addOn.ask} expansionError={addOn.error} />
            {!canMakeAddOn && <p className="dz-hint">{readOnly ? 'Copy first to make add-ons.' : 'Not from an add-on.'}</p>}
          </section>
        </div>
      </div>
    </>
  )
}
