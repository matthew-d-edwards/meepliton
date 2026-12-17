import type { CustomView } from '../../../engine/types'
import styles from '../styles.module.css'
import { repeatsLabel, tidy } from '../text'
import { RichText, spoken } from '../richText'
import { VarValue } from './VarValue'

interface Props {
  view: CustomView
  isSpectator: boolean
  isMyTurn: boolean
  turnText: string
}

export function GameHeader({ view, isSpectator, isMyTurn, turnText }: Props) {
  const shownGlobals = view.globals
  return (
    <header className={styles.header}>
      <div className={styles.titleRow}>
        <h2 className={styles.title}>{view.name}</h2>
        <span className={styles.phasePill}><RichText text={view.phaseLabel} /></span>
      </div>
      {view.status && !view.result && <p className={styles.status}><RichText text={tidy(view.status)} /></p>}
      {shownGlobals.length > 0 && (
        <ul className={styles.stats} aria-label="Game values">
          {shownGlobals.map(g => (
            <li key={g.id} className={styles.stat}>
              <span className={styles.statLabel}><RichText text={g.label} />: </span>
              <span className={styles.statValue}><VarValue v={g} /></span>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.turnBlock} aria-live="polite" aria-atomic="true">
        <span className="sr-only">{spoken(view.phaseLabel)}. </span>
        <p className={`${styles.turnLine} ${isMyTurn ? styles.myTurn : ''}`}>
          {isMyTurn && <span aria-hidden="true" className={styles.diamond}>{'\u25C6'} </span>}
          <RichText text={isSpectator && !view.result ? `Watching. ${turnText}` : turnText} />
        </p>
        {isMyTurn && view.prompt && !repeatsLabel(view.prompt, view.phaseLabel) && <p className={styles.prompt}><RichText text={view.prompt} /></p>}
      </div>
    </header>
  )
}
