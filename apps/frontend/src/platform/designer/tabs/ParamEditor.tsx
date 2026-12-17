import type { ReactNode } from 'react'
import type { ActionDef, ActionParamDef, ParamKind } from '../../../engine/types'
import { NumberField, SegField, TextField } from '../fields'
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

/** Fields that belong to each kind. Everything else is dropped when the kind changes. */
export function changeKind(p: ActionParamDef, kind: ParamKind): ActionParamDef {
  const out: ActionParamDef = { name: p.name }
  if (p.label !== undefined) out.label = p.label
  if (kind !== 'pick') out.kind = kind
  if (kind === 'pick' || kind === 'pickMany' || kind === 'order') out.from = p.from ?? ''
  if (kind === 'number') { out.min = p.min ?? '1'; out.max = p.max ?? '10' }
  if (kind === 'text') { out.maxLength = p.maxLength ?? 40 }
  if (kind === 'pickMany' || kind === 'order') {
    if (p.min !== undefined) out.min = p.min
    if (p.max !== undefined) out.max = p.max
  }
  return out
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
      {(kind === 'pick' || kind === 'pickMany' || kind === 'order') && fromSlot && fromSlot(v => set({ from: v ?? '' }))}
      {(kind === 'pick' || kind === 'pickMany' || kind === 'order') && !fromSlot && (
        <ExprSlot path={`${path}.from`} label="Choices to pick from" value={pr.from} params={before}
          hint="A list of things to choose from, such as me.hand."
          onChange={v => set({ from: v ?? '' })} />
      )}
      {(kind === 'pickMany' || kind === 'order') && (
        <div className="dz-grid-2">
          <ExprSlot path={`${path}.min`} label="At least how many (optional)" optional value={pr.min} params={before}
            hint="Leave empty for 1." onChange={v => set({ min: v })} />
          <ExprSlot path={`${path}.max`} label="At most how many (optional)" optional value={pr.max} params={before}
            hint="Leave empty to allow all of them." onChange={v => set({ max: v })} />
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
