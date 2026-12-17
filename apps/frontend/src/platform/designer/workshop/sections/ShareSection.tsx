import { OptionsTab } from '../../tabs/OptionsTab'
import { SharingTab } from '../../tabs/SharingTab'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'
import './start-look-share.css'

/** Share: who can see and copy it, invite people, ways to play and add-ons, and Play now. */
export function ShareSection({ section, gameId, def, update, readOnly, isExample, role, canShare, canMakeAddOn, dirty, errorCount, announce, sharing, addOn, play }: SectionProps) {
  const why = isExample ? 'This is an example \u2014 make a copy to change it.' : role === 'tester' ? 'You are a tester, so you can play this game but not change it.' : 'Only the owner and editors can change who sees this game.'
  return (
    <>
      <SectionHeader section={section} />
      <div className="dz-slw dz-slw-wide">
        {readOnly && <p className="dz-slw-note" role="note">{why}</p>}
        <div className="dz-slw-two">
          <section className="dz-panel" aria-labelledby="dz-share-who">
            <h3 id="dz-share-who" className="dz-panel-title">Who can see it, copy it and help</h3>
            <p className="dz-hint">Choose if the game is private or public, let people copy it, and invite friends to edit or test it.</p>
            {canShare
              ? <SharingTab definitionId={gameId} role={role === 'owner' ? 'owner' : 'editor'} visibility={sharing.visibility} allowCopy={sharing.allowCopy}
                  onChanged={sharing.setLocal} dirty={dirty} errorCount={errorCount} announce={announce} />
              : <p role="note">{isExample ? 'This is an example \u2014 make a copy to change who sees it.' : 'Only the owner and editors can change who sees this game.'}</p>}
          </section>
          <section className="dz-panel" aria-labelledby="dz-share-options">
            <h3 id="dz-share-options" className="dz-panel-title">Ways to play and add-ons</h3>
            <p className="dz-hint">Ways to play are choices the host makes before a game starts. Add-ons are extra rules and pieces that sit on top of this game.</p>
            <OptionsTab def={def} update={update} expansions={addOn.expansions} canMakeExpansion={canMakeAddOn}
              makingExpansion={addOn.making} onMakeExpansion={() => void addOn.make()} expansionError={addOn.error} />
            {!canMakeAddOn && <p className="dz-hint">{readOnly ? 'Add-ons can be made once you have your own copy.' : 'Add-ons cannot be made from an add-on.'}</p>}
          </section>
        </div>
        <section className="dz-panel" aria-labelledby="dz-share-play">
          <h3 id="dz-share-play" className="dz-panel-title">Play it now</h3>
          <p className="dz-hint">Open a real table with this game, so you can play it with friends.</p>
          {play.error && <p className="dz-diag dz-diag-error" role="alert">Error: {play.error}</p>}
          <div><button type="button" className="btn btn-secondary dz-tap" disabled={play.playing} onClick={play.request}>{dirty && !readOnly ? 'Save and play' : 'Play now'}</button></div>
        </section>
      </div>
    </>
  )
}
