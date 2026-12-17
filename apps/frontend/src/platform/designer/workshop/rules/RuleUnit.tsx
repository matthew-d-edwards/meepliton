// One card for every standing rule, in three rows: When (an event from a short menu), If (subject, test, value) and Do (the steps).
// The event says what the rule reacts to and what it can see; "a card is played" is a `moved` rule, so If and Do can use the card.
import { ReactNode, useMemo } from 'react'
import type { GameDefinition, RuleDef } from '../../../../engine/types'
import { fieldId, useFieldDiagnostics } from '../../context'
import { RuleFields, timerNames } from '../../slots/RuleFields'
import { DiagnosticList, InfoButton } from '../../ui'
import { TextField } from '../../fields'
import { WatchValue } from '../WatchValue'
import { CondCard, ScriptCard } from '../sentence/Cards'
import { envForRule } from '../sentence/env'
import { spaced } from '../sentence/words'
import {
  EVENT_MENU, EventChoice, EventId, EventRead, choiceOf, eventLabel, eventWordsFor, otherWords, pieceNoun, providesText, readEvent, sameFamily, spaceProps, startChoice, writeEvent,
} from './events'
import './rules.css'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

/** The fold at the foot of a card: the old form with every field. Closed unless the card has a trigger the menu cannot show. */
export function FineTune({ open, children }: { open?: boolean; children: ReactNode }) {
  return (
    <details className="dz-ru-fine" open={open}>
      <summary>Fine-tune</summary>
      <div className="dz-ru-fine-body">{children}</div>
    </details>
  )
}

const GROUPS = [...new Set(EVENT_MENU.map(e => e.group))]

