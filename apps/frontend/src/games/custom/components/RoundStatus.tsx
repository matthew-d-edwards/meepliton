import type { CustomView, Json, LegalAction } from '../../../engine/types'
import styles from '../styles.module.css'
import { amountsText } from '../amounts'

/** A parameter's value in words: a list by its items, amounts as "clay 1, reed 1", a place or link by the table's name for it. */
export function paramText(v: Json, names?: ReadonlyMap<string, string>): string {
  if (Array.isArray(v)) return v.map(x => paramText(x, names)).join(', ')
  if (v !== null && typeof v === 'object') return amountsText(v) ?? JSON.stringify(v)
  return typeof v === 'string' ? names?.get(v) ?? v : String(v)
}

/** What the player chose, in words: the parameter labels when there are any, else the action label. */
export function describeAction(a: LegalAction, names?: ReadonlyMap<string, string>): string {
  const parts = Object.keys(a.params).map(k => a.paramLabels[k] ?? paramText(a.params[k], names))
  return parts.length > 0 ? parts.join(', ') : a.label
}

interface Props {
  view: CustomView
  myPlayerId: string
  nameOf: (id: string) => string
  /** In a small box: only the summary shows; the list of who is locked in stays for screen readers. */
  compact?: boolean
}

/** Simultaneous rounds: who has locked in, in words. */
export function RoundStatus({ view, myPlayerId, nameOf, compact = false }: Props) {
  const waiting = view.activePlayerIds.filter(id => !view.submittedPlayerIds.includes(id))
  return (
    <section className={styles.round} aria-label="Round status">
      <p className={styles.roundSummary}>
        {waiting.length === 0
          ? 'Everyone has chosen.'
          : `${view.submittedPlayerIds.length} of ${view.activePlayerIds.length} chosen, ${waiting.length} still choosing.`}
      </p>
      <ul className={`${styles.roundList} ${compact ? 'sr-only' : ''}`}>
        {view.activePlayerIds.map(id => {
          const locked = view.submittedPlayerIds.includes(id)
          return (
            <li key={id} className={`${styles.roundRow} ${locked ? styles.roundLocked : ''}`}>
              <span aria-hidden="true">{locked ? '\u2713' : '\u2026'}</span>
              <span>{id === myPlayerId ? 'You' : nameOf(id)}</span>
              <span className={styles.roundState}>{locked ? 'locked in' : 'choosing'}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
