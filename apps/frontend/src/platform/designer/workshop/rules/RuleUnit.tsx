// One card for every standing rule, in three rows: When (an event from a short menu), If (subject, test, value) and Do (the steps).
// The event says what the rule reacts to and what it can see; "a card is played" is a `moved` rule, so If and Do can use the card.
import { useMemo, useState } from 'react'
import { PHASE_EVENT_WORDS, isPhaseEvent, phaseEventsFor } from '../../../../engine/phaseRules'
import type { Expr, GameDefinition, PhaseDef, PhaseRuleDef, RuleDef } from '../../../../engine/types'
import { fieldId, useFieldDiagnostics } from '../../context'
import { RuleFields } from '../../slots/RuleFields'
import { DiagnosticList, InfoButton } from '../../ui'
import { TextField } from '../../fields'
import { WatchValue } from '../WatchValue'
import { Picker } from '../Picker'
import { fromEntries } from '../pickerModel'
import { ThingChips } from '../drawer/ThingChips'
import { whenMenu } from '../sentence/objectMenu'
import { CondCard, ScriptCard } from '../sentence/Cards'
import { FineScope, FineTune } from '../sentence/FineTune'
import { envForRule, watchKindOf } from '../sentence/env'
import { andJoin } from '../sentence/ast'
import {
  EventChoice, EventRead, choiceOf, eventWords, eventWordsFor, otherWords, pieceNoun, providesText, readEvent, retitled, sameFamily, writeEvent,
} from './events'
import './rules.css'

export { FineTune }

/** One rule, whoever it belongs to: a game rule, or a rule written on a stage (`phase`, which allows only that stage's own events). */
export function RuleUnit({ def, path: p, rule, phase, onChange: upd, readOnly }: {
  def: GameDefinition; path: string; rule: RuleDef | PhaseRuleDef; phase?: PhaseDef; onChange: (r: RuleDef) => void; readOnly: boolean
}) {
  const r = rule as RuleDef
  const noun = pieceNoun(def)
  const ev = useMemo(() => readEvent(def, r), [def, r])
  const env = { ...envForRule(def, r), eventWords: eventWordsFor(ev.id, noun) }
  const known = ev.id !== 'other'
  // The condition rows write through the event, so the event's own part of `if` is kept.
  const setRest = (rest: EventRead['rest']): void => upd(known ? writeEvent(r, choiceOf(ev), rest, def) : { ...r, if: rest ?? '' })
  // The title follows the event unless the designer gave the rule a name of their own.
  const pick = (c: EventChoice, rest?: EventRead['rest']): void => upd(retitled(def, writeEvent(r, c, rest !== undefined ? rest : ev.id !== 'other' && sameFamily(ev.id, c.id) ? ev.rest : undefined, def), known ? choiceOf(ev) : null, c))
  const isAlways = ev.id === 'always' || r.on === 'always'
  const isCheck = ev.id === 'refuse' || r.on === 'check'
  return (
    <FineScope><div className="dz-ru">
      <ThingChips of={r} line={r.id} />
      <WhenRow path={p} def={def} rule={r} ev={ev} noun={noun} phase={phase} readOnly={readOnly} onPick={pick} onRule={upd} />
      <CondCard path={`${p}.if`} label="If" optional={!isAlways && !isCheck} env={env} ro={readOnly}
        hint={isAlways ? 'Checked all the time. The Do steps must make it false again, or it fires until a limit is reached.' : isCheck ? 'The move is refused while this is true.' : undefined}
        value={ev.rest} onChange={v => setRest(v)} />
      {isCheck
        ? <TextField path={`${p}.deny`} label="Refuse with" value={r.deny ?? ''} onChange={v => upd({ ...r, deny: v })} />
        : <ScriptCard path={`${p}.do`} label="Do" env={env} ro={readOnly} value={r.do} onChange={v => upd({ ...r, do: v ?? [] })} lift={steps => {
          // "If\u2026" picked before there is any step is the rule's own condition: it goes in If, not inside Do.
          const only = steps.length === 1 ? steps[0] : null
          if (only?.op !== 'if' || only.then.length > 0 || only.else || r.do?.length) return false
          setRest((ev.rest ? andJoin([ev.rest as Expr, only.cond]) : only.cond) as EventRead['rest'])
          return true
        }} />}
      <FineTune open={!known} focusPath={known ? `${p}.do` : undefined}><RuleFields path={p} rule={r} phase={phase} onChange={upd} /></FineTune>
    </div></FineScope>
  )
}

