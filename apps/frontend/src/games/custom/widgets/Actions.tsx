import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import styles from '../styles.module.css'
import css from './widgets.module.css'
import { ActionBar } from '../components/ActionBar'
import { GameOverPanel } from '../components/GameOverPanel'
import { InputForm } from '../components/InputForm'
import { PromptPanel, TurnControls } from '../components/PromptPanel'
import { describeAction } from '../components/RoundStatus'
import { RichText } from '../richText'
import { END_TURN, UNDO } from '../prompts'
import type { TableModel } from '../useTableModel'
import { WidgetFrame } from './WidgetFrame'
import { StripContext, useModel } from './context'
import { TurnLine } from './Header'
import type { WidgetProps } from './context'

/** What the action area holds right now (section 4.3 order): the result, a "Do this?", a question, the actions, or a line of waiting. */
export type FooterKind = 'over' | 'ask' | 'prompt' | 'actions' | 'stuck' | 'idle' | 'waiting' | 'none'

export function footerKind(m: TableModel): FooterKind {
  const { view, ask, prompt, canAct, ordinary, hasControls, simultaneous, nActive, me } = m
  if (view.result) return 'over'
  if (ask) return 'ask'
  if (prompt) return 'prompt'
  if (canAct && (ordinary.length > 0 || hasControls)) return 'actions'
  if (canAct && !simultaneous && nActive === 1) return 'stuck'
  if (canAct) return 'idle'
  if (me) return 'waiting'
  return 'none'
}

/** Action types that a `button` widget already offers (and `$undo` / `$endTurn`), so the tray does not repeat them. */
export type Covered = ReadonlySet<string>
const NONE: Covered = new Set()

/**
 * Does this content need a place on the table that nothing else gives it? Used by the tray: only things the player must
 * act on count. Waiting lines and the "choose a card" hint do not.
 */
export function needsActions(m: TableModel, kind: FooterKind, covered: Covered = NONE): boolean {
  if (kind === 'over' || kind === 'ask' || kind === 'prompt' || kind === 'stuck') return true
  if (kind !== 'actions') return false
  const { picker, view, hasEndTurn, prompt } = m
  if (picker.form !== null || picker.selected.length > 0 || picker.bar.groups.length > 0) return true
  if ([...picker.bar.buttons, ...picker.bar.refused].some(b => !covered.has(b.action.type))) return true
  if (view.undo?.available === true && !m.sideOnly && !covered.has(UNDO)) return true
  if (hasEndTurn && !prompt && !covered.has(END_TURN)) return true
  if (m.simultaneous && view.mySubmission) return true
  return false
}

interface BodyProps { m: TableModel; kind: FooterKind; covered?: Covered; /** The turn line stands beside this: a plain "waiting for" would say it twice. */ quiet?: boolean }

