import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import styles from '../widgets/widgets.module.css'

export interface Block { label: string; node: ReactNode; actionable: boolean; /** Compact (a count): packs several to a row when placed automatically. */ small?: boolean; /** Drawn only because it can be chosen right now (it is hidden or a count otherwise). */ promoted?: boolean }

interface Props {
  label: string
  members: { name: string; block: Block }[]
  tabs: boolean
  /** Something outside this group can be chosen: do not pull the player's eye away from it. */
  othersActionable: boolean
}

/** Several things in one area: stacked, or as an accessible tab list (section 18.2). */
export function GroupBlock({ label, members, tabs, othersActionable }: Props) {
  if (!tabs) {
    return <section className={styles.stack} aria-label={label}>{members.map(m => <div key={m.name}>{m.block.node}</div>)}</section>
  }
  return <Tabs label={label} members={members} othersActionable={othersActionable} />
}

function Tabs({ label, members, othersActionable }: Omit<Props, 'tabs'>) {
  const base = useId()
  const [picked, setPicked] = useState(members[0]?.name ?? '')
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const names = members.map(m => m.name)
  const current = names.includes(picked) ? picked : names[0]
  const actionable = members.filter(m => m.block.actionable).map(m => m.name)
  const signature = actionable.join('|')

  // Something became choosable in a tab that is not showing, and nothing else is: bring it forward, once.
  useEffect(() => {
    if (actionable.length === 0 || othersActionable || actionable.includes(current)) return
    setPicked(actionable[0])
  }, [signature]) // eslint-disable-line react-hooks/exhaustive-deps

  const onKey = (e: KeyboardEvent) => {
    const i = names.indexOf(current)
    let to = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % names.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + names.length) % names.length
    else if (e.key === 'Home') to = 0
    else if (e.key === 'End') to = names.length - 1
    if (to < 0) return
    e.preventDefault()
    setPicked(names[to])
    refs.current[names[to]]?.focus()
  }

  return (
    <section className={styles.tabs}>
      <div className={styles.tabList} role="tablist" aria-label={label} onKeyDown={onKey}>
        {members.map((m, i) => {
          const on = m.name === current
          return (
            <button
              key={m.name}
              ref={el => { refs.current[m.name] = el }}
              type="button"
              role="tab"
              id={`${base}-t${i}`}
              aria-selected={on}
              aria-controls={`${base}-p${i}`}
              tabIndex={on ? 0 : -1}
              className={`${styles.tab} ${on ? styles.tabOn : ''}`}
              onClick={() => setPicked(m.name)}
            >
              {m.block.label}
              {m.block.actionable && <><span className={styles.tabBadge} aria-hidden="true">Act</span><span className="sr-only">, you can choose something here</span></>}
            </button>
          )
        })}
      </div>
      {members.map((m, i) => (
        <div key={m.name} id={`${base}-p${i}`} role="tabpanel" aria-labelledby={`${base}-t${i}`} hidden={m.name !== current} className={styles.tabPanel}>
          {m.block.node}
        </div>
      ))}
    </section>
  )
}
