import { useEffect, useRef, useState } from 'react'
import styles from '../styles.module.css'
import free from './free.module.css'
import { ZoneView } from './ZoneView'
import { zoneActionable } from '../display'
import { ActionsBody, footerKind, needsActions } from '../widgets/Actions'
import type { Blocks } from '../widgets/context'
import type { Cover } from '../widgets/cover'
import type { TableModel } from '../useTableModel'

interface Props { model: TableModel; blocks: Blocks; cover: Cover }

/**
 * The safety net (plan 4.4). Absent while nothing needs it. It carries what is playable but has no widget to live in:
 * actions with no on-table target, a question or form, undo and end turn, a thing that can be chosen with no widget,
 * the result, a one-word "Your turn", and the notice for a move the table turned down.
 */
export function Tray({ model: m, blocks, cover }: Props) {
  const kind = footerKind(m)
  const stuff = !cover.actions && needsActions(m, kind, cover.buttons)
  const over = kind === 'over' && !cover.actions
  const [resultShown, setResultShown] = useState(true)
  useEffect(() => { if (kind === 'over') setResultShown(true) }, [kind])
  // Focus follows the result: into it when it opens, onto "Show result" when it is put away (the button that had focus is gone).
  const resultRef = useRef<HTMLDivElement>(null)
  const showRef = useRef<HTMLButtonElement>(null)
  const putAway = useRef(false)
  const closeResult = (): void => { putAway.current = true; setResultShown(false) }
  const overNow = kind === 'over' && !cover.actions
  useEffect(() => {
    if (!overNow) { putAway.current = false; return }
    if (resultShown) { putAway.current = false; resultRef.current?.focus() }
    else if (putAway.current) { putAway.current = false; showRef.current?.focus() }
  }, [overNow, resultShown])
  const showActions = stuff && !over

  const picked = m.picker.selectedIds
  const strays: JSX.Element[] = []
  for (const z of m.shared) if (!cover.shared(z.id) && zoneActionable(z, m.pickSel, picked)) strays.push(<ZoneView key={`s|${z.id}`} zone={z} {...m.zoneProps} />)
  for (const b of blocks.copies) {
    const covered = b.owner === null ? cover.shared(b.id) : b.owner === m.me?.id ? cover.mineBoard(b.id) : cover.othersBoard(b.id)
    if (!covered && b.actionable) strays.push(<div key={`b|${b.owner ?? ''}|${b.id}`}>{b.node}</div>)
  }
  if (m.me) for (const z of m.zonesOf(m.me.id)) if (!cover.mine(z.id) && zoneActionable(z, m.pickSel, picked)) strays.push(<ZoneView key={`m|${z.key}`} zone={z} {...m.myZoneProps} />)
  for (const o of m.opponents) for (const z of m.zonesOf(o.id)) if (!cover.others(z.id) && zoneActionable(z, m.pickSel, picked)) strays.push(<ZoneView key={`o|${z.key}`} zone={z} {...m.zoneProps} />)

  const yourTurn = m.yourTurn && !cover.turn
  const toast = m.notice
  const needed = showActions || over || strays.length > 0 || yourTurn || toast !== null

  // The page keeps room for the tray at its bottom, so nothing is hidden behind it.
  const ref = useRef<HTMLDivElement>(null)
  const stage = m.stageRef
  useEffect(() => {
    const el = ref.current
    const host = stage.current
    if (!el || !host) return
    const apply = () => host.style.setProperty('--tray-h', getComputedStyle(el).position === 'fixed' ? `${el.offsetHeight}px` : '0px')
    apply()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => { ro.disconnect(); host.style.removeProperty('--tray-h') }
  }, [needed, stage])

  if (!needed) return null
  return (
    <div className={free.tray} ref={ref} data-tray="true" data-embedded={m.editHost ? 'true' : undefined}>
      {toast && (
        <p className={styles.softNotice} role="status">
          <span>{toast.text}</span>
          <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn}`} onClick={() => m.setNotice(null)}>OK</button>
        </p>
      )}
      {yourTurn && !showActions && <p className={free.turnChip}><span aria-hidden="true">{'\u25C6'} </span>Your turn</p>}
      {strays.length > 0 && <section className={free.strays} aria-label="Choose here">{strays}</section>}
      {showActions && (
        <div className={`${styles.footerRegion} ${free.trayActions}`} ref={m.actionsRef} tabIndex={-1} role="group" aria-label="Actions" data-skip="actions">
          {yourTurn && <p className={free.turnChip}><span aria-hidden="true">{'\u25C6'} </span>Your turn</p>}
          {ActionsBody({ m, kind, covered: cover.buttons })}
        </div>
      )}
      {over && (
        resultShown
          ? (
            <div className={free.result} ref={resultRef} role="dialog" aria-label="Game over" data-skip="actions" tabIndex={-1} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); closeResult() } }}>
              {ActionsBody({ m, kind: 'over' })}
              <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn}`} onClick={closeResult}>Close</button>
            </div>
          )
          : <button type="button" ref={showRef} className={`btn btn-primary ${styles.primaryBtn} ${free.showResult}`} onClick={() => setResultShown(true)}>Show result</button>
      )}
    </div>
  )
}
