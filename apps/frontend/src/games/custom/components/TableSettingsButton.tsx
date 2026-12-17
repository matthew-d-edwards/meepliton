import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { LegalAction } from '../../../engine/types'
import free from './free.module.css'
import { KeysPanel } from './KeysPanel'
import { TableSettings } from './PromptPanel'

interface Props {
  askFirst: boolean
  onAskFirst: (on: boolean) => void
  shortcuts: boolean
  onShortcuts: (on: boolean) => void
  /** The ordinary actions on offer now, and whether "Take back" is: the keys panel lists what the game has offered. */
  legal: readonly LegalAction[]
  canTakeBack: boolean
}

/** One gear button at the top of the stage: the player's own settings and the game's keys, in a popover. */
export function TableSettingsButton({ askFirst, onAskFirst, shortcuts, onShortcuts, legal, canTakeBack }: Props) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const btn = useRef<HTMLButtonElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const first = useRef<HTMLInputElement>(null)
  const close = (back: boolean) => { setOpen(false); if (back) btn.current?.focus() }
  useEffect(() => { if (open) first.current?.focus() }, [open])
  // A click or tap anywhere else closes it (focus stays where the player put it).
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (root.current && e.target instanceof Node && !root.current.contains(e.target)) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(true) } }
  return (
    <div className={free.gear} ref={root} onKeyDown={onKey}>
      <button
        ref={btn}
        type="button"
        className={`btn btn-secondary ${free.gearBtn}`}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Table settings"
        onClick={() => setOpen(o => !o)}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" className={free.gearIcon}>
          <path fill="currentColor" d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6a.5.5 0 0 0 .1-.6l-2-3.5a.5.5 0 0 0-.6-.2l-2.5 1a7.3 7.3 0 0 0-1.7-1l-.4-2.6a.5.5 0 0 0-.5-.4h-4a.5.5 0 0 0-.5.4l-.4 2.6c-.6.2-1.2.6-1.7 1l-2.5-1a.5.5 0 0 0-.6.2l-2 3.5a.5.5 0 0 0 .1.6L4.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6a.5.5 0 0 0-.1.6l2 3.5c.1.2.4.3.6.2l2.5-1c.5.4 1.1.8 1.7 1l.4 2.6c0 .2.2.4.5.4h4c.3 0 .5-.2.5-.4l.4-2.6c.6-.2 1.2-.6 1.7-1l2.5 1c.2.1.5 0 .6-.2l2-3.5a.5.5 0 0 0-.1-.6L19.4 13zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z" />
        </svg>
      </button>
      <div id={panelId} className={free.gearPanel} role="group" aria-label="Table settings" hidden={!open}>
        <TableSettings askFirst={askFirst} onChange={onAskFirst} shortcuts={shortcuts} onShortcuts={onShortcuts} firstRef={first} />
        <KeysPanel legal={legal} canTakeBack={canTakeBack} enabled={shortcuts} />
        <button type="button" className={`btn btn-secondary btn-sm ${free.gearClose}`} onClick={() => close(true)}>Close</button>
      </div>
    </div>
  )
}
