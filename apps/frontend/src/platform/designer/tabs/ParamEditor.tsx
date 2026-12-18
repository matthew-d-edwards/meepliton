import type { ReactNode } from 'react'
import type { ActionDef, Expr, ActionParamDef, ParamKind } from '../../../engine/types'
import { CheckField, NumberField, SegField, TextField } from '../fields'
import { useDesigner } from '../context'
import { ExprSlot } from '../slots/RuleSlot'

export const MAX_PARAMS = 6

export const PARAM_KINDS: { value: ParamKind; label: string; help: string; example: string }[] = [
  {
    value: 'pick', label: 'One thing',
    help: 'The player picks one item from a list of choices, such as one card from their hand or one space on the board.',
    example: 'Choices to pick from: me.hand',
  },
  {
    value: 'pickMany', label: 'Several things',
    help: 'The player picks a group of items. The order does not matter and nothing can be picked twice, such as the cards to throw away.',
    example: 'Choices: me.hand. At least: 1. At most: 3.',
  },
  {
    value: 'order', label: 'Things in an order',
    help: 'The player picks some or all of the items and puts them in the order they want, such as the order to lay cards on a pile.',
    example: 'Choices: me.hand. At least: 2. At most: 4.',
  },
  {
    value: 'number', label: 'A number',
    help: 'The player types a whole number between a smallest and a largest value, such as a bid. Both limits are needed.',
    example: 'Smallest: 1. Largest: me.coins.',
  },
  {
    value: 'amounts', label: 'Amounts',
    help: 'The player says how many of each kind, such as paying 3 goods in any mix. Give the kinds, the most of each, and what they add up to.',
    example: 'Kinds: ["wood", "clay"]. Most of each: 3. Add up to at most: 3.',
  },
  {
    value: 'text', label: 'Some text',
    help: 'The player types a short word or line. Add a list of allowed words to make it a choice they must spell out, such as a colour name.',
    example: 'Longest: 20 letters. Allowed words: ["red", "blue"].',
  },
]

/** `ActionDef.params` keeps its older type (where `from` is required); read and write it as the full parameter type. */
export function paramsOf(a: ActionDef): ActionParamDef[] { return a.params ?? [] }
export function withParams(a: ActionDef, params: ActionParamDef[]): ActionDef {
  return { ...a, params: params as unknown as ActionDef['params'] }
}

/** The fields each kind reads (format reference 15.1, 29.2, 30.1). A kind change keeps these and drops every other field. */
const KIND_KEYS: Record<ParamKind, (keyof ActionParamDef)[]> = {
  pick: ['from'],
  pickMany: ['from', 'min', 'max'],
  order: ['from', 'min', 'max', 'start', 'via', 'next', 'stop', 'end', 'revisit'],
  number: ['min', 'max'],
  amounts: ['from', 'min', 'max', 'each'],
  text: ['maxLength', 'oneOf'],
}

/** The fields of a walked order: they replace `from`. */
const WALK_KEYS: (keyof ActionParamDef)[] = ['start', 'via', 'next', 'stop', 'end', 'revisit']

export const isWalk = (p: ActionParamDef): boolean => p.kind === 'order' && p.start !== undefined

export function changeKind(p: ActionParamDef, kind: ParamKind): ActionParamDef {
  const out: ActionParamDef = { name: p.name }
  if (p.label !== undefined) out.label = p.label
  if (kind !== 'pick') out.kind = kind
  const o = out as unknown as Record<string, unknown>
  const src = p as unknown as Record<string, unknown>
  for (const k of KIND_KEYS[kind]) if (src[k] !== undefined) o[k] = src[k]
  if (kind === 'order' && out.start !== undefined) delete out.from
  else if (kind === 'pick' || kind === 'pickMany' || kind === 'order' || kind === 'amounts') out.from = out.from ?? ''
  if (kind === 'number') { out.min = out.min ?? '1'; out.max = out.max ?? '10' }
  if (kind === 'text') out.maxLength = out.maxLength ?? 40
  return out
}

