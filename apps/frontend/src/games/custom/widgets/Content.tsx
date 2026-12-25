import styles from '../styles.module.css'
import css from './widgets.module.css'
import { RichText, spoken } from '../richText'
import { GameImage } from '../components/GameImage'
import { LogPanel } from '../components/LogPanel'
import { END_TURN, UNDO, undoText } from '../prompts'
import { toImageRef } from '../images'
import { Fit, Scroll, WidgetFrame } from './WidgetFrame'
import { useModel } from './context'
import type { WidgetProps } from './context'

/** Words the designer wrote. */
export function TextWidget(p: WidgetProps) {
  const text = p.def.text ?? ''
  if (text === '') return null
  return (
    <WidgetFrame {...p} name={typeof p.def.label === 'string' ? p.def.label : spoken(text).slice(0, 40)} hug>
      <Scroll label="Note"><p className={css.text}><RichText text={text} /></p></Scroll>
    </WidgetFrame>
  )
}

/** A picture: felt, a logo, a map backdrop. Decorative unless it has alt text. */
export function PictureWidget(p: WidgetProps) {
  const { def } = p
  const image = toImageRef(def.imageRef ?? def.image)
  if (!image) return null
  const alt = def.alt ?? ''
  return (
    <WidgetFrame {...p} name={alt || 'Picture'}>
      <Fit className={css.pictureBox}>
        <GameImage image={image} alt={alt} decorative={alt === ''} fit="contain" className={css.picture} />
      </Fit>
    </WidgetFrame>
  )
}

/** One action as a button: a game action, "Take back" (`$undo`) or "End turn" (`$endTurn`). */
export function ButtonWidget(p: WidgetProps) {
  const m = useModel()
  const { view, picker, canAct, prompt, ask } = m
  const of = p.def.of ?? ''
  const free = canAct && !prompt && !ask && picker.form === null
  let buttons: { key: string; text: string; on: boolean; go: () => void; primary?: boolean }[] = []
  if (of === UNDO) {
    const t = view.undo?.available && !m.sideOnly ? undoText(view.undo) : null
    buttons = [{ key: 'undo', text: t?.label ?? 'Take back', on: t !== null && m.takeBackKey !== null, go: m.takeBack }]
  } else if (of === END_TURN) {
    buttons = [{ key: 'end', text: 'End turn', on: free && m.hasEndTurn, go: m.endTurn, primary: true }]
  } else {
    const found = picker.bar.buttons.filter(b => b.action.type === of)
    if (found.length > 0) buttons = found.map(b => ({ key: JSON.stringify(b.action.params), text: b.text, on: free, go: () => picker.send(b.action) }))
    else buttons = [{ key: 'none', text: view.legalActions.find(a => a.type === of)?.label ?? of, on: false, go: () => undefined }]
  }
  return (
    <WidgetFrame {...p} name={typeof p.def.label === 'string' ? p.def.label : spoken(buttons[0]?.text ?? 'Button')}>
      <div className={`${css.content} ${css.buttons}`}>
        {buttons.map(b => (
          <button key={b.key} type="button" disabled={!b.on} className={`btn ${b.primary ? `btn-primary ${styles.primaryBtn}` : 'btn-secondary'} ${css.bigBtn}`} onClick={b.go}>
            <RichText text={b.text} />
          </button>
        ))}
      </div>
    </WidgetFrame>
  )
}

/** The game log. */
export function LogWidget(p: WidgetProps) {
  const { view } = useModel()
  // A game that writes nothing in its log has none: an empty box says nothing.
  if (view.log.length === 0) return null
  return (
    <WidgetFrame {...p} name="Game log" hug>
      <div className={`${css.content} ${css.logBox}`}><LogPanel log={view.log} fill /></div>
    </WidgetFrame>
  )
}
