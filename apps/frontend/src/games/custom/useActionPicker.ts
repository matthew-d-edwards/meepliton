import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ActionInput, CustomAction, Json, LegalAction, RefusedAction } from '../../engine/types'
import { keyOf, valueOfKey } from './targets'
import type { TargetIndex } from './targets'
import { amountsProblem, initialAmounts } from './amounts'
import { isRoute, pickedLinks, routeProblem, routeTable, routeTap } from './routes'

export interface Selection { param: string; value: Json; key: string }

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
  /** Choices that are refused now, shown after the legal ones with the reason. */
  refused: { action: RefusedAction; text: string }[]
}

function deepEqual(a: Json | undefined, b: Json | undefined): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Legal actions consistent with every selection made so far. */
export function narrowActions<T extends RefusedAction | LegalAction>(legal: T[], selected: Selection[]): T[] {
  return legal.filter(a => selected.every(s => s.param in a.params && deepEqual(a.params[s.param], s.value)))
}

/** target key -> param name of the next target parameter of each candidate (parameters are picked in key order, e.g. piece then destination). */
export function selectableTargets(
  candidates: LegalAction[],
  ix: TargetIndex,
  selected: Selection[],
): Map<string, string> {
  const taken = new Set(selected.map(s => s.param))
  const out = new Map<string, string>()
  for (const a of candidates) {
    for (const [param, value] of Object.entries(a.params)) {
      if (taken.has(param)) continue
      const key = keyOf(value, ix)
      if (key === null) continue
      if (!out.has(key)) out.set(key, param)
      break // targets are picked in parameter order: only the next one is offered
    }
  }
  return out
}

/** A board's space, as a parameter value. */
const isSpace = (v: Json, ix: TargetIndex): boolean => typeof v === 'string' && v.includes('@') && keyOf(v, ix) !== null

export interface PickResult {
  selected: Selection[]
  /** Set when exactly one candidate remains and no other action is refused for the same picks: send it now. */
  dispatch: LegalAction | null
}

/** Pure step for clicking a target (piece, place or part). Clicking a selected target removes it (and any later picks). */
export function pickTarget(
  legal: LegalAction[],
  selected: Selection[],
  key: string,
  ix: TargetIndex,
  refused: RefusedAction[] = [],
): PickResult {
  const existing = selected.findIndex(s => s.key === key)
  if (existing >= 0) return { selected: selected.slice(0, existing), dispatch: null }
  const candidates = narrowActions(legal, selected)
  const param = selectableTargets(candidates, ix, selected).get(key)
  if (param === undefined) return { selected, dispatch: null }
  const next = [...selected, { param, value: valueOfKey(key), key }]
  const remaining = narrowActions(legal, next)
  // Another action refused for this target: show the choices and the reason instead of taking the only legal one. A space
  // still to be gone to is never taken for the player: picking the piece and then the space is the move.
  const sole = remaining.length === 1 && !narrowActions(refused, next).some(r => r.type !== remaining[0].type)
    && !Object.entries(remaining[0].params).some(([p, v]) => !next.some(s => s.param === p) && isSpace(v, ix))
  return { selected: next, dispatch: sole ? remaining[0] : null }
}

