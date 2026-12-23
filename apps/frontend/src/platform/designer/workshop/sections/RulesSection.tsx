// Rules: the whole game in play order, one line each. Game start, then each step of the turn with its moves, then what happens during the game
// (the When rules), then the end. A line is a move, rule or start-up step as the sentence the thing's panel shows; clicking it opens the same
// editor in place. Values, questions and calculations are listed last. The Add button in the header makes new ones.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ruleTitle } from '../rules/events'
import { useDroppable } from '@dnd-kit/core'
import { phaseScript } from '../../../../engine/phaseRules'
import type { Expr, GameDefinition, PhaseDef } from '../../../../engine/types'
import { NumberCard } from '../sentence/Cards'
import { baseEnv, envForCalc } from '../sentence/env'
import { HAND, SUMMARY_WORDS } from '../sentence/words'
import { ComfortSettings } from '../ComfortCard'
import { useDesigner } from '../../context'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import type { DropData } from '../dnd'
import { MoveLine, RuleLine, Line } from '../drawer/Lines'
import { Section } from '../drawer/Section'
import { StartList } from '../drawer/StartList'
import { namesIn } from '../blocks/movesOf'
import { buildFlow, moveStage, appendAfter, type EditResult } from '../flow/flowModel'
import { PromptSentenceView } from '../PromptCards'
import { CalcSentenceView, RoutineSentenceView, StageSentenceView } from '../RuleCards'
import { useSaidExpr, useStageLine } from '../RuleCard'
import { GAME, Thing, ThingKind, ThingRow, listThings, thingKey } from '../model'
import { EndBlockCard, WinnerBlocks } from '../blocks/GameEnd'
import { kindOf } from '../blocks/registry'
import { whenMenu } from '../sentence/objectMenu'
import { openAddEnd } from '../rules/addEnd'
import { Library, openLibrary } from '../blocks/Library'
import { blocksOf, ownerOf, winnerUnset } from '../blocks/blockModel'
import { RulesAdd } from '../drawer/RulesAdd'
import { ValueDetails } from '../drawer/ValueDetails'
import { hasEnd, problemsOf } from '../problemWords'
import { runFix } from '../FirstProblem'
import { AddMove } from '../rules/addMove'
import '../problems.css'
import { overviewOf } from './overviewModel'
import { SectionHeader } from './SectionHeader'
import { DONE } from '../blocks/turn'
import { MOVE, trackOf } from '../blocks/mech/move'
import { StepNext, StepWho, whoOf } from './StepPanel'
import type { SectionProps } from './index'
import './rules.css'

type Update = SectionProps['update']
const OPENS: ReadonlySet<ThingKind> = new Set<ThingKind>(['stage', 'action', 'rule', 'value', 'prompt', 'routine', 'calc'])

/** A jump to a field of the game's start, end or comfort settings is handled once, even if Rules was not on screen when it was made. */
let handledNonce = -1

/** The line a definition path lives on, for the three places that are not things. */
function pseudoForPath(path: string): string | null {
  const line = /^setup\[(\d+)\]/.exec(path)
  if (line) return `setup:${line[1]}`
  if (/^setup\b/.test(path)) return 'setup'
  if (/^result\.winner\b/.test(path)) return 'winner'
  if (/^result\b/.test(path)) return 'end'
  if (/^meta\.(undo|confirm|endTurn|endMode)\b/.test(path)) return 'comfort'
  return null
}

