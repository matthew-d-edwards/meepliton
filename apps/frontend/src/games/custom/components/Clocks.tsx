import { useEffect, useMemo, useRef, useState } from 'react'
import type { CustomView } from '../../../engine/types'
import styles from '../styles.module.css'

export interface ClockItem { id: string; label: string; dueAt: number }

/** The running clocks the view shows: the phase limit and every named timer. */
export function clockItems(view: Pick<CustomView, 'timers' | 'phaseDueAt' | 'phaseLabel'>): ClockItem[] {
  const out: ClockItem[] = []
  const phase = view.phaseDueAt ? Date.parse(view.phaseDueAt) : NaN
  if (Number.isFinite(phase)) out.push({ id: 'phase', label: view.phaseLabel ? `${view.phaseLabel}: time left` : 'Time left', dueAt: phase })
  for (const t of view.timers ?? []) {
    const due = Date.parse(t.dueAt)
    if (Number.isFinite(due)) out.push({ id: `timer|${t.name}`, label: t.label || t.name, dueAt: due })
  }
  return out
}

export function secondsLeft(dueAt: number, now: number): number {
  return Math.max(0, Math.ceil((dueAt - now) / 1000))
}

/** 75 -> "1:15", 3700 -> "1:01:40". */
export function formatLeft(total: number): string {
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** Spoken form: "1 minute 15 seconds". */
export function spokenLeft(total: number): string {
  const m = Math.floor(total / 60)
  const s = total % 60
  const parts: string[] = []
  if (m > 0) parts.push(`${m} ${m === 1 ? 'minute' : 'minutes'}`)
  if (s > 0 || m === 0) parts.push(`${s} ${s === 1 ? 'second' : 'seconds'}`)
  return parts.join(' ')
}

/** Seconds-left marks that are worth a spoken update; every other tick stays silent. */
export const ANNOUNCE_AT = [60, 30, 10, 0]
/** Wait before asking again when a tick has not changed the clock. */
export const RETRY_MS = 2000

/**
 * Re-renders every second while clocks run, sends the built-in `$tick` when one is due (once, then again
 * after RETRY_MS while it is still due), and says the time left at ANNOUNCE_AT only.
 */
export function useClocks(items: ClockItem[], send: ((action: unknown) => void) | null) {
  const signature = items.map(i => `${i.id}@${i.dueAt}`).join('|')
  const stable = useMemo(() => items, [signature]) // eslint-disable-line react-hooks/exhaustive-deps
  const [now, setNow] = useState(() => Date.now())
  const [spoken, setSpoken] = useState('')
  const lastTick = useRef(0)
  const said = useRef<Set<string>>(new Set())
  const seen = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (stable.length === 0) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [stable])

  useEffect(() => {
    if (stable.length === 0) { lastTick.current = 0; return }
    const due = stable.some(i => i.dueAt <= now)
    if (!due) { lastTick.current = 0; return }
    if (send && (lastTick.current === 0 || now - lastTick.current >= RETRY_MS - 100)) {
      lastTick.current = now
      send({ type: '$tick', params: {} })
    }
  }, [now, stable, send])

  useEffect(() => {
    for (const i of stable) {
      const k = `${i.id}@${i.dueAt}`
      const left = secondsLeft(i.dueAt, now)
      if (!seen.current.has(k)) {
        // First sight of a clock: marks it is already past are not announced.
        seen.current.add(k)
        for (const m of ANNOUNCE_AT) if (left <= m) said.current.add(`${k}|${m}`)
        continue
      }
      const crossed = ANNOUNCE_AT.filter(m => left <= m && !said.current.has(`${k}|${m}`))
      if (crossed.length === 0) continue
      for (const m of crossed) said.current.add(`${k}|${m}`)
      setSpoken(left === 0 ? `${i.label}: time is up` : `${i.label}: ${spokenLeft(left)} left`)
    }
  }, [now, stable])

  return { now, spoken }
}

interface Props { items: ClockItem[]; now: number; spoken: string }

/** The countdowns, in text. Silent to screen readers except for the sparse spoken updates. */
export function Clocks({ items, now, spoken }: Props) {
  return (
    <>
      {items.length > 0 && (
        <ul className={styles.clocks} aria-label="Clocks">
          {items.map(i => {
            const left = secondsLeft(i.dueAt, now)
            const urgent = left > 0 && left <= 10
            return (
              <li key={i.id} className={`${styles.clock} ${urgent || left === 0 ? styles.clockUrgent : ''}`}>
                <span className={styles.clockLabel}>{i.label}</span>
                <span className={styles.clockTime}>
                  <span aria-hidden="true">{'\u23F1'} </span>{formatLeft(left)}
                </span>
                {urgent && <span className={styles.clockTag}>almost out</span>}
                {left === 0 && <span className={styles.clockTag}>time is up</span>}
              </li>
            )
          })}
        </ul>
      )}
      <p className="sr-only" role="status" aria-live="polite">{spoken}</p>
    </>
  )
}
