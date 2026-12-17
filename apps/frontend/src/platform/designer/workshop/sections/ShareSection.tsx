import { OptionsTab } from '../../tabs/OptionsTab'
import { SharingTab } from '../../tabs/SharingTab'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'

/** Share: who can see it, the options players choose, add-ons, and Play. (Stub: step 8 lays it out in two columns.) */
export function ShareSection({ section, gameId, def, update, readOnly, role, canShare, canMakeAddOn, dirty, errorCount, announce, sharing, addOn, play }: SectionProps) {
  return (
    <>
      <SectionHeader section={section} />
      <div className="dz-section-body dz-narrow">
        <section className="dz-panel" aria-labelledby="dz-share-who">
          <h3 id="dz-share-who" className="dz-panel-title">Who can see and play it</h3>
          {canShare
            ? <SharingTab definitionId={gameId} role={role === 'owner' ? 'owner' : 'editor'} visibility={sharing.visibility} allowCopy={sharing.allowCopy}
                onChanged={sharing.setLocal} dirty={dirty} errorCount={errorCount} announce={announce} />
            : <p>Only the owner and editors can change who sees this game.</p>}
        </section>
        <section className="dz-panel" aria-labelledby="dz-share-options">
          <h3 id="dz-share-options" className="dz-panel-title">Options, variants and add-ons</h3>
          <OptionsTab def={def} update={update} expansions={addOn.expansions} canMakeExpansion={canMakeAddOn}
            makingExpansion={addOn.making} onMakeExpansion={() => void addOn.make()} expansionError={addOn.error} />
        </section>
        <div className="dz-actions">
          <button type="button" className="btn btn-secondary dz-tap" disabled={play.playing} onClick={play.request}>{dirty && !readOnly ? 'Save and play' : 'Play now'}</button>
          {canMakeAddOn && <button type="button" className="btn btn-secondary dz-tap" onClick={addOn.ask}>Make an add-on{'\u2026'}</button>}
        </div>
      </div>
    </>
  )
}