/** An order is either a list to arrange (`from`) or a walk (`start`): switching drops the other form's fields. */
export function setWalk(p: ActionParamDef, walk: boolean): ActionParamDef {
  const out: ActionParamDef = { ...p }
  const o = out as unknown as Record<string, unknown>
  if (walk) { delete out.from; out.start = '' } else { for (const k of WALK_KEYS) delete o[k]; out.from = '' }
  return out
}

/** `each` is one rule for the most of a kind, or `{ min, max }` with a least as well (30.1). */
const isRange = (e: ActionParamDef['each']): e is { min?: Expr; max?: Expr } => typeof e === 'object' && e !== null && !('op' in e)
const eachMost = (e: ActionParamDef['each']): Expr | undefined => (isRange(e) ? e.max : e)
const eachLeast = (e: ActionParamDef['each']): Expr | undefined => (isRange(e) ? e.min : undefined)
function withEach(most: Expr | undefined, least: Expr | undefined): ActionParamDef['each'] {
  if (least === undefined || least === '') return most
  return most === undefined ? { min: least } : { min: least, max: most }
}

interface Props {
  path: string
  param: ActionParamDef
  /** Names of the choices before this one (later choices may depend on earlier ones). */
  before: string[]
  onChange: (p: ActionParamDef) => void
  /** The Workshop passes its own picker for where the choices come from. */
  fromSlot?: (set: (v: ActionParamDef['from']) => void) => ReactNode
}