type Toggle = (key: string, thing?: Thing) => void
interface Shared { def: GameDefinition; update: Update; open: string | null; toggle: Toggle; readOnly: boolean }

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
              <span className="dz-pb-said"><span aria-hidden="true">{p.severity === 'error' ? '\u2716 ' : p.severity === 'todo' ? '\u25CB ' : '\u25B2 '}</span><span className="sr-only">{p.severity === 'error' ? 'Problem: ' : p.severity === 'todo' ? 'To do: ' : 'Warning: '}</span>{p.text}</span>
              {p.fix && !readOnly && <span className="dz-pb-acts"><button type="button" className="btn btn-secondary btn-sm dz-tap dz-pb-fix" onClick={e => runFix(ws.commit, def, p, e.currentTarget)}>{p.fix.label}</button></span>}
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
          <button type="button" className="dz-quiet" onClick={() => openLibrary()}>Extra rules</button>
          {others.length > 0 && (
            <div className="dz-allow">
              <label htmlFor={selectId} className="sr-only">Allow an existing move here</label>
              <select id={selectId} className="dz-quiet dz-allow-select" value="" onChange={e => { const v = e.target.value; if (v) ws.commit('Allow a move', d => C.allowInStage(d, v, ph.id, true)) }}>
                <option value="">Existing move {'\u25BE'}</option>
                {others.map(a => <option key={a.id} value={a.id}>{a.label || a.id}</option>)}
              </select>
            </div>
          )}
          <button type="button" className="dz-quiet" onClick={() => run('Add a step', d => appendAfter(d, ph.id))}>Step after</button>
          {def.phases.length > 1 && (
            <>
              <button type="button" className="dz-quiet" disabled={i === 0} title={i === 0 ? 'First step' : undefined} aria-label={`Move ${ph.label || ph.id} earlier`} onClick={() => run('Move a step', d => moveStage(d, ph.id, -1))}>{'\u2190'}</button>
              <button type="button" className="dz-quiet" disabled={last} title={last ? 'Last step' : undefined} aria-label={`Move ${ph.label || ph.id} later`} onClick={() => run('Move a step', d => moveStage(d, ph.id, 1))}>{'\u2192'}</button>
            </>
          )}
        </div>
      )}
      <StepNext def={def} stageId={ph.id} update={update} readOnly={readOnly} />
      <details className="dz-stage-settings"><summary>Rules</summary><div className="dz-rule-body dz-form"><StageSentenceView def={def} index={i} update={update} readOnly={readOnly} /></div></details>
    </>
  )
}

/** A move made together with its "Roll": the two come one after the other, not instead of each other. */
const inTurn = (d: GameDefinition, id: string): boolean => { const o = ownerOf(d, 'actions', id); return !!o && (o.owns.actions?.length ?? 0) > 1 && o.kind === MOVE && !!trackOf(d, String(o.set.to)) }

/** One step of the turn: its line (a place to drop a move), then its moves. */
function Step({ s, ph, moves: moveIds, n, last, stuck }: { s: Shared; ph: PhaseDef; moves: string[]; n: number; last: boolean; stuck: string | null }) {
  const ws = useWorkshop()
  const t: Thing = { kind: 'stage', id: ph.id }
  const drop = useDroppable({ id: `drop:stage:${ph.id}`, data: { type: 'thing', thing: t } satisfies DropData })
  const { def } = s
  const key = thingKey(t)
  const who = whoOf(ph)
  // The moves of a step are alternatives: a player does one of them.
  const head = def.phases.length < 2 ? 'On your turn' : `${n}. ${ph.label || ph.id}`
  const text = `${head}${who === 'any' ? ' \u2014 everyone, any order' : who === 'secret' ? ' \u2014 everyone secretly' : who === 'rule' ? ' \u2014 a rule decides who' : ''}${stuck ? ` \u2014 ${stuck}` : ''}${moveIds.length < 2 ? '' : moveIds.every(id => inTurn(def, id)) ? ', in order:' : ', one of:'}`
  const moves = moveIds.flatMap(id => def.actions.filter(a => a.id === id))
  return (
    <li ref={drop.setNodeRef} className={`dz-ov-step${drop.isOver && ws.dragging ? ' dz-drop-over' : ''}`}>
      <ul className="dz-tr-lines">
        <Line text={text} open={s.open === key} onToggle={() => s.toggle(key, t)} thing={t}>
          <StepSettings s={s} ph={ph} i={def.phases.findIndex(p => p.id === ph.id)} last={last} />
        </Line>
        <li><ul className="dz-tr-lines dz-ov-moves">
          {moves.map(a => <MoveLine key={a.id} a={a} open={s.open === thingKey({ kind: 'action', id: a.id })} onToggle={() => s.toggle(thingKey({ kind: 'action', id: a.id }), { kind: 'action', id: a.id })} update={s.update} chips stage={ph.id} />)}
          {!s.readOnly && def.phases.length > 1 && <li><AddMove stage={ph.id} label="+ Move" className="dz-tr-more" /></li>}
        </ul></li>
      </ul>
    </li>
  )
}

