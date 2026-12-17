import { useEffect, useId, useRef, useState } from 'react'
import styles from '../styles.module.css'
import { RichText } from '../richText'

export function LogPanel({ log }: { log: string[] }) {
  const id = useId()
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 700px)').matches)
  const listRef = useRef<HTMLOListElement>(null)
  const atBottom = useRef(true)

  useEffect(() => {
    const el = listRef.current
    if (el && atBottom.current) el.scrollTop = el.scrollHeight
  }, [log, open])

  return (
    <section className={styles.log}>
      <h3 className={styles.logHeading}>
        <button type="button" className={styles.logToggle} aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
          Game log ({log.length}) <span aria-hidden="true">{open ? '\u25B4' : '\u25BE'}</span>
        </button>
      </h3>
      {open && (
        <ol
          id={id}
          ref={listRef}
          className={styles.logList}
          tabIndex={0}
          aria-label="Game log entries"
          onScroll={e => {
            const t = e.currentTarget
            atBottom.current = t.scrollHeight - t.scrollTop - t.clientHeight < 8
          }}
        >
          {log.map((line, i) => <li key={i}><RichText text={line} /></li>)}
        </ol>
      )}
    </section>
  )
}
