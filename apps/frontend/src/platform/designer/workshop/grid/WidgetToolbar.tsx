import type { CSSProperties } from 'react'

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

interface Props {
  name: string
  buttons: ToolButton[]
  style: CSSProperties
  /** Focus returns to the frame on Escape. */
  onEscape: () => void
}

/** The few buttons for the selected widget: Edit, Count, Off, Delete. Nothing else, no menu. */
export function WidgetToolbar({ name, buttons, style, onEscape }: Props) {
  return (
    <div
      className="dz-gr-toolbar" role="toolbar" aria-label={`${name}: actions`} style={style}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onEscape() } }}
      onPointerDown={e => e.stopPropagation()}
    >
      <span className="dz-gr-toolname">{name}</span>
      {buttons.map(b => (
        <button
          key={b.id} type="button" className={`dz-gr-toolbtn${b.danger ? ' dz-gr-danger' : ''}`} title={b.title}
          aria-pressed={b.pressed} disabled={b.disabled} onClick={b.run}
        >{b.label}</button>
      ))}
    </div>
  )
}