/** The action area's content, shared by the `actions` widget and the tray. */
export function ActionsBody({ m, kind, covered = NONE, quiet = false }: BodyProps): ReactNode {
  const { view, ask, prompt, prompts, picker, targetIx, cancelPick, firstChoice, promptClock, clockState, answer, answerAsk, openPromptForm, table, nameOf, me, nActive, simultaneous, waitingLine, waitingFor, hasEndTurn, gameOver, targetNoun, selectedLabel, shortcutsOn } = m
  const turnControls = !gameOver && !ask
    ? <TurnControls undo={covered.has(UNDO) || m.sideOnly ? null : view.undo} endTurn={!prompt && hasEndTurn && !covered.has(END_TURN)} onUndo={m.takeBack} onEndTurn={m.endTurn} />
    : null
  switch (kind) {
    case 'over':
      return view.result && !m.bare ? <GameOverPanel winners={view.result.winners} scores={view.result.scores} teams={view.players.some(p => p.team !== null)} nameOf={nameOf} /> : null
    case 'ask':
      return ask ? (
        <PromptPanel
          prompt={{ id: 'ask', promptId: '$confirm', text: ask.text, param: 'choice', choices: [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }] }}
          more={0}
          undo={null}
          clock={null}
          onTable={false}
          firstRef={firstChoice}
          onAnswer={answerAsk}
          onOpenForm={() => undefined}
        />
      ) : null
    case 'prompt':
      return prompt ? (
        <>
          {picker.form
            ? <InputForm form={picker.form} ix={targetIx} names={m.targetLabels} onChange={picker.setValue} onActive={picker.setActive} onConfirm={picker.confirm} onCancel={cancelPick} title={prompt.text} />
            : (
              <PromptPanel
                prompt={prompt}
                more={prompts.length - 1}
                undo={view.undo}
                clock={promptClock ? { item: promptClock, now: clockState.now } : null}
                onTable={(prompt.choices ?? []).some(c => table.selectable.has(c.id))}
                firstRef={firstChoice}
                onAnswer={answer}
                onOpenForm={openPromptForm}
              />
            )}
          {prompt.promptId !== '$endTurn' && turnControls}
        </>
      ) : null
    case 'actions':
      return (
        <>
          {m.sideOnly && <p className={styles.hint}>While you wait</p>}
          {view.legalActionsCut && <p className={styles.hint} role="status" data-cut={view.legalActionsCut}>{cutNotice(view.legalActionsCut)}</p>}
          {simultaneous && view.mySubmission && (
            <p className={styles.chosen} role="status">
              You chose {describeAction(view.mySubmission)} {'\u2014'} waiting for {waitingFor} {waitingFor === 1 ? 'other' : 'others'}.
              {' '}Pick a different move to replace it.
            </p>
          )}
          {picker.form
            ? <InputForm form={picker.form} ix={targetIx} names={m.targetLabels} onChange={picker.setValue} onActive={picker.setActive} onConfirm={picker.confirm} onCancel={cancelPick} />
            : (
              <ActionBar
                bar={covered.size === 0 ? picker.bar : { ...picker.bar, buttons: picker.bar.buttons.filter(b => !covered.has(b.action.type)), refused: picker.bar.refused.filter(b => !covered.has(b.action.type)) }}
                targetNoun={targetNoun}
                spot={m.pickSel.size > 0 && [...m.pickSel.keys()].every(k => k.includes('@~')) ? 'link' : 'space'}
                selected={picker.selected}
                selectedLabel={selectedLabel}
                shortcuts={shortcutsOn}
                onSend={picker.send}
                onCancel={cancelPick}
                armed={picker.armed !== undefined}
                onRefused={m.announce}
              />
            )}
          {turnControls}
        </>
      )
    case 'stuck':
      return (
        <div className={styles.waiting}>
          {/* In Try it the reader is the one who made the game. */}
          <Stuck say={m.announce} words={m.ruledOut ? 'Nobody can move.' : STUCK} />
          {/* Why: what the editor can say of it (Try it), and the first reason of each thing that is refused. */}
          {m.ruledOut && <p>{m.ruledOut()}</p>}
          <ul>{[...new Map([...(view.refusedActions ?? [])].reverse().map(a => [a.label, a.reason]))].reverse().map(([label, reason]) => <li key={label}>{label}: <RichText text={reason} /></li>)}</ul>
        </div>
      )
    case 'idle':
      return <p className={styles.waiting}>No moves available. The game will continue when others act.</p>
    case 'waiting': {
      if (!me || (quiet && !waitingLine)) return null
      const who = simultaneous || nActive > 1 ? 'other players' : view.currentPlayerId ? nameOf(view.currentPlayerId) : 'other players'
      return <p className={styles.waiting}>{waitingLine ?? `Waiting for ${who}...`}</p>
    }
    default:
      return null
  }
}

const STUCK = 'This game looks stuck: nobody can move. Tell whoever made the game so they can fix it.'

function Stuck({ say, words }: { say: (words: string) => void; words: string }) {
  useEffect(() => say(words), []) // eslint-disable-line react-hooks/exhaustive-deps
  return <p>{words}</p>
}

/** Section 24: the list of moves was cut short; one line, nothing else. */
export const cutNotice = (cut: 'count' | 'steps'): string => cut === 'count' ? 'Only the first 500 moves are listed.' : 'The list of moves is cut short.'

/** The action area. When its content is taller than its box it pops out below its edge (scrolling inside, never past 70% of the screen). */
export function ActionsWidget(p: WidgetProps) {
  const m = useModel()
  const kind = footerKind(m)
  const boxRef = useRef<HTMLDivElement>(null)
  const flowRef = useRef<HTMLDivElement>(null)
  const [pop, setPop] = useState(false)
  useLayoutEffect(() => {
    const box = boxRef.current
    const flow = flowRef.current
    if (!box || !flow) return
    const measure = () => setPop(flow.offsetHeight > box.clientHeight + 1)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(flow)
    ro.observe(box)
    return () => ro.disconnect()
  }, [])
  // A pop-out that opens low on the page: bring it into view.
  useEffect(() => {
    if (!pop) return
    const el = boxRef.current?.firstElementChild
    if (!(el instanceof HTMLElement)) return
    const r = el.getBoundingClientRect()
    if (r.bottom > window.innerHeight || r.top < 0) el.scrollIntoView({ block: 'nearest' })
  }, [pop, kind])
  const strip = useContext(StripContext)
  return (
    <WidgetFrame {...p} name="Actions" region={false} raised={pop || m.picker.form !== null} className={css.actionsWidget}>
      <div className={styles.strip} data-turn={m.yourTurn ? 'mine' : undefined}>
        {strip.turn && <TurnLine />}
        <div className={`${css.content} ${css.actionsBox}`} data-part="moves" ref={boxRef}>
          <div
            className={`${styles.footerRegion} ${css.actionsPanel}`}
            data-pop={pop ? 'true' : undefined}
            data-form={m.picker.form !== null ? 'true' : undefined}
            ref={m.actionsRef}
            tabIndex={-1}
            role="group"
            aria-label="Actions"
            data-skip="actions"
          >
            <div ref={flowRef} className={css.actionsFlow}>{ActionsBody({ m, kind, quiet: strip.turn })}</div>
          </div>
        </div>
        {strip.gear}
      </div>
    </WidgetFrame>
  )
}
