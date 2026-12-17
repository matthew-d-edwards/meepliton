import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CustomAction, Json, LegalAction } from '../../engine/types'

export interface Selection { param: string; value: Json }

/** A rendered group of choice buttons shown after a card has been picked. */
export interface ChoiceGroup {
  type: string
  label: string
  choices: { action: LegalAction; text: string }[]
}

export interface ActionBarModel {
  /** Actions shown as buttons straight away (no card parameter). */
  buttons: { action: LegalAction; text: string }[]
  /** Distinct labels of card-bound actions, for the hint line. */
  cardActionLabels: string[]
  /** Choices to make after a card pick; empty when nothing is selected. */
  groups: ChoiceGroup[]
}

function deepEqual(a: Json | undefined, b: Json | undefined): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function isCardValue(v: Json, cardIds: ReadonlySet<string>): v is string {
  return typeof v === 'string' && cardIds.has(v)
}

/** Legal actions consistent with every selection made so far. */
export function narrowActions(legal: LegalAction[], selected: Selection[]): LegalAction[] {
  return legal.filter(a => selected.every(s => s.param in a.params && deepEqual(a.params[s.param], s.value)))
}

/** cardId -> param name under which it occurs in the candidates (first param in key order wins). */
export function selectableCards(
  candidates: LegalAction[],
  cardIds: ReadonlySet<string>,
  selected: Selection[],
): Map<string, string> {
  const taken = new Set(selected.map(s => s.param))
  const out = new Map<string, string>()
  for (const a of candidates) {
    for (const [param, value] of Object.entries(a.params)) {
      if (taken.has(param)) continue
      if (isCardValue(value, cardIds) && !out.has(value)) out.set(value, param)
    }
  }
  return out
}

export interface PickResult {
  selected: Selection[]
  /** Set when exactly one candidate remains: dispatch it now. */
  dispatch: LegalAction | null
}

/** Pure step for clicking a card. Clicking an already selected card removes it (and any later picks). */
export function pickCard(
  legal: LegalAction[],
  selected: Selection[],
  cardId: string,
  cardIds: ReadonlySet<string>,
): PickResult {
  const existing = selected.findIndex(s => s.value === cardId)
  if (existing >= 0) return { selected: selected.slice(0, existing), dispatch: null }
  const candidates = narrowActions(legal, selected)
  const param = selectableCards(candidates, cardIds, selected).get(cardId)
  if (param === undefined) return { selected, dispatch: null }
  const next = [...selected, { param, value: cardId }]
  const remaining = narrowActions(legal, next)
  return { selected: next, dispatch: remaining.length === 1 ? remaining[0] : null }
}

function joinLabels(action: LegalAction, skip: ReadonlySet<string>): string {
  return Object.keys(action.params)
    .filter(k => !skip.has(k))
    .map(k => action.paramLabels[k] ?? String(action.params[k]))
    .join(' / ')
}

/** Everything the action bar renders, derived from the candidates. */
export function buildActionBar(
  candidates: LegalAction[],
  selected: Selection[],
  cardIds: ReadonlySet<string>,
): ActionBarModel {
  if (selected.length > 0) {
    const skip = new Set(selected.map(s => s.param))
    const byType = new Map<string, ChoiceGroup>()
    for (const a of candidates) {
      let g = byType.get(a.type)
      if (!g) { g = { type: a.type, label: a.label, choices: [] }; byType.set(a.type, g) }
      g.choices.push({ action: a, text: joinLabels(a, skip) || a.label })
    }
    return { buttons: [], cardActionLabels: [], groups: [...byType.values()] }
  }
  const buttons: ActionBarModel['buttons'] = []
  const cardLabels: string[] = []
  for (const a of candidates) {
    if (Object.values(a.params).some(v => isCardValue(v, cardIds))) {
      if (!cardLabels.includes(a.label)) cardLabels.push(a.label)
      continue
    }
    const extra = joinLabels(a, new Set())
    buttons.push({ action: a, text: extra ? `${a.label}: ${extra}` : a.label })
  }
  return { buttons, cardActionLabels: cardLabels, groups: [] }
}

function legalKey(legal: LegalAction[]): string {
  return legal.map(a => `${a.type}|${JSON.stringify(a.params)}`).join('\n')
}

export function useActionPicker(
  legal: LegalAction[],
  cardIds: ReadonlySet<string>,
  dispatch: (action: unknown) => void,
) {
  const key = useMemo(() => legalKey(legal), [legal])
  const [state, setState] = useState<{ key: string; items: Selection[] }>({ key, items: [] })
  // A selection belongs to one set of legal actions; a new set discards it.
  const selected = useMemo(() => (state.key === key ? state.items : []), [state, key])

  const send = useCallback((a: LegalAction) => {
    setState({ key, items: [] })
    dispatch({ type: a.type, params: a.params } satisfies CustomAction)
  }, [dispatch, key])

  const pick = useCallback((cardId: string) => {
    const r = pickCard(legal, selected, cardId, cardIds)
    if (r.dispatch) send(r.dispatch)
    else setState({ key, items: r.selected })
  }, [legal, selected, cardIds, send, key])

  const cancel = useCallback(() => setState({ key, items: selected.slice(0, -1) }), [key, selected])
  const clear = useCallback(() => setState({ key, items: [] }), [key])

  useEffect(() => {
    if (selected.length === 0) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') clear() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected.length, clear])

  const candidates = useMemo(() => narrowActions(legal, selected), [legal, selected])
  const selectable = useMemo(() => selectableCards(candidates, cardIds, selected), [candidates, cardIds, selected])
  const selectedIds = useMemo(() => new Set(selected.map(s => String(s.value))), [selected])
  const bar = useMemo(() => buildActionBar(candidates, selected, cardIds), [candidates, selected, cardIds])

  return { selected, selectedIds, selectable, bar, pick, send, cancel, clear }
}
