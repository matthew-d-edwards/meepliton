import { ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Expr, GameDefinition } from '../../../../engine/types'
import { NumberCard, ScriptCard } from '../sentence/Cards'
import { baseEnv } from '../sentence/env'
import { ComfortSettings } from '../ComfortCard'
import { useDesigner } from '../../context'
import { useMediaQuery } from '../../ui'
import * as C from '../commands'
import { menuTriggerProps, useWorkshop } from '../ctx'
import { Fold } from '../Inspector'
import { KindIcon } from '../icons'
import { useThingProblems } from '../LeftRail'
import { PromptSentenceView } from '../PromptCards'
import { CalcSentenceView, RoutineSentenceView, RuleSentenceView, StageSentenceView, ValueSentenceView } from '../RuleCards'
import { ActionCard, useStageLine } from '../RuleCard'
import { RulesList, RulesView, viewKey } from '../RulesList'
import { GAME, KIND_WORD, Thing, ThingKind, indexOfThing, nameOf, thingKey, usesOf } from '../model'
import { GameEndBlocks } from '../blocks/GameEnd'
import { AddMenu } from './AddMenu'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'
import './rules.css'

const RULE_KINDS: ReadonlySet<ThingKind> = new Set<ThingKind>(['stage', 'action', 'rule', 'prompt', 'value', 'routine', 'calc'])
type Update = SectionProps['update']
type Pseudo = 'setup' | 'end' | 'comfort' | 'loose'

/** A jump to a field of the game's start, end or comfort settings is handled once, even if Rules was not on screen when it was made. */
let handledNonce = -1

/** Where in the editor a definition path lives, for the three places that are not things. */
function pseudoForPath(path: string): Pseudo | null {
  if (/^setup\b/.test(path)) return 'setup'
  if (/^result\b/.test(path)) return 'end'
  if (/^meta\.(undo|confirm|endTurn|endMode)\b/.test(path)) return 'comfort'
  return null
}

function ItemHeader({ kicker, title, thing, back }: { kicker: string; title: string; thing?: Thing; back: ReactNode }) {
  const ws = useWorkshop()
  return (
    <header className="dz-ri-head">
      {back}
      <div className="dz-ri-titles">
        <p className="dz-kicker">{kicker}</p>
        <h3 className="dz-ri-title" id="dz-rules-item-h" tabIndex={-1}>{title}</h3>
      </div>
      {thing && (
        <button type="button" className="dz-icon-btn dz-tap" aria-label={`Actions for ${title}`} aria-haspopup="menu"
          {...(({ onKeyDown, onContextMenu }) => ({ onKeyDown, onContextMenu }))(menuTriggerProps(ws, thing))}
          onClick={e => { const r = e.currentTarget.getBoundingClientRect(); ws.openMenu(thing, { x: r.left - 200, y: r.bottom }, e.currentTarget) }}>
          <span aria-hidden="true">{'\u22EF'}</span>
        </button>
      )}
    </header>
  )
}

