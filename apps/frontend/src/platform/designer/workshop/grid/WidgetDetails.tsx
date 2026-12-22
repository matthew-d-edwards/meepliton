import { CSSProperties, useEffect, useRef, useState } from 'react'
import type { GameDefinition, WidgetDef } from '../../../../engine/types'
import type { WidgetProps } from './gridModel'

interface Props {
  def: GameDefinition
  widget: WidgetDef
  name: string
  readOnly: boolean
  style: CSSProperties
  apply: (props: WidgetProps, label: string) => void
  onClose: () => void
}

/** Settings of a widget that is not a thing in the game (a title, the log, a button...). Short, and applied as you go. */
export function WidgetDetails({ def, widget: w, name, readOnly, style, apply, onClose }: Props) {
  const [label, setLabel] = useState(typeof w.label === 'string' ? w.label : '')
  const [text, setText] = useState(w.text ?? '')
  const [alt, setAlt] = useState(w.alt ?? '')
  const first = useRef<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null>(null)
  const box = useRef<HTMLDivElement>(null)
  // A popup that opens near the bottom of the table scrolls into view: its last row and its Done button are never cut off.
  useEffect(() => { first.current?.focus({ preventScroll: true }); box.current?.scrollIntoView?.({ block: 'nearest' }) }, [])
  useEffect(() => { setLabel(typeof w.label === 'string' ? w.label : ''); setText(w.text ?? ''); setAlt(w.alt ?? '') }, [w.id, w.label, w.text, w.alt])
  const noHeading = w.label === false
  const assets = (def.assets ?? []).filter(a => (a as { kind?: string }).kind === undefined || (a as { kind?: string }).kind === 'image')
  const seg = <T extends string>(value: T | undefined, fallback: T, options: [T, string][], set: (v: T) => void, group: string) => (
    <div className="dz-gr-seg-row" role="group" aria-label={group}>
      {options.map(([v, l]) => (
        <button key={v} type="button" className="dz-quiet dz-gr-seg" aria-pressed={(value ?? fallback) === v} disabled={readOnly} onClick={() => set(v)}>{l}</button>
      ))}
    </div>
  )
  const fitDefault = (['board', 'value', 'values', 'turn', 'title', 'clock', 'button', 'picture'] as string[]).includes(w.type) ? 'fit' : 'scroll'
  return (
    <div
      ref={box} className="dz-gr-details" role="group" aria-label={`${name}: settings`} style={style}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }}
      onPointerDown={e => e.stopPropagation()}
    >
      <div className="dz-gr-details-head">
        <strong>{name}</strong>
        <button type="button" className="dz-quiet" onClick={onClose}>Done</button>
      </div>
      {w.type === 'button' && (
        <label className="dz-gr-field"><span>Does</span>
          <select ref={el => { first.current = el }} value={w.of ?? ''} disabled={readOnly} onChange={e => apply({ of: e.target.value }, `Change ${name}`)}>
            {def.actions.map(a => <option key={a.id} value={a.id}>{a.label ?? a.id}</option>)}
            <option value="$undo">Undo</option>
            <option value="$endTurn">End turn</option>
          </select>
        </label>
      )}
      <label className="dz-gr-field"><span>Heading</span>
        <input
          ref={el => { if (w.type !== 'button') first.current = el }} type="text" value={label} disabled={readOnly || noHeading}
          onChange={e => setLabel(e.target.value)}
          onBlur={() => { if (label !== (typeof w.label === 'string' ? w.label : '')) apply({ label: label === '' ? null : label }, `Rename ${name}`) }}
          onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        />
      </label>
      <label className="dz-gr-check"><input type="checkbox" checked={noHeading} disabled={readOnly} onChange={e => apply({ label: e.target.checked ? false : null }, `Heading ${e.target.checked ? 'off' : 'on'} for ${name}`)} /> No heading</label>
      {w.type === 'turn' && (
        <label className="dz-gr-check"><input type="checkbox" checked={w.status !== false} disabled={readOnly} onChange={e => apply({ status: e.target.checked ? null : false }, `Status line ${e.target.checked ? 'on' : 'off'}`)} /> Status line</label>
      )}
      {w.type === 'text' && (
        <label className="dz-gr-field"><span>Text</span>
          <textarea rows={3} maxLength={1000} value={text} disabled={readOnly} onChange={e => setText(e.target.value)}
            onBlur={() => { if (text !== (w.text ?? '')) apply({ text }, `Edit ${name}`) }} />
        </label>
      )}
      {w.type === 'picture' && (
        <>
          <label className="dz-gr-field"><span>Picture</span>
            <select value={w.image ?? ''} disabled={readOnly} onChange={e => apply({ image: e.target.value === '' ? null : e.target.value }, `Picture for ${name}`)}>
              <option value="">None</option>
              {assets.map(a => <option key={a.name} value={a.name}>{a.name}</option>)}
            </select>
          </label>
          <label className="dz-gr-field"><span>Describe it</span>
            <input type="text" value={alt} disabled={readOnly} onChange={e => setAlt(e.target.value)}
              onBlur={() => { if (alt !== (w.alt ?? '')) apply({ alt }, `Describe ${name}`) }}
              onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
          </label>
        </>
      )}
      <div className="dz-gr-field"><span>Frame</span>{seg(w.frame, w.type === 'turn' || w.type === 'tabs' ? 'panel' : 'plain', [['panel', 'Panel'], ['plain', 'Plain']], v => apply({ frame: v }, `Frame for ${name}`), 'Frame')}</div>
      <div className="dz-gr-field"><span>Content</span>{seg(w.fit, fitDefault as 'fit' | 'scroll', [['fit', 'Fit'], ['scroll', 'Scroll']], v => apply({ fit: v }, `Fit for ${name}`), 'Content')}</div>
      <div className="dz-gr-field"><span>Layer</span>{seg(w.layer ?? 'normal', 'normal', [['back', 'Behind'], ['normal', 'Normal'], ['front', 'In front']], v => apply({ layer: v === 'normal' ? null : v }, `Layer for ${name}`), 'Layer')}</div>
    </div>
  )
}