function WhenRow({ path: p, def, rule: r, ev, noun, phase, readOnly, onPick, onRule }: {
  path: string; def: GameDefinition; rule: RuleDef; ev: EventRead; noun: string; phase?: PhaseDef; readOnly: boolean
  onPick: (c: EventChoice, rest?: EventRead['rest']) => void; onRule: (r: RuleDef) => void
}) {
  const onDiags = useFieldDiagnostics(`${p}.on`)
  const timerDiags = useFieldDiagnostics(`${p}.timer`)
  const bad = [...onDiags, ...timerDiags].some(d => d.severity === 'error')
  const cur = choiceOf(ev)
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  // The same object-first list the Rules header's "When\u2026" opens: each object of the game with what it raises.
  const { entries, byId } = useMemo(() => whenMenu(def), [def])
  const nodes = useMemo(() => fromEntries(entries), [entries])
  const phaseList = phase ? phaseEventsFor(phase) : []
  return (
    <section className={`dz-card dz-ru-when${bad ? ' dz-card-bad' : ''}`} aria-label="When">
      <div className="dz-card-label-row"><h4 className="dz-card-label">When</h4><InfoButton label="About this event" text={providesText(ev.id, noun)} /></div>
      <div className="dz-ru-line">
        {phase ? (
          <select id={fieldId(`${p}.on`)} className="dz-sl" aria-label="When this happens" disabled={readOnly} value={ev.id}
            onChange={e => onPick({ id: e.target.value as EventChoice['id'] })}>
            {phaseList.map(id => <option key={id} value={id}>{PHASE_EVENT_WORDS[id]}</option>)}
          </select>
        ) : (
          <button id={fieldId(`${p}.on`)} type="button" className="dz-sl dz-ru-event" aria-haspopup="listbox" aria-expanded={at !== null} aria-label="When this happens" disabled={readOnly}
            onClick={e => { const b = e.currentTarget.getBoundingClientRect(); setAt({ x: b.left, y: b.bottom + 4 }) }}>
            {ev.id === 'other' ? `Another: ${otherWords(r)}` : eventWords(def, ev).phrase}<span aria-hidden="true"> {'\u25BE'}</span>
          </button>
        )}
        {at && (
          <Picker title="When" nodes={nodes} at={at}
            onPick={n => { setAt(null); const w = byId.get(n.id); if (w?.choice) onPick(w.choice, w.rest) }}
            onClose={() => setAt(null)} />
        )}
        {isPhaseEvent(ev.id) && !phase && (
          <select className="dz-sl" aria-label="Which stage" disabled={readOnly} value={r.phase ?? ''} onChange={e => { const n = { ...r }; if (e.target.value) n.phase = e.target.value; else delete n.phase; onRule(n) }}>
            <option value="">Any stage</option>
            {def.phases.map(x => <option key={x.id} value={x.id}>{x.label || x.id}</option>)}
          </select>
        )}
        {ev.id === 'clock' && (
          <input className="dz-sl dz-sl-input" type="text" aria-label="Clock name" value={cur.timer ?? ''} readOnly={readOnly}
            autoComplete="off" spellCheck={false} onChange={e => onPick({ ...cur, timer: e.target.value })} />
        )}
      </div>
      {ev.id === 'changes' && (ev.of === undefined || watchKindOf(def, ev.of) === 'expr') && <WatchValue path={p} def={def} rule={r} onChange={onRule} mode="sentence" />}
      <DiagnosticList items={[...onDiags, ...timerDiags]} />
    </section>
  )
}