/** target key -> distinct labels of the candidate actions it could take part in (for accessible names). */
export function targetActionNames(
  candidates: LegalAction[],
  ix: TargetIndex,
  selected: Selection[],
): Map<string, string[]> {
  const taken = new Set(selected.map(s => s.param))
  const out = new Map<string, string[]>()
  for (const a of candidates) {
    for (const [param, value] of Object.entries(a.params)) {
      if (taken.has(param)) continue
      const key = keyOf(value, ix)
      if (key === null) continue
      const list = out.get(key) ?? []
      if (!list.includes(a.label)) list.push(a.label)
      out.set(key, list)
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
const MANY_SPACES = 8

/**
 * The refused choices to offer at this step: those with at most their last pick (the destination) still open, or that reach a
 * destination no legal candidate reaches. Many spaces of a board are not listed, as for legal ones.
 */
function refusedChoices(refused: RefusedAction[], candidates: LegalAction[], selected: Selection[], ix: TargetIndex): ActionBarModel['refused'] {
  const taken = new Set(selected.map(s => s.param))
  const open = (a: LegalAction | RefusedAction) => Object.keys(a.params).filter(k => !taken.has(k))
  const found = new Map<string, ActionBarModel['refused'][number] & { space: boolean; off: boolean }>()
  for (const a of narrowActions(refused, selected)) {
    const k = open(a).at(-1)
    if (candidates.some(c => c.type === a.type && (k === undefined || deepEqual(c.params[k], a.params[k])))) continue
    // A piece on the table that some other piece may do this instead: pressing it says why not.
    if (k !== undefined && !isSpace(a.params[k]!, ix) && keyOf(a.params[k]!, ix) !== null && candidates.some(c => c.type === a.type)) continue
    const text = k === undefined ? a.label : a.paramLabels[k] ?? String(a.params[k])
    found.set(`${a.type}|${text}|${a.reason}`, { action: a, text, space: k !== undefined && isSpace(a.params[k]!, ix), off: k !== undefined && keyOf(a.params[k]!, ix) === null })
  }
  // An action refused everywhere for one reason is said once, by its name: its spaces, or what is not on the table at all.
  let list = [...found.values()]
  for (const type of new Set(list.map(r => r.action.type))) {
    const mine = list.filter(r => r.action.type === type)
    const [first] = mine
    if (mine.length > 1 && !candidates.some(c => c.type === type) && mine.every(r => (r.space || r.off) && r.action.reason === first!.action.reason))
      list = [...list.filter(r => r.action.type !== type), { ...first!, text: first!.action.label, space: false, off: false }]
  }
  const spaces = list.filter(r => r.space).length + candidates.filter(c => open(c).some(k => isSpace(c.params[k]!, ix))).length
  return spaces > MANY_SPACES ? list.filter(r => !r.space) : list
}

export function buildActionBar(
  candidates: LegalAction[],
  selected: Selection[],
  ix: TargetIndex,
  refusedAll: RefusedAction[] = [],
): ActionBarModel {
  const space = (v: Json): boolean => isSpace(v, ix)
  const refused = refusedChoices(refusedAll, candidates, selected, ix)
  if (selected.length > 0) {
    const skip = new Set(selected.map(s => s.param))
    const byType = new Map<string, ChoiceGroup>()
    for (const a of candidates) {
      let g = byType.get(a.type)
      if (!g) { g = { type: a.type, label: a.label, choices: [] }; byType.set(a.type, g) }
      g.choices.push({ action: a, text: joinLabels(a, skip) || a.label })
    }
    // Many spaces of a board are tapped there: a button for each would cover the board itself.
    const toSpace = (a: LegalAction): boolean => Object.entries(a.params).some(([k, v]) => !skip.has(k) && space(v))
    return { buttons: [], targetActionLabels: [], groups: [...byType.values()].map(g => (g.choices.length > MANY_SPACES && g.choices.every(c => toSpace(c.action)) ? { ...g, choices: [] } : g)), refused }
  }
  const buttons: ActionBarModel['buttons'] = []
  const targetLabels: string[] = []
  for (const a of candidates) {
    if (Object.values(a.params).some(v => keyOf(v, ix) !== null)) {
      if (!targetLabels.includes(a.label)) targetLabels.push(a.label)
      continue
    }
    const extra = joinLabels(a, new Set())
    buttons.push({ action: a, text: extra ? `${a.label}: ${extra}` : a.label })
  }
  // A piece that can be clicked lists its refused choices then, not up front; and where a piece may go waits for the piece.
  const clickable = targetActionNames(candidates, ix, selected)
  const waits = (params: Json[]) => params.some(v => clickable.has(keyOf(v, ix) ?? '')) || (params.some(space) && params.filter(v => keyOf(v, ix) !== null).length > 1)
  // A piece on the table says its reason when it is pressed, so below the table each move says each reason once, by its name.
  const once = new Map(refused.filter(r => !waits(Object.values(r.action.params))).map(r => {
    const last = Object.values(r.action.params).at(-1)
    const item = last !== undefined && !space(last) && keyOf(last, ix) !== null ? { ...r, text: r.action.label } : r
    return [`${item.action.type}|${item.text}|${item.action.reason}`, item]
  }))
  return { buttons, targetActionLabels: targetLabels, groups: [], refused: [...once.values()] }
}

// ── Richer inputs (section 15.1) ─────────────────────────────────────────────

export const DEFAULT_TEXT_MAX = 40

/** How many a pickMany / order input takes. */
export function manyBounds(input: ActionInput): { min: number; max: number } {
  const n = input.candidates?.length ?? 0
  const max = Math.max(0, Math.min(input.max ?? n, n))
  const min = Math.max(0, Math.min(input.min ?? 1, max))
  return { min, max }
}

export function numberBounds(input: ActionInput): { min: number; max: number } {
  const min = Number.isFinite(input.min) ? Math.ceil(input.min as number) : Number.MIN_SAFE_INTEGER
  const max = Number.isFinite(input.max) ? Math.floor(input.max as number) : Number.MAX_SAFE_INTEGER
  return { min, max: Math.max(min, max) }
}

export const clampInt = (n: number, min: number, max: number) => Math.min(Math.max(Math.round(n), min), max)

export function initialValue(input: ActionInput): Json | undefined {
  if (isRoute(input)) return []
  switch (input.kind) {
    case 'pickMany':
    case 'order': return []
    case 'number': { const b = numberBounds(input); return clampInt(0, b.min, b.max) }
    case 'text': return ''
    case 'amounts': return initialAmounts(input)
    default: return undefined
  }
}

/** Why an input cannot be sent yet, in words; null when it is complete. */
export function inputProblem(input: ActionInput, value: Json | undefined): string | null {
  if (isRoute(input)) return routeProblem(input, value)
  switch (input.kind) {
    case 'pickMany':
    case 'order': {
      const { min, max } = manyBounds(input)
      const n = Array.isArray(value) ? value.length : 0
      if (n < min) return `${input.label}: choose at least ${min}`
      if (n > max) return `${input.label}: choose at most ${max}`
      return null
    }
    case 'number': {
      const b = numberBounds(input)
      if (typeof value !== 'number' || !Number.isFinite(value)) return `${input.label}: enter a number`
      return value < b.min || value > b.max ? `${input.label}: enter a number from ${b.min} to ${b.max}` : null
    }
    case 'text': {
      const max = input.maxLength ?? DEFAULT_TEXT_MAX
      if (typeof value !== 'string' || value.trim() === '') return `${input.label}: type something`
      return value.length > max ? `${input.label}: at most ${max} characters` : null
    }
    case 'amounts': return amountsProblem(input, value)
    default:
      return value === undefined ? `${input.label}: choose one` : null
  }
}

/** Candidate values toggled in or out of a list, respecting the maximum. Order inputs append. */
export function toggleValue(input: ActionInput, current: Json[], value: Json): Json[] {
  const at = current.findIndex(v => deepEqual(v, value))
  if (at >= 0) return current.filter((_, i) => i !== at)
  const { max } = manyBounds(input)
  return current.length >= max ? current : [...current, value]
}

export function moveValue(list: Json[], from: number, to: number): Json[] {
  if (to < 0 || to >= list.length) return list
  const next = [...list]
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}

/** pickMany / order inputs whose candidates can be tapped on the table, and routes whose links are on it. */
export function tableInputs(inputs: ActionInput[], ix: TargetIndex): ActionInput[] {
  return inputs.filter(i => isRoute(i)
    ? (i.steps ?? []).some(s => keyOf(s.link, ix) !== null || keyOf(s.to, ix) !== null)
    : (i.kind === 'pickMany' || i.kind === 'order') && (i.candidates ?? []).some(c => keyOf(c.value, ix) !== null))
}

export interface FormState {
  action: LegalAction
  values: Record<string, Json | undefined>
  /** The input whose candidates are tappable on the table right now. */
  active: string | null
  /** A server rejection to show next to the inputs. */
  error: string | null
}

function newForm(action: LegalAction, ix: TargetIndex): FormState {
  const inputs = action.inputs ?? []
  const values: Record<string, Json | undefined> = {}
  for (const i of inputs) values[i.name] = initialValue(i)
  return { action, values, active: tableInputs(inputs, ix)[0]?.name ?? null, error: null }
}

function legalKey(legal: LegalAction[]): string {
  return legal.map(a => `${a.type}|${JSON.stringify(a.params)}|${JSON.stringify(a.inputs ?? null)}`).join('\n')
}

const NO_BADGES: ReadonlyMap<string, number> = new Map()
const NO_REFUSED: RefusedAction[] = []

export function useActionPicker(
  legal: LegalAction[],
  ix: TargetIndex,
  dispatch: (action: unknown) => void,
  refusedAll: RefusedAction[] = NO_REFUSED,
) {
  const key = useMemo(() => legalKey(legal), [legal])
  /** `armed`: the button action pressed, whose choices are now clicked on the table. */
  const [state, setState] = useState<{ key: string; items: Selection[]; form: FormState | null; armed?: string }>({ key, items: [], form: null })
  // A selection or a half-filled form belongs to one set of legal actions; a new set discards it.
  const fresh = state.key === key
  const selected = useMemo(() => (fresh ? state.items : []), [state, fresh])
  const form = fresh ? state.form : null
  const armed = fresh ? state.armed : undefined
  // What a click on the table can do: after a button, that action; otherwise everything that has no button of its own to press first.
  const offered = useMemo(() => legal.filter(a => (armed ? a.type === armed : !a.input?.button)), [legal, armed])
  // Refusals count for what a click can do: the pressed button's alone, else not those of a button that can be pressed.
  const refused = useMemo(() => refusedAll.filter(r => (armed ? r.type === armed : !legal.some(a => a.type === r.type && a.input?.button))), [refusedAll, legal, armed])
  /** The form that was just sent, kept so a rejection can bring it back with its values. */
  const pending = useRef<FormState | null>(null)

  const send = useCallback((a: LegalAction) => {
    // Where it is done comes first: the button only arms the move, and the space or link is clicked before anything is filled in.
    if (a.input?.button && armed !== a.type && legal.some(l => l.type === a.type && Object.values(l.params).some(v => isSpace(v, ix)))) {
      setState({ key, items: [], form: null, armed: a.type })
      return
    }
    if (a.inputs && a.inputs.length > 0) {
      pending.current = null
      setState({ key, items: [], form: newForm(a, ix) })
      return
    }
    setState({ key, items: [], form: null })
    dispatch({ type: a.type, params: a.params } satisfies CustomAction)
  }, [dispatch, key, ix, armed, legal])

  const activeInput = useMemo(
    () => (form ? (form.action.inputs ?? []).find(i => i.name === form.active) ?? null : null),
    [form],
  )

  const setValue = useCallback((name: string, value: Json | undefined) => {
    setState(s => (s.key === key && s.form ? { ...s, form: { ...s.form, values: { ...s.form.values, [name]: value }, error: null } } : s))
  }, [key])

  const setActive = useCallback((name: string) => {
    setState(s => (s.key === key && s.form ? { ...s, form: { ...s.form, active: name } } : s))
  }, [key])

  const pick = useCallback((target: string) => {
    if (form) {
      const input = activeInput
      if (!input) return
      if (isRoute(input)) { setValue(input.name, routeTap(input, pickedLinks(form.values[input.name]), target, ix)); return }
      const cand = (input.candidates ?? []).find(c => keyOf(c.value, ix) === target)
      if (!cand) return
      const cur = Array.isArray(form.values[input.name]) ? (form.values[input.name] as Json[]) : []
      setValue(input.name, toggleValue(input, cur, cand.value))
      return
    }
    const r = pickTarget(offered, selected, target, ix, refused)
    if (r.dispatch) send(r.dispatch)
    else setState({ key, items: r.selected, form: null, armed })
  }, [form, activeInput, ix, setValue, offered, selected, send, key, refused, armed])

  /** Sends the form. Returns false (and sends nothing) while an input is incomplete. */
  const confirm = useCallback((): boolean => {
    if (!form) return false
    const inputs = form.action.inputs ?? []
    if (inputs.some(i => inputProblem(i, form.values[i.name]) !== null)) return false
    const params: Record<string, Json> = { ...form.action.params }
    for (const i of inputs) params[i.name] = form.values[i.name] as Json
    pending.current = form
    setState({ key, items: [], form: null })
    dispatch({ type: form.action.type, params } satisfies CustomAction)
    return true
  }, [form, dispatch, key])

  /** A rejection arrived for the form just sent: bring it back, values intact, with the reason. Returns whether it did. */
  const reopen = useCallback((message: string): boolean => {
    const p = pending.current
    if (!p) return false
    pending.current = null
    setState({ key, items: [], form: { ...p, error: message } })
    return true
  }, [key])
  const settle = useCallback(() => { pending.current = null }, [])

  const cancel = useCallback(() => {
    setState(s => (s.key === key ? (s.form || !s.items.length ? { key, items: [], form: null } : { ...s, items: s.items.slice(0, -1) }) : s))
  }, [key])
  const clear = useCallback(() => setState({ key, items: [], form: null }), [key])
  /** Puts the picks a drag, key or gesture already made in place, as if they had been tapped. */
  const setSelection = useCallback((items: Selection[]) => setState({ key, items, form: null }), [key])

  const open = selected.length > 0 || form !== null || armed !== undefined
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') clear() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, clear])

  const candidates = useMemo(() => narrowActions(offered, selected), [offered, selected])
  const normalSelectable = useMemo(() => selectableTargets(candidates, ix, selected), [candidates, ix, selected])
  const normalNames = useMemo(() => targetActionNames(candidates, ix, selected), [candidates, ix, selected])
  const normalSelectedIds = useMemo(() => new Set(selected.map(s => s.key)), [selected])
  const bar = useMemo((): ActionBarModel => {
    const built = buildActionBar(candidates, selected, ix, refused)
    // Once something is chosen its choices are shown, armed or not: a pick never waits with nothing to press.
    if (selected.length) return built
    if (armed) return { ...built, buttons: [], targetActionLabels: [], groups: [{ type: armed, label: candidates[0]?.label ?? '', choices: [] }] }
    const pressed = new Map(legal.filter(a => a.input?.button).map(a => [a.type, { action: a, text: a.label }]))
    return { ...built, buttons: [...pressed.values(), ...built.buttons] }
  }, [candidates, selected, ix, refused, armed, legal])

  // While a form is open the table offers only the active input's candidates.
  const table = useMemo(() => {
    if (!form || !activeInput) return null
    if (isRoute(activeInput)) {
      const rt = routeTable(activeInput, pickedLinks(form.values[activeInput.name]), ix)
      const selectable = new Map<string, string>()
      const names = new Map<string, string[]>()
      for (const k of rt.taps.keys()) { selectable.set(k, activeInput.name); names.set(k, [rt.ids.has(k) ? `back to here` : `add to ${activeInput.label}`]) }
      return { selectable, names, ids: rt.ids, badges: NO_BADGES }
    }
    const chosen = Array.isArray(form.values[activeInput.name]) ? (form.values[activeInput.name] as Json[]) : []
    const selectable = new Map<string, string>()
    const names = new Map<string, string[]>()
    const ids = new Set<string>()
    const badges = new Map<string, number>()
    const full = chosen.length >= manyBounds(activeInput).max
    for (const c of activeInput.candidates ?? []) {
      const k = keyOf(c.value, ix)
      if (k === null) continue
      const at = chosen.findIndex(v => deepEqual(v, c.value))
      if (at >= 0) { ids.add(k); if (activeInput.kind === 'order') badges.set(k, at + 1) }
      if (at >= 0 || !full) { selectable.set(k, activeInput.name); names.set(k, [activeInput.label]) }
    }
    return { selectable, names, ids, badges }
  }, [form, activeInput, ix])

  /** A press on a place makes the move when exactly one on offer goes there. */
  const place = (zone: string): (() => void) | undefined => {
    const hits = form ? [] : candidates.filter(a => Object.values(a.params).includes(zone))
    return hits.length === 1 ? () => send(hits[0]!) : undefined
  }

  return {
    selected,
    selectedIds: table?.ids ?? normalSelectedIds,
    selectable: table?.selectable ?? (form ? new Map<string, string>() : normalSelectable),
    actionNames: table?.names ?? (form ? new Map<string, string[]>() : normalNames),
    badges: table?.badges ?? NO_BADGES,
    armed, refused, bar, pick, place, send, cancel, clear, setSelection,
    form, setValue, setActive, confirm, reopen, settle,
  }
}
