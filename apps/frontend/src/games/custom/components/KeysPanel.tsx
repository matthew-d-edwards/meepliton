import { useEffect, useId, useState } from 'react'
import type { LegalAction } from '../../../engine/types'
import styles from '../styles.module.css'
import { RichText } from '../richText'
import { keyWords } from '../inputs'

interface Props {
  /** The ordinary actions on offer now. */
  legal: readonly LegalAction[]
  /** Whether "Take back" is on offer now. */
  canTakeBack: boolean
  /** The "Keyboard shortcuts" switch. */
  enabled?: boolean
}

type Seen = Record<string, string[]>
const TAKE_BACK = 'Take back'

/** Every key the game has offered so far this visit, and what it does: "Keys for this game". */
export function KeysPanel({ legal, canTakeBack, enabled = true }: Props) {
  const [seen, setSeen] = useState<Seen>({})
  const [backSeen, setBackSeen] = useState(false)
  const headingId = useId()
  useEffect(() => {
    setSeen(prev => {
      let next: Seen | null = null
      for (const a of legal) {
        const k = a.input?.key
        if (!k) continue
        const labels: string[] = (next ?? prev)[k] ?? []
        if (labels.includes(a.label)) continue
        next = { ...(next ?? prev), [k]: [...labels, a.label] }
      }
      return next ?? prev
    })
  }, [legal])
  useEffect(() => { if (canTakeBack) setBackSeen(true) }, [canTakeBack])
  const now = new Set(legal.flatMap(a => (a.input?.key ? [a.input.key] : [])))
  const keys = Object.keys(seen)
  if (keys.length === 0 && !backSeen) return null
  return (
    <section className={styles.tableSettings} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.keysHeading}>Keys for this game</h3>
      {!enabled && <p className={styles.keyNote}>Keyboard shortcuts are off. Turn them on in Table settings.</p>}
      <ul className={styles.keyList}>
        {keys.map(k => (
          <li key={k}>
            <kbd className={styles.keyCap}>{keyWords(k)}</kbd>{' '}
            <RichText text={seen[k].join(' or ')} />
            {!now.has(k) && <span className={styles.keyNote}> (not available now)</span>}
          </li>
        ))}
        {backSeen && (
          <li>
            <kbd className={styles.keyCap}>Z</kbd> {TAKE_BACK}
            {!canTakeBack && <span className={styles.keyNote}> (not available now)</span>}
          </li>
        )}
      </ul>
      <p className={styles.keyNote}>Keys are ignored while you type in a box. All of these can also be done with the buttons and by choosing pieces.</p>
    </section>
  )
}
