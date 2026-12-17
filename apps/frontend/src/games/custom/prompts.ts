// Prompts, taking a move back and ending the turn (section 20): what the table builds from the view.
import { useCallback, useState } from 'react'
import type { CustomAction, LegalAction, PromptChoice, PromptView, UndoView } from '../../engine/types'

/** Built-in actions the table shows in its own places, never in the ordinary action list. */
export const ANSWER = '$answer'
export const UNDO = '$undo'
export const END_TURN = '$endTurn'
export const CONFIRM_PROMPT = '$confirm'
export const END_TURN_PROMPT = '$endTurn'

const BUILT_IN = new Set([ANSWER, UNDO, END_TURN])

/** The legal actions a player takes from the table itself, without the built-ins that have their own controls. */
export function ordinaryActions(legal: readonly LegalAction[]): LegalAction[] {
  return legal.filter(a => !BUILT_IN.has(a.type))
}

export const answerAction = (prompt: PromptView, choice: string): CustomAction =>
  ({ type: ANSWER, params: { prompt: prompt.id, [prompt.param]: choice } })

export const undoAction = (): CustomAction => ({ type: UNDO, params: {} })
export const endTurnAction = (): CustomAction => ({ type: END_TURN, params: {} })

/** The prompt's answers as legal actions, so pieces on the table can be clicked and input forms reuse the action picker. */
export function promptActions(prompt: PromptView | undefined): LegalAction[] {
  if (!prompt) return []
  if (prompt.inputs && prompt.inputs.length > 0) {
    return [{ type: ANSWER, label: 'Answer', params: { prompt: prompt.id }, paramLabels: {}, inputs: prompt.inputs.map(i => (i.label === i.name ? { ...i, label: 'Your answer' } : i)) }]
  }
  if (prompt.param !== 'picked') return []
  return (prompt.choices ?? []).map(c => ({ type: ANSWER, label: c.label, params: { prompt: prompt.id, picked: c.id }, paramLabels: { picked: c.label } }))
}

const ORDER: Record<string, number> = { yes: 0, end: 0, no: 1, back: 1 }

/** Yes before No, End turn before Take back; the game's own order otherwise. */
export function orderedChoices(prompt: PromptView): PromptChoice[] {
  const list = [...(prompt.choices ?? [])]
  if (prompt.promptId !== CONFIRM_PROMPT && prompt.promptId !== END_TURN_PROMPT) return list
  return list.map((c, i) => ({ c, i })).sort((a, b) => (ORDER[a.c.id] ?? 2) - (ORDER[b.c.id] ?? 2) || a.i - b.i).map(x => x.c)
}

/** Whether the choice is the one the table makes the main button. */
export const isPrimaryChoice = (prompt: PromptView, c: PromptChoice): boolean =>
  (prompt.promptId === CONFIRM_PROMPT && c.id === 'yes') || (prompt.promptId === END_TURN_PROMPT && c.id === 'end')

/** "Take back: Move piece (b4 to c5)" and how many moves can still be taken back. */
export function undoText(undo: UndoView): { label: string; more: string | null } {
  const base = undo.label && undo.label.trim() !== '' ? undo.label : 'Take back'
  const label = /^take back/i.test(base) ? base : `Take back: ${base}`
  const more = undo.steps > 1 ? `${undo.steps - 1} more ${undo.steps - 1 === 1 ? 'move' : 'moves'} can be taken back after this` : null
  return { label, more }
}

/** Who is being waited on, in words: the public text when the game gives one. */
export function waitingText(waiting: readonly { player: string; text?: string }[], nameOf: (id: string) => string): string | null {
  if (waiting.length === 0) return null
  const parts: string[] = []
  const named: string[] = []
  for (const w of waiting) {
    if (w.text) { if (!parts.includes(w.text)) parts.push(w.text) } else if (!named.includes(nameOf(w.player))) named.push(nameOf(w.player))
  }
  if (named.length > 0) {
    const who = named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`
    parts.push(`Waiting for ${who} to answer`)
  }
  return parts.join('. ')
}

// ── "Ask me before every move": a per-browser setting ──────────────────────────

const ASK_KEY = 'meepliton.askBeforeMove'

function readAsk(): boolean {
  try { return window.localStorage.getItem(ASK_KEY) === '1' } catch { return false }
}

export function useAskBeforeMove(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState<boolean>(readAsk)
  const set = useCallback((v: boolean) => {
    setOn(v)
    try { window.localStorage.setItem(ASK_KEY, v ? '1' : '0') } catch { /* storage may be blocked: the setting then lasts until the page closes */ }
  }, [])
  return [on, set]
}

// ── "Keyboard shortcuts": a per-browser off switch for single-key shortcuts (WCAG 2.1.4) ──

const KEYS_KEY = 'meepliton.keyShortcuts'

function readKeys(): boolean {
  try { return window.localStorage.getItem(KEYS_KEY) !== '0' } catch { return true }
}

/** On unless the player turned it off. While off, no game key (including Z for taking a move back) does anything. */
export function useKeyboardShortcuts(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState<boolean>(readKeys)
  const set = useCallback((v: boolean) => {
    setOn(v)
    try { window.localStorage.setItem(KEYS_KEY, v ? '1' : '0') } catch { /* storage may be blocked: the setting then lasts until the page closes */ }
  }, [])
  return [on, set]
}

/** The status line while the turn is waiting to be ended. */
export function endTurnLine(prompt: PromptView): string {
  const canBack = (prompt.choices ?? []).some(c => c.id === 'back')
  return canBack ? 'Your turn is done \u2014 end it or take a move back' : 'Your turn is done \u2014 end it when you are ready'
}
