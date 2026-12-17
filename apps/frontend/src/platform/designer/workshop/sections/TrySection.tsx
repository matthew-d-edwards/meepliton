import { TestTab } from '../../tabs/TestTab'
import { Fold } from '../Inspector'
import { TryTable } from '../TryTable'
import { VariantBar } from '../VariantBar'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'

/**
 * Try it: the test table. Opening the section starts a try (the shell does that), and leaving it stops.
 * (Stub: step 7 gives the table the whole screen and moves the controls into the toolbar.)
 */
export function TrySection({ section, def, base, settings, trying, check, goSection, dirty, readOnly, validateNow, play, jumpToProblem, announce }: SectionProps) {
  const stuck = check.entries.filter(e => e.kind === 'stuck')
  return (
    <>
      <SectionHeader section={section} />
      <div className="dz-section-body">
        <VariantBar options={settings.options} values={settings.values} onChange={settings.setValue}
          expansions={settings.addOns} ticked={settings.ticked} onToggleExpansion={settings.toggleAddOn}
          note={def.extends ? `This add-on is always switched on. The table shows it together with ${base?.meta.name ?? 'its base game'}.` : undefined} />
        {stuck.length > 0 && (
          <div className="dz-stale dz-stuckbanner">
            <span aria-hidden="true">{'\u2716'} </span><strong>This game can get stuck.</strong> {stuck.map(e => e.text).join(' ')}{' '}
            <button type="button" className="dz-link-btn" disabled={check.finding} onClick={() => check.showMeOne(stuck[0]?.players ?? trying.players)}>{check.finding ? 'Looking\u2026' : 'Show me one'}</button>
          </div>
        )}
        <TryTable def={def} t={trying.state} seats={trying.state.response?.players ?? trying.players} onLeave={() => goSection('board')}
          players={trying.players} playerRange={trying.playerRange} onPlayers={trying.setPlayers} onJump={trying.jumpToSource} />
        <Fold title="Check the game" defaultOpen={false}>
          <TestTab def={def} options={settings.options} dirty={dirty} readOnly={readOnly} validateNow={validateNow}
            onPlay={play.request} playing={play.playing} playError={play.error} onJump={jumpToProblem} announce={announce} />
        </Fold>
      </div>
    </>
  )
}
