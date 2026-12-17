import { ScriptCard } from '../sentence/Cards'
import { baseEnv } from '../sentence/env'
import { ComfortFold, ComfortSettings } from '../ComfortCard'
import { ExprSlot } from '../../slots/RuleSlot'
import { FlowStrip } from '../FlowStrip'
import { Outline } from '../LeftRail'
import type { ThingKind } from '../model'
import { AddMenu } from './AddMenu'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'

const KINDS: ThingKind[] = ['stage', 'action', 'rule', 'prompt', 'value', 'routine', 'calc']

/** Rules: stages, actions, rules, values, questions, routines, calculations, setup, scoring and turn comfort. (Stub: step 6 builds the real screen.) */
export function RulesSection({ section, def, update, readOnly }: SectionProps) {
  return (
    <>
      <SectionHeader section={section}>
        <AddMenu groups={['Ready-made patterns', 'Values, stages and actions', 'Calculations, routines and rules', 'How players do it', 'Questions', 'Turn comfort']} />
      </SectionHeader>
      <div className="dz-rules-layout">
        <div className="dz-things dz-rules-list"><Outline kinds={KINDS} showGame={false} /></div>
        <div className="dz-rules-main">
          <FlowStrip />
          <ComfortFold defaultOpen={false}><ComfortSettings def={def} update={update} /></ComfortFold>
          <section className="dz-panel" aria-labelledby="dz-rules-setup">
            <h3 id="dz-rules-setup" className="dz-panel-title">Setup and scoring</h3>
            <ScriptCard path="setup" label="When the game starts" optional env={baseEnv(def)} ro={readOnly} value={def.setup} onChange={v => update(d => ({ ...d, setup: v }))} hint="Runs once at the start: shuffle, deal, set starting values." />
            <ExprSlot path="result.score" label="Final score for each player" optional value={def.result?.score} params={['player']}
              hint="Optional. Used for rankings, for example player.points"
              onChange={v => update(d => { const n = { ...d }; if (v === undefined) delete n.result; else n.result = { ...(d.result ?? {}), score: v }; return n })} />
          </section>
        </div>
      </div>
    </>
  )
}