export function ParamEditor({ path, param: pr, before, onChange, fromSlot }: Props) {
  const { readOnly } = useDesigner()
  const kind: ParamKind = pr.kind ?? 'pick'
  const walk = isWalk(pr)
  const listed = kind === 'pick' || kind === 'pickMany' || (kind === 'order' && !walk)
  const info = PARAM_KINDS.find(k => k.value === kind) ?? PARAM_KINDS[0]
  const set = (patch: Partial<ActionParamDef>): void => {
    const next = { ...pr, ...patch }
    for (const k of Object.keys(next) as (keyof ActionParamDef)[]) if (next[k] === undefined) delete next[k]
    onChange(next)
  }
  return (
    <>
      <div className="dz-grid-2">
        <TextField path={`${path}.name`} slug label="Name" value={pr.name} onChange={v => set({ name: v })} />
        <TextField path={`${path}.label`} label="Label" value={pr.label ?? ''} onChange={v => set({ label: v })} />
      </div>
      <SegField
        path={`${path}.kind`} label="What does the player give?" readOnly={readOnly} value={kind}
        hint={`${info.help} For example: ${info.example}`}
        options={PARAM_KINDS.map(k => ({ value: k.value, label: k.label }))}
        onChange={v => onChange(changeKind(pr, v))}
      />
      {kind === 'order' && (
        <SegField
          path={`${path}.walk`} label="Picked from" readOnly={readOnly} value={walk ? 'walk' : 'list'}
          hint="A list to arrange, or a walk: each pick starts where the last one ended, such as a route along links."
          options={[{ value: 'list', label: 'A list' }, { value: 'walk', label: 'A walk' }]}
          onChange={v => onChange(setWalk(pr, v === 'walk'))} />
      )}
      {listed && fromSlot && fromSlot(v => set({ from: v ?? '' }))}
      {listed && !fromSlot && (
        <ExprSlot path={`${path}.from`} label="Choices to pick from" value={pr.from} params={before}
          hint="A list of things to choose from, such as me.hand."
          onChange={v => set({ from: v ?? '' })} />
      )}
      {kind === 'amounts' && (
        <>
          <ExprSlot path={`${path}.from`} label="Kinds" value={pr.from} params={before}
            hint={'The kinds to count, such as ["wood", "clay"] or kindsOf("goods", "kind").'}
            onChange={v => set({ from: v ?? '' })} />
          <div className="dz-grid-2">
            <ExprSlot path={`${path}.each`} label="Most of each" optional value={eachMost(pr.each)} params={before}
              hint="A number, or a rule over the kind such as k => held(me, k)."
              onChange={v => set({ each: withEach(v, eachLeast(pr.each)) })} />
            <ExprSlot path={`${path}.each.min`} label="Least of each (optional)" optional value={eachLeast(pr.each)} params={before}
              hint="Leave empty for 0."
              onChange={v => set({ each: withEach(eachMost(pr.each), v) })} />
          </div>
        </>
      )}
      {walk && (
        <>
          <ExprSlot path={`${path}.start`} label="Start at" value={pr.start} params={before}
            hint="Where the walk begins, such as spaceOf(piece)." onChange={v => set({ start: v ?? '' })} />
          <SegField
            path={`${path}.step`} label="Each step" readOnly={readOnly} value={pr.next !== undefined ? 'next' : 'via'}
            options={[{ value: 'via', label: 'Along links' }, { value: 'next', label: 'Own rule' }]}
            onChange={v => set(v === 'next' ? { next: pr.via ?? '', via: undefined } : { via: pr.next ?? undefined, next: undefined })} />
          {pr.next !== undefined
            ? <ExprSlot path={`${path}.next`} label="Steps from a spot" value={pr.next} params={before}
                hint="A rule over a spot giving what may be picked next, such as s => landings(s)." onChange={v => set({ next: v ?? '' })} />
            : <ExprSlot path={`${path}.via`} label="Links allowed (optional)" optional value={pr.via} params={before}
                hint="A rule over a link, true when it may be used, such as l => l.built." onChange={v => set({ via: v })} />}
          <div className="dz-grid-2">
            <ExprSlot path={`${path}.stop`} label="Stops at (optional)" optional value={pr.stop} params={before}
              hint="A rule over a spot: arriving there ends the walk." onChange={v => set({ stop: v })} />
            <ExprSlot path={`${path}.end`} label="May end at (optional)" optional value={pr.end} params={before}
              hint="A rule over a spot: the walk may finish there." onChange={v => set({ end: v })} />
          </div>
          <CheckField path={`${path}.revisit`} label="Pass a spot twice" readOnly={readOnly} checked={pr.revisit === true}
            onChange={v => set({ revisit: v ? true : undefined })} />
        </>
      )}
      {(kind === 'pickMany' || kind === 'order' || kind === 'amounts') && (
        <div className="dz-grid-2">
          <ExprSlot path={`${path}.min`} label={kind === 'amounts' ? 'Add up to at least' : 'At least how many (optional)'} optional value={pr.min} params={before}
            hint={kind === 'amounts' ? 'Leave empty for 0.' : 'Leave empty for 1.'} onChange={v => set({ min: v })} />
          <ExprSlot path={`${path}.max`} label={kind === 'amounts' ? 'Add up to at most' : 'At most how many (optional)'} optional value={pr.max} params={before}
            hint={kind === 'amounts' ? 'Needed unless every kind has a most.' : 'Leave empty to allow all of them.'} onChange={v => set({ max: v })} />
        </div>
      )}
      {kind === 'number' && (
        <div className="dz-grid-2">
          <ExprSlot path={`${path}.min`} label="Smallest number" value={pr.min} params={before}
            hint="Required. A number or a rule, for example 1." onChange={v => set({ min: v ?? '' })} />
          <ExprSlot path={`${path}.max`} label="Largest number" value={pr.max} params={before}
            hint="Required. For example me.coins." onChange={v => set({ max: v ?? '' })} />
        </div>
      )}
      {kind === 'text' && (
        <>
          <NumberField path={`${path}.maxLength`} label="Longest answer, in letters" min={1} max={80} value={pr.maxLength ?? 40}
            hint="From 1 to 80. Spaces count." onChange={v => set({ maxLength: Math.min(80, Math.max(1, v)) })} />
          <ExprSlot path={`${path}.oneOf`} label="Allowed words (optional)" optional value={pr.oneOf} params={before}
            hint={'A list of words. Capital letters do not matter. For example: ["red", "blue"]. Leave empty to allow any text.'}
            onChange={v => set({ oneOf: v })} />
        </>
      )}
    </>
  )
}
