import { useId } from 'react'
import type { KeyboardEvent, Ref } from 'react'
import type { PromptChoice, PromptView, UndoView } from '../../../engine/types'
import styles from '../styles.module.css'
import { RichText, spoken } from '../richText'
import { GameImage } from './GameImage'
import { Clocks } from './Clocks'
import type { ClockItem } from './Clocks'
import { CONFIRM_PROMPT, END_TURN_PROMPT, endTurnLine, isPrimaryChoice, orderedChoices, undoText } from '../prompts'

interface Props {
  prompt: PromptView
  /** Questions waiting behind this one. */
  more: number
  undo: UndoView | null | undefined
  /** The countdown for `dueAt`, when there is one. */
  clock: { item: ClockItem; now: number } | null
  /** Some of the choices are pieces on the table, so they can be chosen where they lie. */
  onTable: boolean
  /** The first answer button, so focus can be put there when the question opens. */
  firstRef: Ref<HTMLButtonElement>
  onAnswer: (choiceId: string) => void
  /** For number, order and text questions: open the form. */
  onOpenForm: () => void
}

/** The game asks, the player answers. Docked with the action bar; never covers the board. */
export function PromptPanel({ prompt, more, undo, clock, onTable, firstRef, onAnswer, onOpenForm }: Props) {
  const id = useId()
  const isEnd = prompt.promptId === END_TURN_PROMPT
  const isConfirm = prompt.promptId === CONFIRM_PROMPT
  const choices = orderedChoices(prompt)
  const needsForm = !!prompt.inputs && prompt.inputs.length > 0
  const label = (c: PromptChoice): string => (isEnd && c.id === 'back' && undo?.available ? undoText(undo).label : c.label)
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    // Escape says "No" to a confirmation, but only for someone who is already inside the panel.
    if (e.key === 'Escape' && isConfirm && choices.some(c => c.id === 'no')) { e.preventDefault(); onAnswer('no') }
  }
  const show = prompt.show
  return (
    <section
      className={`${styles.promptPanel} ${isEnd ? styles.promptEnd : ''}`}
      role="region"
      aria-labelledby={`${id}-q`}
      data-prompt={prompt.promptId}
      onKeyDown={onKey}
    >
      <p id={`${id}-q`} className={styles.promptText}>{isEnd ? endTurnLine(prompt) : <RichText text={prompt.text} />}</p>
      {show && (
        <figure className={styles.promptShow}>
          {show.image && <GameImage image={show.image} alt="" decorative className={styles.promptShowImg} />}
          <figcaption><span className="sr-only">{show.zone ? 'Place: ' : 'Piece: '}</span><RichText text={show.label} /></figcaption>
        </figure>
      )}
      {clock && <Clocks items={[clock.item]} now={clock.now} spoken="" />}
      {onTable && <p className={styles.hint}>Choose it on the table, or from the list.</p>}
      <div className={styles.buttonRow} role="group" aria-label="Answers">
        {needsForm && (
          <button type="button" ref={firstRef} className={`btn btn-primary ${styles.primaryBtn} ${styles.actionBtn}`} onClick={onOpenForm}>Answer</button>
        )}
        {choices.map((c, i) => (
          <button
            key={c.id}
            type="button"
            ref={i === 0 && !needsForm ? firstRef : undefined}
            className={`btn ${isPrimaryChoice(prompt, c) ? `btn-primary ${styles.primaryBtn}` : 'btn-secondary'} ${styles.actionBtn} ${c.image ? styles.choiceWithImage : ''}`}
            aria-label={c.image ? spoken(label(c)) : undefined}
            onClick={() => onAnswer(c.id)}
          >
            {c.image && <GameImage image={c.image} alt="" decorative className={styles.choiceImg} />}
            <span><RichText text={label(c)} /></span>
          </button>
        ))}
      </div>
      {more > 0 && <p className={styles.hint}>{more} more {more === 1 ? 'question' : 'questions'} after this</p>}
    </section>
  )
}

interface ControlsProps {
  undo: UndoView | null | undefined
  endTurn: boolean
  onUndo: () => void
  onEndTurn: () => void
}

/** "End turn" and "Take back": always at the end of the action bar, in this order. */
export function TurnControls({ undo, endTurn, onUndo, onEndTurn }: ControlsProps) {
  const noteId = useId()
  const text = undo?.available ? undoText(undo) : null
  if (!endTurn && !text) return null
  return (
    <div className={styles.turnControls} role="group" aria-label="Turn controls">
      {endTurn && <button type="button" className={`btn btn-primary ${styles.primaryBtn} ${styles.actionBtn}`} onClick={onEndTurn}>End turn</button>}
      {text && (
        <button type="button" className={`btn btn-secondary ${styles.actionBtn}`} aria-describedby={text.more ? noteId : undefined} onClick={onUndo}>{text.label}</button>
      )}
      {text?.more && <span id={noteId} className={styles.turnMore}>{text.more}</span>}
    </div>
  )
}

interface SettingsProps {
  askFirst: boolean
  onChange: (on: boolean) => void
  /** Single-key shortcuts (including Z for "Take back"): on or off. */
  shortcuts: boolean
  onShortcuts: (on: boolean) => void
  /** The first switch, so the settings popover can put focus there when it opens. */
  firstRef?: Ref<HTMLInputElement>
}

/** The table's personal settings, kept in this browser only. They live in the gear popover, not in the game's layout. */
export function TableSettings({ askFirst, onChange, shortcuts, onShortcuts, firstRef }: SettingsProps) {
  return (
    <div className={styles.tableSettings}>
      <label className={styles.settingRow}>
        <input ref={firstRef} type="checkbox" checked={askFirst} onChange={e => onChange(e.target.checked)} />
        <span>Ask me before every move</span>
      </label>
      <label className={styles.settingRow}>
        <input type="checkbox" checked={shortcuts} onChange={e => onShortcuts(e.target.checked)} />
        <span>Keyboard shortcuts</span>
      </label>
    </div>
  )
}
