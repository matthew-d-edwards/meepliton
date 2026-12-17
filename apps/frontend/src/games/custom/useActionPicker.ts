import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CustomAction, Json, LegalAction } from '../../engine/types'

export interface Selection { param: string; value: Json }

/** A rendered group of choice buttons shown after a target has been picked. */
export interface ChoiceGroup {
  type: string
  label: string
  choices: { action: LegalAction; text: string }[]
}

export interface ActionBarModel {
  /** Actions shown as buttons straight away (no target parameter). */
  buttons: { action: LegalAction; text: string }[]
  /** Distinct labels of target-bound actions, for the hint line. */
  targetActionLabels: string[]
  /** Choices to make after a target pick; empty when nothing is selected. */
  groups: ChoiceGroup[]
}

function deepEqual(a: Json | undefined, b: Json | undefined): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function isTargetValue(v: Json, targetIds: ReadonlySet<string>): v is string {
  return typeof v === 'string' && targetIds.has(v)
}

/** Legal actions consistent with every selection made so far. */
export function narrowActions(legal: LegalAction[], selected: Selection[]): LegalAction[] {
  return legal.filter(a => selected.every(s => s.param in a.params && deepEqual(a.params[s.param], s.value)))
}

/** targetId -> param name of the next target parameter of each candidate (parameters are picked in key order, e.g. piece then destination). */
export function selectableTargets(
  candidates: LegalAction[],
  targetIds: ReadonlySet<string>,
  selected: Selection[],
): Map<string, string> {
  const taken = new Set(selected.map(s => s.param))
  const out = new Map<string, string>()
  for (const a of candidates) {
    for (const [param, value] of Object.entries(a.params)) {
      if (taken.has(param)) continue
      if (!isTargetValue(value, targetIds)) continue
      if (!out.has(value)) out.set(value, param)
      break // targets are picked in parameter order: only the next one is offered
    }
  }
  return out
}

export interface PickResult {
  selected: Selection[]
  /** Set when exactly one candidate remains: dispatch it now. */
  dispatch: LegalAction | null
}

/** Pure step for clicking a target (card, piece or space). Clicking a selected target removes it (and any later picks). */
export function pickTarget(
  legal: LegalAction[],
  selected: Selection[],
  targetId: string,
  targetIds: ReadonlySet<string>,
): PickResult {
  const existing = selected.findIndex(s => s.value === targetId)
  if (existing >= 0) return { selected: selected.slice(0, existing), dispatch: null }
  const candidates = narrowActions(legal, selected)
  const param = selectableTargets(candidates, targetIds, selected).get(targetId)
  if (param === undefined) return { selected, dispatch: null }
  const next = [...selected, { param, value: targetId }]
  const remaining = narrowActions(legal, next)
  return { selected: next, dispatch: remaining.length === 1 ? remaining[0] : null }
}

/** targetId -> distinct labels of the candidate actions it could take part in (for accessible names). */
export function targetActionNames(
  candidates: LegalAction[],
  targetIds: ReadonlySet<string>,
  selected: Selection[],
): Map<string, string[]> {
  const taken = new Set(selected.map(s => s.param))
  const out = new Map<string, string[]>()
  for (const a of candidates) {
    for (const [param, value] of Object.entries(a.params)) {
      if (taken.has(param) || !isTargetValue(value, targetIds)) continue
      const list = out.get(value) ?? []
      if (!list.includes(a.label)) list.push(a.label)
      out.set(value, list)
      break
    }
  }
  return out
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
  targetIds: ReadonlySet<string>,
): ActionBarModel {
  if (selected.length > 0) {
    const skip = new Set(selected.map(s => s.param))
    const byType = new Map<string, ChoiceGroup>()
    for (const a of candidates) {
      let g = byType.get(a.type)
      if (!g) { g = { type: a.type, label: a.label, choices: [] }; byType.set(a.type, g) }
      g.choices.push({ action: a, text: joinLabels(a, skip) || a.label })
    }
    return { buttons: [], targetActionLabels: [], groups: [...byType.values()] }
  }
  const buttons: ActionBarModel['buttons'] = []
  const targetLabels: string[] = []
  for (const a of candidates) {
    if (Object.values(a.params).some(v => isTargetValue(v, targetIds))) {
      if (!targetLabels.includes(a.label)) targetLabels.push(a.label)
      continue
    }
    const extra = joinLabels(a, new Set())
    buttons.push({ action: a, text: extra ? `${a.label}: ${extra}` : a.label })
  }
  return { buttons, targetActionLabels: targetLabels, groups: [] }
}

function legalKey(legal: LegalAction[]): string {
  return legal.map(a => `${a.type}|${JSON.stringify(a.params)}`).join('\n')
}

export function useActionPicker(
  legal: LegalAction[],
  targetIds: ReadonlySet<string>,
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

  const pick = useCallback((targetId: string) => {
    const r = pickTarget(legal, selected, targetId, targetIds)
    if (r.dispatch) send(r.dispatch)
    else setState({ key, items: r.selected })
  }, [legal, selected, targetIds, send, key])

  const cancel = useCallback(() => setState({ key, items: selected.slice(0, -1) }), [key, selected])
  const clear = useCallback(() => setState({ key, items: [] }), [key])

  useEffect(() => {
    if (selected.length === 0) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') clear() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected.length, clear])

  const candidates = useMemo(() => narrowActions(legal, selected), [legal, selected])
  const selectable = useMemo(() => selectableTargets(candidates, targetIds, selected), [candidates, targetIds, selected])
  const actionNames = useMemo(() => targetActionNames(candidates, targetIds, selected), [candidates, targetIds, selected])
  const selectedIds = useMemo(() => new Set(selected.map(s => String(s.value))), [selected])
  const bar = useMemo(() => buildActionBar(candidates, selected, targetIds), [candidates, selected, targetIds])

  return { selected, selectedIds, selectable, actionNames, bar, pick, send, cancel, clear }
}
