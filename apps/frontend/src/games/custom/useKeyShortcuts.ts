// Keys mapped onto actions (section 21.3), plus `z` for taking a move back.
import { useEffect, useRef } from 'react'
import type { LegalAction } from '../../engine/types'
import type { TargetIndex } from './targets'
import type { Selection } from './useActionPicker'
import { keyAction, pressedName } from './inputs'

export interface KeyDeps {
  /** The ordinary actions that keys may take; empty while a question, a form or a "Do this?" is open. */
  legal: readonly LegalAction[]
  ix: TargetIndex
  selected: readonly Selection[]
  send: (a: LegalAction) => void
  /** Set when "Take back" is on offer. */
  takeBack: (() => void) | null
  announce: (text: string) => void
  /** The player's "Keyboard shortcuts" switch. When false, no key does anything (WCAG 2.1.4). */
  enabled: boolean
}

const TEXT_FIELD = /^(input|textarea|select)$/i

/** Typing in a box, holding a modifier, or Enter / Space on a button belong to the browser, not to the game. */
export function keyIsForTheGame(e: Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'metaKey' | 'repeat' | 'defaultPrevented' | 'key'>, active: Element | null): boolean {
  if (e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return false
  if (active) {
    if (TEXT_FIELD.test(active.tagName) || (active as HTMLElement).isContentEditable) return false
    if ((e.key === 'Enter' || e.key === ' ') && active.closest('button, a[href], summary, [role="button"]')) return false
  }
  return true
}

export function useKeyShortcuts(deps: KeyDeps) {
  const d = useRef(deps)
  d.current = deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const cur = d.current
      if (!cur.enabled) return
      const active = document.activeElement
      if (!keyIsForTheGame(e, active)) return
      if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return
      if (e.key === 'z') {
        if (cur.takeBack) { e.preventDefault(); cur.takeBack() }
        return
      }
      if (cur.legal.length === 0) return
      const focused = active?.closest('[data-target]')?.getAttribute('data-target') ?? null
      const r = keyAction(cur.legal, pressedName(e), cur.selected, focused, cur.ix)
      if (r.kind === 'none') return
      e.preventDefault()
      if (r.kind === 'send') cur.send(r.action)
      else cur.announce('Choose a piece first, then press the key again.')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