/** The moves that are in no step, and a place to drop a move to take it out of its step. */
function Loose({ s, ids }: { s: Shared; ids: string[] }) {
  const ws = useWorkshop()
  const d = ws.dragging?.data
  const from = d && d.type === 'thing' && d.thing.kind === 'action' ? d.fromStage : undefined
  const drop = useDroppable({ id: `unassign:${from ?? 'none'}`, data: { type: 'unassign', stage: from ?? '' } satisfies DropData, disabled: !from })
  const loose = ids.flatMap(id => s.def.actions.filter(a => a.id === id))
  if (loose.length === 0 && !from) return null
  return (
    <li ref={drop.setNodeRef} className={`dz-ov-step${drop.isOver ? ' dz-drop-over' : ''}`}>
      <p className="dz-ov-loose">{from ? 'Drop here to take it out of its step' : 'Not used yet'}</p>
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
  const f = t.kind === 'calc' ? (def.functions ?? [])[index] : undefined
  const body = useSaidExpr(f?.body as Expr | undefined, f ? envForCalc(def, f) : baseEnv(def))
  const words = body !== null && !body.includes(HAND) ? body.split(/\s+/) : []
  const summary = row.summary || (words.length > SUMMARY_WORDS ? `${words.slice(0, SUMMARY_WORDS).join(' ')}\u2026` : words.join(' '))
  return (
    <Line text={summary ? `${row.name} \u2014 ${summary}` : row.name} open={s.open === key} onToggle={() => s.toggle(key, t)} thing={t}>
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

function Others({ s, title, kinds }: { s: Shared; title: string; kinds: ThingKind[] }) {
  const rows = useMemo(() => listThings(s.def).filter(r => kinds.includes(r.thing.kind) && !(r.thing.kind === 'value' && r.thing.id === DONE)), [s.def, kinds])
  if (rows.length === 0) return null
  return <Section title={title} keys={rows.map(r => thingKey(r.thing))} reveal={s.open} line={k => { const r = rows.find(x => thingKey(x.thing) === k); return r ? <Other s={s} row={r} /> : null }} />
}

/** Rules: the whole game, in the order it is played. */
export function RulesSection(props: SectionProps) {
  const { section, def, update, readOnly, selected, ui, commit } = props
  const ws = useWorkshop()
  const { focusRequest } = useDesigner()
  const [open, setOpen] = useState<string | null>(() => (selected.kind !== 'game' && OPENS.has(selected.kind) ? thingKey(selected) : null))
  const root = useRef<HTMLDivElement>(null)
  const flow = useMemo(() => buildFlow(def), [def])
  const ov = useMemo(() => overviewOf(def), [def])
  const stages = useMemo(() => ov.steps.flatMap(st => def.phases.filter(p => p.id === st.id).map(ph => ({ ph, moves: st.moves }))), [def, ov])
  const stuckOf = (id: string): string | null => { const f = flow.stages.find(x => x.id === id); return def.phases.length < 2 ? null : f?.reached === 'no' ? 'nothing leads here' : f?.stuck ? 'the turn never leaves it' : null }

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
  // A rule a library or end card made is shown by its card, once.
  const cardRules = new Set(blocksOf(def).filter(b => kindOf(b.kind)?.lib || kindOf(b.kind)?.group === 'end').flatMap(b => b.owns.rules ?? []))
  const endIds = (def.rules ?? []).filter(r => namesIn(r.do).has('endGame')).map(r => r.id)
  // A rule is listed by what it does, so one that starts or stops ending the game moves: said, not silent.
  const listed = useRef(new Map<string, boolean>())
  useEffect(() => {
    for (const r of def.rules ?? []) if (listed.current.get(r.id) === !endIds.includes(r.id)) ws.announce(`${ruleTitle(def, r.id)}: moved to ${endIds.includes(r.id) ? 'Game end' : 'During the game'}`)
    listed.current = new Map((def.rules ?? []).map(r => [r.id, endIds.includes(r.id)]))
  })
  const whenTree = useMemo(() => whenMenu(def), [def])
  const whenPlus = { entries: whenTree.entries, run: (id: string) => { const w = whenTree.byId.get(id); if (w) ws.commit(w.phrase, w.run) } }
  const ended = hasEnd(def)
  const endPlus = { entries: [], run: () => undefined, open: openAddEnd, name: 'Add an end rule' }
  const winnerBlock = blocksOf(def).find(b => kindOf(b.kind)?.group === 'winner')
  // Said by the end rule when there is no winner tile: "the player whose Hand is empty".
  const byEnd = [...new Set(blocksOf(def).map(b => kindOf(b.kind)?.winsBy?.(def, b.set)).filter((t): t is string => !!t))].join(' or ')
  const unset = winnerUnset(def)
  const winnerText = unset ? 'pick who wins' : winnerBlock ? kindOf(winnerBlock.kind)?.line?.(def, winnerBlock.set) ?? 'set' : def.result?.score !== undefined ? 'final score' : byEnd || 'whoever ends it'
  const finalScore = def.result?.score
  const ownsScore = blocksOf(def).some(b => b.owns.result)
  const setScore = (v: Expr | undefined): void => update(d => { const n = { ...d }; if (v === undefined) delete n.result; else n.result = { ...(d.result ?? {}), score: v }; return n })

  return (
    <>
      <SectionHeader section={section}><RulesAdd /></SectionHeader>
      <Library />
      <div className="dz-ov" ref={root}>
        <StartList update={update} open={open} toggle={toggle} />

        <section className="dz-tr-list" aria-label="Turn">
          <div className="dz-tr-head">
            <h3 className="dz-dr-head">Turn</h3>
            {!readOnly && stages.length < 2 && <AddMove label="+ Move" />}
          </div>
          {stages.length === 0 && !readOnly && <button type="button" className="dz-quiet" onClick={() => commit('Add a step', d => C.addStage(d))}>Add a step</button>}
          <ol className="dz-ov-steps">
            {stages.map(({ ph, moves }, i) => <Step key={ph.id} s={s} ph={ph} moves={moves} n={i + 1} last={i === stages.length - 1} stuck={stuckOf(ph.id)} />)}
            <Loose s={s} ids={ov.loose} />
          </ol>
        </section>

        <Section title="During the game" keys={ov.rules.filter(id => !endIds.includes(id) && !cardRules.has(id))} limit={Infinity} plus={whenPlus}
          line={k => { const r = (def.rules ?? []).find(x => x.id === k); const t: Thing = { kind: 'rule', id: k }; return r ? <RuleLine r={r} open={open === thingKey(t)} onToggle={() => toggle(thingKey(t), t)} update={update} chips /> : null }} />

        <Section title="Game end" focus="pseudo:end" keys={[...endIds, ...(ended ? ['winner'] : []), 'comfort']} limit={Infinity} plus={endPlus}
          line={k => {
            if (k === 'comfort') return <Line text="Take-backs and end turn" open={open === 'comfort'} onToggle={() => toggle('comfort')}><ComfortSettings def={def} update={update} /></Line>
            if (k === 'winner') {
              return (
                <Line text={`Winner: ${winnerText}`} open={open === 'winner'} onToggle={() => toggle('winner')}>
                  <WinnerBlocks />
                  {!ownsScore && (finalScore === undefined || finalScore === ''
                    ? !readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setScore(0)}>Add final score</button>
                    : <>
                      <NumberCard path="result.score" label="Final score" env={baseEnv(def, { playerVars: ['player'] })} ro={readOnly} value={finalScore} onChange={v => setScore(v ?? '')} />
                      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setScore(undefined)}>Remove final score</button>}
                    </>)}
                </Line>
              )
            }
            const r = (def.rules ?? []).find(x => x.id === k)
            const t: Thing = { kind: 'rule', id: k }
            if (!r) return null
            return ownerOf(def, 'rules', k) ? <EndBlockCard ruleId={k} /> : <RuleLine r={r} open={open === thingKey(t)} onToggle={() => toggle(thingKey(t), t)} update={update} chips />
          }} />

        <Others s={s} title="Values" kinds={['value']} />
        <Others s={s} title="Questions" kinds={['prompt']} />
        <Others s={s} title="Calculations and routines" kinds={['calc', 'routine']} />
      </div>
    </>
  )
}
