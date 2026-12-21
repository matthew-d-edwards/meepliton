// Rules: the whole game in play order, one line each. Game start, then each step of the turn with its moves, then what happens during the game
// (the When rules), then the end. A line is a move, rule or start-up step as the sentence the thing's panel shows; clicking it opens the same
// editor in place. Values, questions and calculations are listed last. The Add button in the header makes new ones.
import { ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { phaseScript } from '../../../../engine/phaseRules'
import type { Expr, GameDefinition, PhaseDef } from '../../../../engine/types'
import { NumberCard, ScriptCard } from '../sentence/Cards'
import { baseEnv } from '../sentence/env'
import { ComfortSettings } from '../ComfortCard'
import { useDesigner } from '../../context'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import type { DropData } from '../dnd'
import { MoveLine, RuleLine, Line, SetupLine, useSetup } from '../drawer/Lines'
import { buildFlow, moveStage, appendAfter, type EditResult } from '../flow/flowModel'
import { PromptSentenceView } from '../PromptCards'
import { CalcSentenceView, RoutineSentenceView, StageSentenceView } from '../RuleCards'
import { useStageLine } from '../RuleCard'
import { GAME, Thing, ThingKind, ThingRow, listThings, thingKey } from '../model'
import { GameEndBlocks } from '../blocks/GameEnd'
import { Library, openLibrary } from '../blocks/Library'
import { blocksOf } from '../blocks/blockModel'
import { humanName } from '../rules/addWhen'
import { RulesAdd } from '../drawer/RulesAdd'
import { ValueDetails } from '../drawer/ValueDetails'
import { applyFix, problemsOf } from '../problemWords'
import '../problems.css'
import { overviewOf } from './overviewModel'
import { SectionHeader } from './SectionHeader'
import { StepNext, StepWho, whoOf } from './StepPanel'
import type { SectionProps } from './index'
import './rules.css'

type Update = SectionProps['update']
const OPENS: ReadonlySet<ThingKind> = new Set<ThingKind>(['stage', 'action', 'rule', 'value', 'prompt', 'routine', 'calc'])
const LATER = 6

/** A jump to a field of the game's start, end or comfort settings is handled once, even if Rules was not on screen when it was made. */
let handledNonce = -1

/** The line a definition path lives on, for the three places that are not things. */
function pseudoForPath(path: string): string | null {
  if (/^setup\b/.test(path)) return 'setup'
  if (/^result\b/.test(path)) return 'end'
  if (/^meta\.(undo|confirm|endTurn|endMode)\b/.test(path)) return 'comfort'
  return null
}

type Toggle = (key: string, thing?: Thing) => void
interface Shared { def: GameDefinition; update: Update; open: string | null; toggle: Toggle; readOnly: boolean }

/** A list heading with the lines under it. */
function Group({ title, children, count }: { title: string; children: ReactNode; count?: number }) {
  const id = useId()
  if (count === 0) return null
  return (
    <section className="dz-ov-group" aria-labelledby={id}>
      <h3 className="dz-dr-head" id={id}>{title}</h3>
      <ul className="dz-tr-lines">{children}</ul>
    </section>
  )
}

function Start({ s }: { s: Shared }) {
  const ws = useWorkshop()
  const setup = useSetup(s.update)
  const editing = s.open === 'setup'
  const count = setup?.steps.length ?? 0
  if (!setup || (count === 0 && s.readOnly)) return null
  return (
    <section className="dz-ov-group" aria-label="Game start">
      <div className="dz-tr-head">
        <h3 className="dz-dr-head">Game start</h3>
        {!s.readOnly && <button type="button" className="dz-icon-btn dz-tr-plus" aria-expanded={editing} aria-label={editing ? 'Done editing the start' : 'Edit the start'} title={editing ? 'Done' : 'Edit the start'} onClick={() => s.toggle('setup')}>{editing ? '\u2713' : '+'}</button>}
      </div>
      {editing
        ? <div className="dz-tr-body dz-form"><ScriptCard path="setup" label="Setup steps" optional env={baseEnv(ws.def)} ro={s.readOnly} value={ws.def.setup} onChange={v => s.update(d => ({ ...d, setup: v }))} /></div>
        : <ul className="dz-tr-lines">{setup.steps.map((_, i) => <SetupLine key={i} setup={setup} i={i} open={s.open === `setup:${i}`} onToggle={() => s.toggle(`setup:${i}`)} />)}</ul>}
    </section>
  )
}

/** A step's own settings, opened from its line: who acts, the clock, where play goes next, what is added or taken from it. */
function StepSettings({ s, ph, i, last }: { s: Shared; ph: PhaseDef; i: number; last: boolean }) {
  const ws = useWorkshop()
  const { def, update, readOnly } = s
  const selectId = useId()
  const env = (d: GameDefinition) => baseEnv(d)
  const startLine = useStageLine(def, phaseScript(ph, 'entered'), env)
  const endLine = useStageLine(def, phaseScript(ph, 'left'), env)
  const diags = ws.problems.get(thingKey({ kind: 'stage', id: ph.id }))
  const said = useMemo(() => problemsOf(def, diags ?? []).filter(p => p.target.thing.kind === 'stage' && p.target.thing.id === ph.id), [def, diags, ph.id])
  const others = def.actions.filter(a => !ph.actions?.includes(a.id))
  const run = (label: string, make: (d: GameDefinition) => EditResult): void => {
    const first = make(ws.def)
    if (!first.ok) { ws.announce(first.reason); return }
    ws.commit(label, d => { const r = make(d); return r.ok ? { def: r.def, select: { kind: 'stage', id: ph.id }, message: r.message } : null })
  }
  return (
    <>
      {said.length > 0 && (
        <ul className="dz-pb-rows dz-ri-problems" aria-label="Problems with this step">
          {said.map(p => (
            <li key={p.id} className="dz-pb-row" data-severity={p.severity} data-code={p.code}>
              <span className="dz-pb-said"><span aria-hidden="true">{p.severity === 'error' ? '\u2716 ' : '\u25B2 '}</span><span className="sr-only">{p.severity === 'error' ? 'Problem: ' : 'Warning: '}</span>{p.text}</span>
              {p.fix && !readOnly && <span className="dz-pb-acts"><button type="button" className="btn btn-secondary btn-sm dz-tap dz-pb-fix" onClick={() => ws.commit(p.fix?.label ?? 'Fix', d => applyFix(d, p))}>{p.fix.label}</button></span>}
            </li>
          ))}
        </ul>
      )}
      {(startLine || endLine) && (
        <ul className="dz-stage-lines" aria-label="What happens at the start and end of this step">
          {startLine && <li><span className="dz-stage-lead">At start:</span> {startLine}</li>}
          {endLine && <li><span className="dz-stage-lead">At end:</span> {endLine}</li>}
        </ul>
      )}
      <StepWho def={def} stageId={ph.id} update={update} readOnly={readOnly} />
      {!readOnly && (
        <div className="dz-ri-adds">
          <button type="button" className="dz-quiet" onClick={() => ws.commit('Add a move', d => C.addAction(d, ph.id))}>Add move</button>
          <button type="button" className="dz-quiet" onClick={() => openLibrary()}><span className="sr-only">Add a </span>Mechanic</button>
          {others.length > 0 && (
            <div className="dz-allow">
              <label htmlFor={selectId} className="sr-only">Allow an existing move here</label>
              <select id={selectId} className="dz-quiet dz-allow-select" value="" onChange={e => { const v = e.target.value; if (v) ws.commit('Allow a move', d => C.allowInStage(d, v, ph.id, true)) }}>
                <option value="">Use a move {'\u25BE'}</option>
                {others.map(a => <option key={a.id} value={a.id}>{a.label || a.id}</option>)}
              </select>
            </div>
          )}
          <button type="button" className="dz-quiet" onClick={() => run('Add a step', d => appendAfter(d, ph.id))}>Step after</button>
          {def.phases.length > 1 && (
            <>
              <button type="button" className="dz-quiet" disabled={i === 0} aria-label={`Move ${ph.label || ph.id} earlier`} onClick={() => run('Move a step', d => moveStage(d, ph.id, -1))}>{'\u2190'}</button>
              <button type="button" className="dz-quiet" disabled={last} aria-label={`Move ${ph.label || ph.id} later`} onClick={() => run('Move a step', d => moveStage(d, ph.id, 1))}>{'\u2192'}</button>
            </>
          )}
        </div>
      )}
      <StepNext def={def} stageId={ph.id} update={update} readOnly={readOnly} />
      <details className="dz-stage-settings"><summary>Rules</summary><div className="dz-rule-body dz-form"><StageSentenceView def={def} index={i} update={update} readOnly={readOnly} /></div></details>
    </>
  )
}

/** One step of the turn: its line (a place to drop a move), then its moves. */
function Step({ s, ph, n, last, stuck }: { s: Shared; ph: PhaseDef; n: number; last: boolean; stuck: string | null }) {
  const ws = useWorkshop()
  const t: Thing = { kind: 'stage', id: ph.id }
  const drop = useDroppable({ id: `drop:stage:${ph.id}`, data: { type: 'thing', thing: t } satisfies DropData })
  const { def } = s
  const key = thingKey(t)
  const who = whoOf(ph)
  const text = `${n}. ${ph.label || ph.id}${who === 'any' ? ' \u2014 everyone, any order' : who === 'secret' ? ' \u2014 everyone secretly' : who === 'rule' ? ' \u2014 a rule decides who' : ''}${stuck ? ` \u2014 ${stuck}` : ''}`
  const moves = (ph.actions ?? []).map(id => def.actions.find(a => a.id === id)).filter((a): a is GameDefinition['actions'][number] => !!a)
  return (
    <li ref={drop.setNodeRef} className={`dz-ov-step${drop.isOver && ws.dragging ? ' dz-drop-over' : ''}`}>
      <ul className="dz-tr-lines">
        <Line text={text} open={s.open === key} onToggle={() => s.toggle(key, t)} thing={t}>
          <StepSettings s={s} ph={ph} i={def.phases.findIndex(p => p.id === ph.id)} last={last} />
        </Line>
        <li><ul className="dz-tr-lines dz-ov-moves">
          {moves.map(a => <MoveLine key={a.id} a={a} open={s.open === thingKey({ kind: 'action', id: a.id })} onToggle={() => s.toggle(thingKey({ kind: 'action', id: a.id }), { kind: 'action', id: a.id })} update={s.update} chips stage={ph.id} />)}
          {moves.length === 0 && !s.readOnly && <li><button type="button" className="dz-tr-more" onClick={() => ws.commit('Add a move', d => C.addAction(d, ph.id))}>Add a move</button></li>}
        </ul></li>
      </ul>
    </li>
  )
}

/** The moves that are in no step, and a place to drop a move to take it out of its step. */
function Loose({ s }: { s: Shared }) {
  const ws = useWorkshop()
  const d = ws.dragging?.data
  const from = d && d.type === 'thing' && d.thing.kind === 'action' ? d.fromStage : undefined
  const drop = useDroppable({ id: `unassign:${from ?? 'none'}`, data: { type: 'unassign', stage: from ?? '' } satisfies DropData, disabled: !from })
  const loose = s.def.actions.filter(a => !s.def.phases.some(p => p.actions?.includes(a.id)))
  if (loose.length === 0 && !from) return null
  return (
    <li ref={drop.setNodeRef} className={`dz-ov-step${drop.isOver ? ' dz-drop-over' : ''}`}>
      <p className="dz-ov-loose">{from ? 'Drop here to take it out of its step' : 'Not in a step'}</p>
      <ul className="dz-tr-lines dz-ov-moves">
        {loose.map(a => <MoveLine key={a.id} a={a} open={s.open === thingKey({ kind: 'action', id: a.id })} onToggle={() => s.toggle(thingKey({ kind: 'action', id: a.id }), { kind: 'action', id: a.id })} update={s.update} chips stage={null} />)}
      </ul>
    </li>
  )
}

/** A value, question, calculation or routine, by its own editor. */
function Other({ s, row }: { s: Shared; row: ThingRow }) {
  const { def, update, readOnly } = s
  const t = row.thing
  const index = listIndex(def, t)
  const key = thingKey(t)
  return (
    <Line text={row.summary ? `${row.name} \u2014 ${row.summary}` : row.name} open={s.open === key} onToggle={() => s.toggle(key, t)} thing={t}>
      {index < 0 ? null : t.kind === 'value' ? <ValueDetails def={def} index={index} update={update} />
        : t.kind === 'prompt' ? <PromptSentenceView def={def} index={index} update={update} readOnly={readOnly} />
        : t.kind === 'routine' ? <RoutineSentenceView def={def} index={index} update={update} readOnly={readOnly} />
        : <CalcSentenceView def={def} index={index} update={update} readOnly={readOnly} />}
    </Line>
  )
}

const LISTS: Partial<Record<ThingKind, 'vars' | 'prompts' | 'procedures' | 'functions'>> = { value: 'vars', prompt: 'prompts', routine: 'procedures', calc: 'functions' }
const listIndex = (def: GameDefinition, t: Thing): number => {
  const k = LISTS[t.kind]
  return k ? ((def[k] ?? []) as { id: string }[]).findIndex(x => x.id === t.id) : -1
}

function More({ s, title, kinds }: { s: Shared; title: string; kinds: ThingKind[] }) {
  const [all, setAll] = useState(false)
  const rows = useMemo(() => listThings(s.def).filter(r => kinds.includes(r.thing.kind)), [s.def, kinds])
  const hot = rows.findIndex(r => thingKey(r.thing) === s.open)
  const shown = all || hot >= LATER ? rows : rows.slice(0, LATER)
  return (
    <Group title={title} count={rows.length}>
      {shown.map(r => <Other key={thingKey(r.thing)} s={s} row={r} />)}
      {rows.length > shown.length && <li><button type="button" className="dz-tr-more" onClick={() => setAll(true)}>{rows.length - shown.length} more</button></li>}
    </Group>
  )
}

/** Rules: the whole game, in the order it is played. */
export function RulesSection(props: SectionProps) {
  const { section, def, update, readOnly, selected, ui, commit } = props
  const ws = useWorkshop()
  const { focusRequest } = useDesigner()
  const [open, setOpen] = useState<string | null>(() => (selected.kind !== 'game' && OPENS.has(selected.kind) ? thingKey(selected) : null))
  const root = useRef<HTMLDivElement>(null)
  const flow = useMemo(() => buildFlow(def), [def])
  const stages = useMemo(() => overviewOf(def).steps.map(st => def.phases.find(p => p.id === st.id)).filter((p): p is PhaseDef => !!p), [def])
  const stuckOf = (id: string): string | null => { const f = flow.stages.find(x => x.id === id); return f?.reached === 'no' ? 'not reached' : f?.stuck ? 'stuck' : null }

  // Choosing something elsewhere (a problem, the palette, a chip) opens its line here and brings it into view.
  const selKey = thingKey(selected)
  useEffect(() => {
    if (selected.kind === 'game' || !OPENS.has(selected.kind)) return
    setOpen(selKey)
    const h = window.setTimeout(() => root.current?.querySelector(`[data-open] [data-dz-focus="${selKey}"]`)?.scrollIntoView({ block: 'nearest' }), 60)
    return () => window.clearTimeout(h)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selKey])
  // A jump to a field of the start, the end or the comfort settings, or to a field of an action.
  useEffect(() => {
    if (!focusRequest || focusRequest.nonce === handledNonce) return
    handledNonce = focusRequest.nonce
    const p = focusRequest.path
    const ps = pseudoForPath(p)
    if (ps) setOpen(ps)
    const m = /^actions\[(\d+)\]/.exec(p)
    if (m) { const a = def.actions[Number(m[1])]; if (a) setOpen(thingKey({ kind: 'action', id: a.id })) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest])

  const toggle: Toggle = (key, thing) => {
    if (open === key) { setOpen(null); return }
    setOpen(key)
    if (thing) { ui.setRulesExpanded(thing.id); ws.select(thing) } else if (selected.kind !== 'game') ws.select(GAME)
  }
  const s: Shared = { def, update, open, toggle, readOnly }
  const enders = (def.rules ?? []).filter(r => JSON.stringify(r.do ?? null).includes('endGame'))
  const finalScore = def.result?.score
  const ownsScore = blocksOf(def).some(b => b.owns.result)
  const setScore = (v: Expr | undefined): void => update(d => { const n = { ...d }; if (v === undefined) delete n.result; else n.result = { ...(d.result ?? {}), score: v }; return n })

  return (
    <>
      <SectionHeader section={section}><RulesAdd /></SectionHeader>
      <Library />
      <div className="dz-ov" ref={root}>
        <Start s={s} />

        <section className="dz-ov-group" aria-label="Turn">
          <h3 className="dz-dr-head">Turn</h3>
          {stages.length === 0 && !readOnly && <button type="button" className="dz-quiet" onClick={() => commit('Add a step', d => C.addStage(d))}>Add a step</button>}
          <ol className="dz-ov-steps">
            {stages.map((ph, i) => <Step key={ph.id} s={s} ph={ph} n={i + 1} last={i === stages.length - 1} stuck={stuckOf(ph.id)} />)}
            <Loose s={s} />
          </ol>
        </section>

        <Group title="During the game" count={(def.rules ?? []).length}>
          {(def.rules ?? []).map(r => <RuleLine key={r.id} r={r} open={s.open === thingKey({ kind: 'rule', id: r.id })} onToggle={() => toggle(thingKey({ kind: 'rule', id: r.id }), { kind: 'rule', id: r.id })} update={update} chips />)}
        </Group>

        <Group title="Game end">
          <Line text={`Game end and scoring${enders.length ? ` \u2014 ${enders.length} rule${enders.length === 1 ? '' : 's'} end the game` : ''}`} open={open === 'end'} onToggle={() => toggle('end')}>
            <GameEndBlocks />
            {enders.length > 0 && (
              <ul className="dz-also-list">{enders.map(r => <li key={r.id}><button type="button" className="dz-use" onClick={() => ws.select({ kind: 'rule', id: r.id })}><span className="dz-use-name">{humanName(r.id)}</span></button></li>)}</ul>
            )}
            {!ownsScore && (finalScore === undefined || finalScore === ''
              ? !readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setScore(0)}>Add final score</button>
              : <>
                <NumberCard path="result.score" label="Final score" env={baseEnv(def, { playerVars: ['player'] })} ro={readOnly} value={finalScore} onChange={v => setScore(v ?? '')} />
                {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setScore(undefined)}>Remove final score</button>}
              </>)}
          </Line>
          <Line text="Turn comfort" open={open === 'comfort'} onToggle={() => toggle('comfort')}><ComfortSettings def={def} update={update} /></Line>
        </Group>

        <More s={s} title="Values" kinds={['value']} />
        <More s={s} title="Questions" kinds={['prompt']} />
        <More s={s} title="Calculations and routines" kinds={['calc', 'routine']} />
      </div>
    </>
  )
}
