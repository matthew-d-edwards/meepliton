import type { CSSProperties, KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { HANDLES, Handle } from './geometry'

interface Props {
  id: string
  type: string
  /** Spoken: name, then where it is and how big. */
  label: string
  /** Seen: the short name (shown on the frame while it is selected or dragged). */
  name: string
  box: { left: number; top: number; width: number; height: number }
  /** The table behind could not be drawn: the frame carries its own name. */
  blank?: boolean
  selected: boolean
  grabbed: boolean
  moving: boolean
  pushed: boolean
  missing: boolean
  layer: string | undefined
  tabStop: boolean
  problem: string | null
  /** Focus return key for the drawer (`data-dz-focus`). */
  focusKey: string | undefined
  /** Id of the spoken keyboard hint. */
  describedBy?: string
  children?: ReactNode
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void
  onHandleDown: (e: ReactPointerEvent<HTMLElement>, h: Handle) => void
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void
  onFocus: () => void
  onBlur: () => void
  onDoubleClick: () => void
}

/** One rectangle on the canvas over a widget: takes the pointer and the keyboard, and shows the handles when selected. */
export function WidgetFrame(p: Props) {
  const style: CSSProperties = { left: p.box.left, top: p.box.top, width: p.box.width, height: p.box.height }
  return (
    <div
      className="dz-gr-frame" style={style} role="button" tabIndex={p.tabStop ? 0 : -1} aria-label={p.label} aria-describedby={p.describedBy}
      aria-current={p.selected ? 'true' : undefined} aria-roledescription={p.grabbed ? 'picked up widget' : 'widget'}
      data-wid={p.id} data-type={p.type} data-selected={p.selected ? 'true' : undefined} data-grabbed={p.grabbed ? 'true' : undefined}
      data-moving={p.moving ? 'true' : undefined} data-pushed={p.pushed ? 'true' : undefined} data-missing={p.missing ? 'true' : undefined}
      data-blank={p.blank ? 'true' : undefined} data-layer={p.layer} data-dz-focus={p.focusKey}
      onPointerDown={p.onPointerDown} onKeyDown={p.onKeyDown} onFocus={p.onFocus} onBlur={p.onBlur} onDoubleClick={p.onDoubleClick}
    >
      {(p.blank || p.grabbed || p.moving || p.pushed || p.missing || p.problem) && (
        <span className="dz-gr-tag" aria-hidden="true">
          {p.name}
          {p.grabbed ? ' \u2013 picked up' : ''}
          {p.missing ? ' \u2013 Missing' : ''}
          {p.pushed ? ' \u2013 moved down' : ''}
          {p.problem ? ` \u2013 ${p.problem}` : ''}
        </span>
      )}
      {p.selected && !p.grabbed && HANDLES.map(h => (
        <span key={h} className="dz-gr-handle" data-h={h} aria-hidden="true" onPointerDown={e => { e.stopPropagation(); p.onHandleDown(e, h) }} />
      ))}
      {p.children}
    </div>
  )
}
