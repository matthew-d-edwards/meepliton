import { useEffect, useId, useRef, useState } from 'react'
import styles from '../styles.module.css'
import { RichText } from '../richText'

/** `fill`: the log is a table widget: always open, and the list fills the box and scrolls inside it. */
export function LogPanel({ log, fill = false }: { log: string[]; fill?: boolean }) {
  const id = useId()
  const [openOnPhone, setOpen] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 700px)').matches)
  const open = fill || openOnPhone
  const listRef = useRef<HTMLOListElement>(null)
  const atBottom = useRef(true)

  useEffect(() => {
    const el = listRef.current
    if (el && atBottom.current) el.scrollTop = el.scrollHeight
  }, [log, open])

  return (
    <section className={`${styles.log} ${fill ? styles.logFill : ''}`}>
      <h3 className={styles.logHeading}>
        {fill
          ? <span className={styles.logToggle}>Game log ({log.length})</span>
          : (
            <button type="button" className={styles.logToggle} aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
              Game log ({log.length}) <span aria-hidden="true">{open ? '\u25B4' : '\u25BE'}</span>
            </button>
          )}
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
