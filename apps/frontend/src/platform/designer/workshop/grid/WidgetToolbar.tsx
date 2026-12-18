import { useHelp } from '../../helpText'
import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { WidgetSeat } from '../../../../engine/types'
import { PxBox, placeToolbar } from './geometry'

export interface ToolButton {
  id: 'edit' | 'count' | 'off' | 'delete'
  label: string
  title: string
  /** For the Count toggle. */
  pressed?: boolean
  disabled?: boolean
  danger?: boolean
  run: () => void
}

/** Whose the widget shows (a per-player place or value): the viewer's own, the others', or everyone's. */
export interface ToolSeat {
  value: WidgetSeat
  disabled?: boolean
  set: (seat: WidgetSeat) => void
}

const SEATS: [WidgetSeat, string][] = [['me', 'Mine'], ['others', 'Others'], ['all', 'All']]

interface Props {
  name: string
  buttons: ToolButton[]
  seat?: ToolSeat
  /** The widget's box and the canvas around it (canvas pixels), and the part of the canvas in sight. Absent when pinned. */
  frame?: PxBox
  canvas?: { width: number; height: number }
  view?: { top: number; bottom: number; left: number; right: number }
  /** A narrow screen: the bar sits at an edge of the canvas instead of on the widget: the one the widget is farthest from. */
  pinned?: boolean
  children?: ReactNode
  /** Focus returns to the frame on Escape. */
  onEscape: () => void
}

/** The few buttons for the selected widget: Edit, Count, Off, Delete (and Whose, for a per-player place). Nothing else, no menu. */
export function WidgetToolbar({ name, buttons, seat, frame, canvas, view, pinned, onEscape }: Props) {
  const seatHelp = useHelp("Whose to show: yours, everyone else's, or all")
  const edge = pinned && frame && view && frame.top + frame.height / 2 - view.top < (view.bottom - view.top) / 2 ? 'bottom' : 'top'
  const ref = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)
  const f = frame
  useLayoutEffect(() => {
    const el = ref.current
    if (pinned || !el || !f || !canvas || !view) return
    const p = placeToolbar(f, { width: el.offsetWidth, height: el.offsetHeight }, canvas, view)
    setAt(cur => (cur && cur.left === p.left && cur.top === p.top ? cur : { left: p.left, top: p.top }))
  }, [pinned, f?.left, f?.top, f?.width, f?.height, canvas?.width, canvas?.height, view?.top, view?.bottom, view?.left, view?.right, buttons.length, seat !== undefined])
  const style = pinned ? undefined : at ? { left: at.left, top: at.top } : { left: 0, top: 0, visibility: 'hidden' as const }
  return (
    <div
      ref={ref} className="dz-gr-toolbar" data-pinned={pinned ? 'true' : undefined} data-edge={pinned ? edge : undefined} role="toolbar" aria-label={`${name}: actions`} style={style}
      onKeyDown={e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onEscape(); return }
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
        if (step === 0 || (e.target as HTMLElement).tagName === 'SELECT') return
        const list = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled)'))
        const at = list.indexOf(e.target as HTMLElement)
        if (at < 0 || list.length === 0) return
        e.preventDefault(); e.stopPropagation()
        list[(at + step + list.length) % list.length].focus()
      }}
      onPointerDown={e => e.stopPropagation()}
    >
      <span className="dz-gr-toolname">{name}</span>
      {seat && (
        <label className="dz-gr-toolseat" title="Whose to show: yours, everyone else's, or all">
          <span className="dz-gr-toolseat-word">Whose</span>
          <select aria-label={`${name}: whose to show`} aria-describedby={seatHelp.id} value={seat.value} disabled={seat.disabled} onChange={e => seat.set(e.target.value as WidgetSeat)}>
            {SEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {seatHelp.node}
        </label>
      )}
      {buttons.map(b => (
        <button
          key={b.id} type="button" className={`dz-gr-toolbtn${b.danger ? ' dz-gr-danger' : ''}`} title={b.title} aria-label={b.title === b.label || b.title.startsWith(`${b.label} `) ? `${b.label} ${name}` : `${b.label} ${name}: ${b.title}`}
          aria-pressed={b.pressed} disabled={b.disabled} onClick={b.run}
        >{b.label}</button>
      ))}
    </div>
  )
}
