import { useEffect, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { TableView } from '../../../engine/types'
import styles from '../layout.module.css'
import { resolveTable } from '../tableLayout'
import { GroupBlock } from './GroupBlock'
import type { Block } from './GroupBlock'

/** True on a phone-width screen (the same 700 px line the rest of the renderer uses). */
function usePhoneWidth(): boolean {
  const q = '(max-width: 699px)'
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(q).matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const m = window.matchMedia(q)
    const on = () => setPhone(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return phone
}

interface Props {
  table: TableView
  /** Shared zones and boards that are drawn, in definition order. */
  items: ReadonlyMap<string, Block>
  status: ReactNode
  /** Null when the viewer has no seat. */
  me: { node: ReactNode; actionable: boolean } | null
  players: { node: ReactNode; actionable: boolean } | null
  log: ReactNode
  /** The action bar, form, notices, waiting text or game-over panel. Null when there is none. */
  actions: ReactNode
  /** A form or the game-over panel is showing: it flows with the page (right under `me`) instead of sticking to the bottom. */
  actionsFlow: boolean
}

export function TableLayout({ table, items, status, me, players, log, actions, actionsFlow }: Props) {
  const phone = usePhoneWidth()
  const small = new Set([...items].filter(([, b]) => b.small).map(([n]) => n))
  const builtIns = new Set<string>(['status', 'log'])
  if (me) builtIns.add('me')
  if (players) builtIns.add('players')
  if (actions) builtIns.add('actions')
  const resolved = resolveTable({ table, items: [...items.keys()], small, builtIns })

  const blockOf = (name: string): Block | null => {
    if (name === 'status') return { label: 'Status', node: status, actionable: false }
    if (name === 'log') return { label: 'Game log', node: log, actionable: false }
    if (name === 'players') return players ? { label: 'Players', node: players.node, actionable: players.actionable } : null
    if (name === 'me') return me ? { label: 'You', node: me.node, actionable: me.actionable } : null
    return items.get(name) ?? null
  }
  const outside = (members: string[]) => [...items.entries()].some(([n, b]) => b.actionable && !members.includes(n)) || !!me?.actionable || !!players?.actionable

  const render = (name: string, withActions: boolean): ReactNode => {
    const info = resolved.groupInfo.get(name)
    if (info) {
      const names = resolved.groups.get(name) ?? []
      const members = names.flatMap(n => { const b = items.get(n); return b ? [{ name: n, block: b }] : [] })
      return <GroupBlock label={info.label} members={members} tabs={info.tabs} othersActionable={outside(names)} />
    }
    if (name === 'me' && withActions && actions) return <div className={styles.stack}>{me?.node}{actions}</div>
    return blockOf(name)?.node ?? null
  }

  if (phone) {
    const listed = resolved.phone.includes('actions')
    const order = [...resolved.phone]
    if (!listed && actions) {
      // Not placed by the designer: a sticky bar at the bottom, or flowing under `me` while a form or the result is open.
      const at = actionsFlow ? order.indexOf('me') + 1 : order.length
      order.splice(at, 0, 'actions')
    }
    return (
      <div className={styles.phone} data-layout="phone">
        {order.map(name => name === 'actions'
          ? <div key={name} className={`${styles.actionsSlot} ${!listed && !actionsFlow ? styles.sticky : ''}`}>{actions}</div>
          : <div key={name} className={styles.phoneBlock}>{render(name, false)}</div>)}
      </div>
    )
  }

  const followsMe = !resolved.cells.some(c => c.name === 'actions')
  return (
    <div className={styles.grid} data-layout="grid">
      {resolved.cells.map(c => {
        const pos: CSSProperties = { gridColumn: `${c.col} / span ${c.w}`, gridRow: `${c.row} / span ${c.h}` }
        return (
          <div key={c.name} className={`${styles.cell} ${c.name === 'status' ? styles.cellStatus : c.name === 'players' ? styles.cellPlayers : c.name === 'me' ? styles.cellMe : ''}`} style={pos} data-area={c.name}>
            {render(c.name, followsMe)}
          </div>
        )
      })}
    </div>
  )
}