/** The bottom of an item: every place that mentions it. */
function WhereUsed({ thing }: { thing: Thing }) {
  const ws = useWorkshop()
  const uses = useMemo(() => usesOf(ws.def, thing), [ws.def, thing])
  return (
    <Fold title="Where is this used?" count={uses.length} defaultOpen={false}>
      {uses.length === 0 ? <p className="dz-hint">Nothing mentions {nameOf(ws.def, thing)} yet.</p> : (
        <ul className="dz-uselist">
          {uses.slice(0, 40).map((u, i) => (
            <li key={`${u.path}${i}`}>
              <button type="button" className="dz-use" onClick={() => ws.select(u.thing, u.path)}>
                <KindIcon kind={u.thing.kind} /><span className="dz-use-name">{nameOf(ws.def, u.thing)}</span>
                <code className="dz-use-snippet">{u.snippet}</code>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Fold>
  )
}

function StageView({ def, stageId, back, props }: { def: GameDefinition; stageId: string; back: ReactNode; props: SectionProps }) {
  const { update, readOnly, ui, select, commit } = props
  const i = def.phases.findIndex(p => p.id === stageId)
  const ph = def.phases[i]
  const selectId = useId()
  const env = (d: GameDefinition) => baseEnv(d)
  const startLine = useStageLine(def, ph?.onEnter, env)
  const endLine = useStageLine(def, ph?.onExit, env)
  const { errors } = useThingProblems({ kind: 'stage', id: stageId })
  if (!ph) return <p className="dz-hint">This stage no longer exists.</p>
  const t: Thing = { kind: 'stage', id: ph.id }
  const actions = (ph.actions ?? []).map(id => def.actions.find(a => a.id === id)).filter((a): a is GameDefinition['actions'][number] => !!a)
  const others = def.actions.filter(a => !ph.actions?.includes(a.id))
  const toggle = (id: string): void => {
    if (ui.rulesExpanded === id) ui.setRulesExpanded(null)
    else { ui.setRulesExpanded(id); select({ kind: 'action', id }) }
  }
  return (
    <>
      <ItemHeader kicker={`Stage ${i + 1} of ${def.phases.length}${ph.mode === 'simultaneous' ? ', everyone at once' : ''}`} title={ph.label || ph.id} thing={t} back={back} />
      {errors > 0 && <p className="dz-ri-note"><span aria-hidden="true">{'\u25B2'} </span>{errors} problem{errors === 1 ? '' : 's'} in this stage. Open the list in the bar to jump to {errors === 1 ? 'it' : 'them'}.</p>}
      {(startLine || endLine) && (
        <ul className="dz-stage-lines" aria-label="What happens at the start and end of this stage">
          {startLine && <li><span className="dz-stage-lead">When the stage starts</span> {startLine}</li>}
          {endLine && <li><span className="dz-stage-lead">When the stage ends</span> {endLine}</li>}
        </ul>
      )}
      <details className="dz-stage-settings">
        <summary>Stage settings: name, who acts, what happens at the start and end, the clock</summary>
        <div className="dz-rule-body dz-form"><StageSentenceView def={def} index={i} update={update} readOnly={readOnly} /></div>
      </details>
      <h4 className="dz-ri-sub" id={`${selectId}-h`}>What players can do here</h4>
      {actions.length === 0 ? (
        <div className="dz-ri-empty">
          <p>Players cannot do anything here yet.</p>
          <p className="dz-hint">An action is one thing a player can do on their turn, like Draw a card or Pass.</p>
        </div>
      ) : (
        <ol className="dz-rcards" aria-labelledby={`${selectId}-h`}>
          {actions.map(a => <ActionCard key={a.id} def={def} action={a} stage={ph.id} expanded={ui.rulesExpanded === a.id} onToggle={() => toggle(a.id)} update={update} readOnly={readOnly} />)}
        </ol>
      )}
      {!readOnly && (
        <div className="dz-ri-adds">
          <button type="button" className="dz-quiet" onClick={() => commit('Add an action', d => C.addAction(d, ph.id))}>Add something players can do here</button>
          {others.length > 0 && (
            <div className="dz-allow">
              <label htmlFor={selectId} className="sr-only">Allow an existing action here</label>
              <select id={selectId} className="dz-quiet dz-allow-select" value="" onChange={e => { const v = e.target.value; if (v) commit('Allow an action', d => C.allowInStage(d, v, ph.id, true)) }}>
                <option value="">Allow an existing action {'\u25BE'}</option>
                {others.map(a => <option key={a.id} value={a.id}>{a.label || a.id}</option>)}
              </select>
            </div>
          )}
        </div>
      )}
      <WhereUsed thing={t} />
    </>
  )
}

function LooseView({ def, back, props }: { def: GameDefinition; back: ReactNode; props: SectionProps }) {
  const { update, readOnly, ui, select } = props
  const loose = def.actions.filter(a => !def.phases.some(p => p.actions?.includes(a.id)))
  return (
    <>
      <ItemHeader kicker="Not used yet" title="Actions not in a stage" back={back} />
      <p className="dz-hint">Players cannot do these, because no stage allows them. Use the {'\u22EF'} menu on a card, {'\u201C'}Allow in stage{'\u201D'}.</p>
      {loose.length === 0
        ? <div className="dz-ri-empty"><p>Every action is allowed in some stage.</p></div>
        : (
          <ol className="dz-rcards">
            {loose.map(a => <ActionCard key={a.id} def={def} action={a} stage={null} expanded={ui.rulesExpanded === a.id}
              onToggle={() => { if (ui.rulesExpanded === a.id) ui.setRulesExpanded(null); else { ui.setRulesExpanded(a.id); select({ kind: 'action', id: a.id }) } }} update={update} readOnly={readOnly} />)}
          </ol>
        )}
    </>
  )
}

function ThingView({ def, thing, back, update, readOnly }: { def: GameDefinition; thing: Thing; back: ReactNode; update: Update; readOnly: boolean }) {
  const i = indexOfThing(def, thing)
  const word = KIND_WORD[thing.kind]
  const title = nameOf(def, thing)
  let body: ReactNode = <p className="dz-hint">This {word} no longer exists.</p>
  if (i >= 0) {
    switch (thing.kind) {
      case 'value': body = <ValueSentenceView def={def} index={i} update={update} readOnly={readOnly} />; break
      case 'rule': body = <RuleSentenceView def={def} index={i} update={update} readOnly={readOnly} />; break
      case 'prompt': body = <PromptSentenceView def={def} index={i} update={update} readOnly={readOnly} />; break
      case 'routine': body = <RoutineSentenceView def={def} index={i} update={update} readOnly={readOnly} />; break
      case 'calc': body = <CalcSentenceView def={def} index={i} update={update} readOnly={readOnly} />; break
      default: break
    }
  }
  const { errors } = useThingProblems(thing)
  return (
    <>
      <ItemHeader kicker={`${word[0].toUpperCase()}${word.slice(1)}`} title={title} thing={thing} back={back} />
      {errors > 0 && <p className="dz-ri-note"><span aria-hidden="true">{'\u25B2'} </span>{errors} problem{errors === 1 ? '' : 's'} here. Open the list in the bar to jump to {errors === 1 ? 'it' : 'them'}.</p>}
      <div className="dz-rule-body dz-form">{body}</div>
      {i >= 0 && <WhereUsed thing={thing} />}
    </>
  )
}

function SetupView({ def, back, update, readOnly }: { def: GameDefinition; back: ReactNode; update: Update; readOnly: boolean }) {
  return (
    <>
      <ItemHeader kicker="Before the first turn" title="Game start" back={back} />
      <div className="dz-rule-body dz-form">
        <ScriptCard path="setup" label="When the game starts" optional env={baseEnv(def)} ro={readOnly} value={def.setup} onChange={v => update(d => ({ ...d, setup: v }))}
          hint="Runs once at the start: shuffle, deal, set starting values." />
      </div>
    </>
  )
}

function EndView({ def, back, update, readOnly }: { def: GameDefinition; back: ReactNode; update: Update; readOnly: boolean }) {
  const { select } = useWorkshop()
  const enders = (def.rules ?? []).filter(r => JSON.stringify(r.do ?? null).includes('endGame'))
  return (
    <>
      <ItemHeader kicker="How the game finishes" title="Game end and scoring" back={back} />
      <div className="dz-rule-body dz-form">
        <GameEndBlocks />
        <section className="dz-also" aria-label="Rules that end the game">
          <h4 className="dz-ri-sub">Rules that end the game</h4>
          {enders.length === 0
            ? <p className="dz-hint">No rule ends the game yet. Add a rule, then in its steps choose {'\u201C'}End the game{'\u201D'}.</p>
            : <ul className="dz-also-list">{enders.map(r => <li key={r.id}><button type="button" className="dz-use" onClick={() => select({ kind: 'rule', id: r.id })}><KindIcon kind="rule" /><span className="dz-use-name">{r.id}</span></button></li>)}</ul>}
        </section>
        <FinalScore def={def} update={update} readOnly={readOnly} />
      </div>
    </>
  )
}

/** The score each player is ranked by at the end: a formula about "the player", built with menus. */
function FinalScore({ def, update, readOnly }: { def: GameDefinition; update: Update; readOnly: boolean }) {
  const score = def.result?.score
  const set = (v: Expr | undefined): void => update(d => { const n = { ...d }; if (v === undefined) delete n.result; else n.result = { ...(d.result ?? {}), score: v }; return n })
  const env = baseEnv(def, { playerVars: ['player'] })
  if (score === undefined || score === '') {
    return (
      <section className="dz-card" aria-label="Final score for each player">
        <h4 className="dz-card-label">Final score for each player</h4>
        <p className="dz-hint">Optional. With a score, players are ranked by it when the game ends. Without one, only the winners are shown.</p>
        {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => set(0)}>Give each player a final score</button>}
      </section>
    )
  }
  return (
    <>
      <NumberCard path="result.score" label="Final score for each player" env={env} ro={readOnly} value={score}
        hint={'Players are ranked by this when the game ends. "the player" means each player in turn.'} onChange={v => set(v ?? '')} />
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => set(undefined)}>Remove the final score</button>}
    </>
  )
}

function ComfortView({ def, back, update }: { def: GameDefinition; back: ReactNode; update: Update }) {
  return (
    <>
      <ItemHeader kicker="For the whole game" title="Turn comfort" back={back} />
      <div className="dz-rule-body dz-form"><ComfortSettings def={def} update={update} /></div>
    </>
  )
}

function EmptyView({ commit, readOnly }: { commit: SectionProps['commit']; readOnly: boolean }) {
  return (
    <div className="dz-ri-empty dz-ri-empty-big">
      <h3 className="dz-ri-title">Your game has no turns yet</h3>
      <p>Add a stage: a part of a turn, like Draw or Play. Then say what players can do in it.</p>
      {!readOnly && <button type="button" className="dz-quiet" onClick={() => commit('Add a stage', d => C.addStage(d))}>Add a stage</button>}
    </div>
  )
}

/** Rules: stages, actions, rules, values, questions, routines, calculations, game start and end, and turn comfort. A list on the left, the chosen item in the wide area beside it. No drawer. */
export function RulesSection(props: SectionProps) {
  const { section, def, update, readOnly, selected, ui, commit } = props
  const ws = useWorkshop()
  const { focusRequest } = useDesigner()
  const narrow = useMediaQuery('(max-width: 899px)')
  const here = selected.kind !== 'game' && RULE_KINDS.has(selected.kind) && indexOfThing(def, selected) >= 0
  const [pseudo, setPseudo] = useState<Pseudo | null>(null)
  const [pane, setPane] = useState<'list' | 'edit'>(here ? 'edit' : 'list')
  const stageRef = useRef<string | null>(null)
  const mainRef = useRef<HTMLDivElement>(null)
  const looseCount = def.actions.filter(a => !def.phases.some(p => p.actions?.includes(a.id))).length

  // What the main area shows.
  let view: RulesView | null = null
  if (here) {
    if (selected.kind === 'action') {
      const owners = def.phases.filter(p => p.actions?.includes(selected.id))
      if (owners.length === 0) view = { k: 'loose' }
      else {
        const stage = owners.find(p => p.id === stageRef.current) ?? owners[0]
        stageRef.current = stage.id
        view = { k: 'thing', thing: { kind: 'stage', id: stage.id } }
      }
    } else {
      if (selected.kind === 'stage') stageRef.current = selected.id
      view = { k: 'thing', thing: selected }
    }
  } else if (pseudo && !(pseudo === 'loose' && looseCount === 0)) view = { k: pseudo }
  else if (def.phases.length > 0) {
    const s = def.phases.find(p => p.id === stageRef.current) ?? def.phases[0]
    view = { k: 'thing', thing: { kind: 'stage', id: s.id } }
  }
  const currentKey = view ? viewKey(view) : null

  // Choosing something elsewhere (a problem, the palette, a menu) shows it here, and an action opens its card.
  const selKey = thingKey(selected)
  useEffect(() => {
    if (selected.kind === 'game') return
    setPane('edit')
    if (selected.kind === 'action') ui.setRulesExpanded(selected.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selKey])
  // A jump to a field of the start, the end or the comfort settings, or to a field of an action whose card is closed.
  useEffect(() => {
    if (!focusRequest || focusRequest.nonce === handledNonce) return
    handledNonce = focusRequest.nonce
    const p = focusRequest.path
    const ps = pseudoForPath(p)
    if (ps) { setPseudo(ps); setPane('edit') }
    const m = /^actions\[(\d+)\]/.exec(p)
    if (m) { const a = def.actions[Number(m[1])]; if (a) { ui.setRulesExpanded(a.id); setPane('edit') } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest])

  const pick = (v: RulesView): void => {
    if (v.k === 'thing') { setPseudo(null); ws.select(v.thing) } else { setPseudo(v.k); ws.select(GAME) }
    setPane('edit')
  }
  // On a phone, going to the editor moves focus there; going back puts it on the row you came from.
  const wasPane = useRef(pane)
  useEffect(() => {
    if (!narrow || wasPane.current === pane) { wasPane.current = pane; return }
    wasPane.current = pane
    const h = window.setTimeout(() => {
      if (pane === 'edit') document.getElementById('dz-rules-item-h')?.focus()
      else document.querySelector<HTMLElement>(`[data-dz-focus="${currentKey ?? ''}"]`)?.focus()
    }, 30)
    return () => window.clearTimeout(h)
  }, [pane, narrow, currentKey])

  const back = <button type="button" className="dz-quiet dz-rules-back" onClick={() => setPane('list')}><span aria-hidden="true">{'\u2039'}</span> All rules</button>

  let main: ReactNode
  if (!view) main = <EmptyView commit={commit} readOnly={readOnly} />
  else if (view.k === 'setup') main = <SetupView def={def} back={back} update={update} readOnly={readOnly} />
  else if (view.k === 'end') main = <EndView def={def} back={back} update={update} readOnly={readOnly} />
  else if (view.k === 'comfort') main = <ComfortView def={def} back={back} update={update} />
  else if (view.k === 'loose') main = <LooseView def={def} back={back} props={props} />
  else if (view.thing.kind === 'stage') main = <StageView key={view.thing.id} def={def} stageId={view.thing.id} back={back} props={props} />
  else main = <ThingView def={def} thing={view.thing} back={back} update={update} readOnly={readOnly} />

  return (
    <>
      <SectionHeader section={section}>
        <AddMenu groups={['Ready-made patterns', 'Values, stages and actions', 'Calculations, routines and rules', 'How players do it', 'Questions', 'Turn comfort']} />
      </SectionHeader>
      <div className="dz-rules-split" data-pane={pane}>
        <RulesList def={def} current={currentKey} onPick={pick} />
        <div className="dz-rules-main dz-ri" ref={mainRef} role="region" aria-label="Selected rule item">{main}</div>
      </div>
    </>
  )
}