export function RuleUnit({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const r = (def.rules ?? [])[i]
  const p = `rules[${i}]`
  const noun = pieceNoun(def)
  const ev = useMemo(() => readEvent(def, r), [def, r])
  const timers = useMemo(() => timerNames(def), [def])
  const upd = (n: RuleDef): void => update(d => ({ ...d, rules: (d.rules ?? []).map((x, j) => (j === i ? n : x)) }))
  const env = { ...envForRule(def, r), eventWords: eventWordsFor(ev.id, noun) }
  const known = ev.id !== 'other'
  // The condition rows write through the event, so the event's own part of `if` is kept.
  const setRest = (rest: EventRead['rest']): void => upd(known ? writeEvent(r, choiceOf(ev), rest) : { ...r, if: rest ?? '' })
  const pick = (c: EventChoice): void => upd(writeEvent(r, c, ev.id !== 'other' && sameFamily(ev.id, c.id) ? ev.rest : undefined))
  const isAlways = ev.id === 'always' || r.on === 'always'
  const isCheck = ev.id === 'refuse' || r.on === 'check'
  return (
    <div className="dz-ru">
      <WhenRow path={p} def={def} rule={r} ev={ev} noun={noun} timers={timers} readOnly={readOnly} onPick={pick} onRule={upd} />
      <CondCard path={`${p}.if`} label="If" optional={!isAlways && !isCheck} env={env} ro={readOnly}
        hint={isAlways ? 'Checked all the time. The Do steps must make it false again, or it fires until a limit is reached.' : isCheck ? 'The move is refused while this is true.' : undefined}
        value={ev.rest} onChange={v => setRest(v)} />
      {isCheck
        ? <TextField path={`${p}.deny`} label="Refuse with" value={r.deny ?? ''} onChange={v => upd({ ...r, deny: v })} />
        : <ScriptCard path={`${p}.do`} label="Do" env={env} ro={readOnly} value={r.do} onChange={v => upd({ ...r, do: v ?? [] })} />}
      <FineTune open={!known}><RuleFields path={p} rule={r} onChange={upd} /></FineTune>
    </div>
  )
}

function WhenRow({ path: p, def, rule: r, ev, noun, timers, readOnly, onPick, onRule }: {
  path: string; def: GameDefinition; rule: RuleDef; ev: EventRead; noun: string; timers: string[]; readOnly: boolean
  onPick: (c: EventChoice) => void; onRule: (r: RuleDef) => void
}) {
  const onDiags = useFieldDiagnostics(`${p}.on`)
  const timerDiags = useFieldDiagnostics(`${p}.timer`)
  const bad = [...onDiags, ...timerDiags].some(d => d.severity === 'error')
  const props = spaceProps(def)
  const places = def.zones.filter(z => z.scope === 'shared' && z.id)
  const cur = choiceOf(ev)
  const menu = EVENT_MENU.filter(m => m.id !== 'lands' || props.length > 0 || ev.id === 'lands')
  return (
    <section className={`dz-card dz-ru-when${bad ? ' dz-card-bad' : ''}`} aria-label="When">
      <div className="dz-card-label-row"><h4 className="dz-card-label">When</h4><InfoButton label="About this event" text={providesText(ev.id, noun)} /></div>
      <div className="dz-ru-line">
        <select id={fieldId(`${p}.on`)} className="dz-sl" aria-label="When this happens" disabled={readOnly} value={ev.id}
          onChange={e => { const id = e.target.value as EventId; if (id !== 'other') onPick(startChoice(def, id, timers, cur)) }}>
          {ev.id === 'other' && <option value="other">{`Another: ${otherWords(r)}`}</option>}
          {GROUPS.map(g => (
            <optgroup key={g} label={g}>
              {menu.filter(m => m.group === g).map(m => <option key={m.id} value={m.id}>{eventLabel(m.id, noun)}</option>)}
            </optgroup>
          ))}
        </select>
        {(ev.id === 'arrives' || ev.id === 'leaves') && (
          <select className="dz-sl" aria-label="Which place" disabled={readOnly} value={cur.place ?? ''} onChange={e => onPick({ ...cur, place: e.target.value })}>
            {!places.some(z => z.id === cur.place) && <option value={cur.place ?? ''}>{cur.place || 'Choose a place'}</option>}
            {places.map(z => <option key={z.id} value={z.id}>{z.label || z.id}</option>)}
          </select>
        )}
        {ev.id === 'lands' && (
          <select className="dz-sl" aria-label="Which kind of space" disabled={readOnly} value={cur.prop ?? ''} onChange={e => onPick({ ...cur, prop: e.target.value })}>
            {!props.includes(cur.prop ?? '') && <option value={cur.prop ?? ''}>{cur.prop ? spaced(cur.prop) : 'Choose'}</option>}
            {props.map(k => <option key={k} value={k}>{spaced(k)}</option>)}
          </select>
        )}
        {(ev.id === 'done' || ev.id === 'refuse') && (
          <select className="dz-sl" aria-label="Which move" disabled={readOnly} value={cur.action ?? ''} onChange={e => onPick({ ...cur, action: e.target.value })}>
            <option value="">Any move</option>
            {!def.actions.some(a => a.id === cur.action) && cur.action && <option value={cur.action}>{cur.action}</option>}
            {def.actions.filter(a => a.id).map(a => <option key={a.id} value={a.id}>{a.label || a.id}</option>)}
          </select>
        )}
        {ev.id === 'clock' && (
          <>
            <input className="dz-sl dz-sl-input" type="text" aria-label="Clock name" list={`${fieldId(`${p}.timer`)}-list`} value={cur.timer ?? ''} readOnly={readOnly}
              autoComplete="off" spellCheck={false} onChange={e => onPick({ ...cur, timer: e.target.value })} />
            <datalist id={`${fieldId(`${p}.timer`)}-list`}>{timers.map(t => <option key={t} value={t} />)}</datalist>
          </>
        )}
      </div>
      {ev.id === 'changes' && <WatchValue path={p} def={def} rule={r} onChange={onRule} mode="sentence" />}
      <DiagnosticList items={[...onDiags, ...timerDiags]} />
    </section>
  )
}
