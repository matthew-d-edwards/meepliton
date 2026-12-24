// What is chosen before play (the engine's `options`), "only when" (`when`) and the two table settings.
import type { OptionDef } from '../../../../engine/types'
import { writeWhen, readWhen, type WhenChoice } from '../../options'
import { kindName, rulesetName, ruleset, sync, unused, type Def, type RulesetRef } from './objects'

export type OptionKind = OptionDef['kind']

export function addOption(def: Def, { name, kind }: { name: string; kind: OptionKind }): Def {
  const id = unused(name, new Set((def.options ?? []).map(o => o.id)))
  const made: OptionDef = kind === 'toggle' ? { id, label: name, kind, default: false }
    : kind === 'number' ? { id, label: name, kind, min: 1, max: 10, default: 1 }
      : { id, label: name, kind, choices: [{ value: 'Value 1', label: 'Value 1' }], default: 'Value 1' }
  return { ...def, options: [...(def.options ?? []), made] }
}

/** Changes an option; a number stays within its limits and a list's start stays one of its words. */
export function setOption(def: Def, id: string, to: Partial<OptionDef>): Def {
  return { ...def, options: (def.options ?? []).map(o => {
    if (o.id !== id) return o
    const next = { ...o, ...to }
    if (next.kind === 'number') {
      const min = next.min ?? 0
      const max = Math.max(min, next.max ?? min)
      return { ...next, min, max, default: Math.min(max, Math.max(min, Number(next.default) || 0)) }
    }
    if (next.kind === 'choice' && !next.choices?.some(c => c.value === next.default)) return { ...next, default: next.choices?.[0]?.value ?? '' }
    return next
  }) }
}

export const words = (text: string): OptionDef['choices'] => [...new Set(text.split(',').map(w => w.trim()).filter(Boolean))].map(w => ({ value: w, label: w }))

/** Where an option is used, in the designer's words. */
export function optionUses(def: Def, id: string): string[] {
  const read = new RegExp(`"name":"option"\\},"prop":"${id}"|option\\.${id}\\b`)
  const has = (x: unknown) => read.test(JSON.stringify(x ?? null))
  return [
    ...def.actions.filter(has).map(a => a.label ?? a.id),
    ...[...(def.rules ?? []).map(r => `rules.${r.id}`), ...(def.procedures ?? []).map(p => `procedures.${p.id}`)]
      .filter((_, i) => has([...(def.rules ?? []), ...(def.procedures ?? [])][i])).map(at => rulesetName(def, at)),
    ...(has(def.setup) ? ['Game starts'] : []),
    ...def.components.filter(has).map(c => `${kindName(def, c.id)} pieces`),
    ...[...def.zones, ...(def.boards ?? [])].filter(has).map(z => z.label ?? z.id),
  ]
}

export function removeOption(def: Def, id: string): { def: Def } | { uses: string[] } {
  const used = optionUses(def, id)
  return used.length ? { uses: used } : { def: { ...def, options: (def.options ?? []).filter(o => o.id !== id) } }
}

// ── only when ──

/** A method, a place (or board) or an event: the things besides rows that may be left out. */
export type Gated = { on: 'method'; id: string } | { on: 'place'; id: string } | { on: 'event'; ref: RulesetRef }

/** The engine rules an event is made of: itself, or the ones that run its lines. */
const rulesOf = (def: Def, ref: RulesetRef): string[] => {
  const [section, id] = ref.split('.')
  if (section === 'rules') return [id!]
  return (def.rules ?? []).filter(r => r.do?.some(s => s.op === 'do' && s.fn === id)).map(r => r.id)
}

/** True when "only when" can be said of this ruleset: an event the engine has rules for. */
export const gatable = (def: Def, ref: RulesetRef): boolean => ref !== 'setup' && !!ruleset(def, ref).event && rulesOf(def, ref).length > 0

export function whenOf(def: Def, at: Gated): WhenChoice {
  const found = at.on === 'method' ? def.actions.find(a => a.id === at.id)?.when
    : at.on === 'place' ? [...def.zones, ...(def.boards ?? [])].find(z => z.id === at.id)?.when
      : def.rules?.find(r => r.id === rulesOf(def, at.ref)[0])?.when
  return readWhen(found, def.options ?? [])
}

export function setWhen(def: Def, at: Gated, choice: WhenChoice): Def {
  const when = writeWhen(choice)
  const put = <X extends { id: string; when?: unknown }>(all: X[], ids: string[]): X[] => all.map(x => {
    if (!ids.includes(x.id)) return x
    const { when: _was, ...rest } = x
    return (when === undefined ? rest : { ...rest, when }) as X
  })
  if (at.on === 'method') return sync({ ...def, actions: put(def.actions, [at.id]) })
  if (at.on === 'place') return sync({ ...def, zones: put(def.zones, [at.id]), ...(def.boards ? { boards: put(def.boards, [at.id]) } : {}) })
  return { ...def, ...(def.rules ? { rules: put(def.rules, rulesOf(def, at.ref)) } : {}) }
}

// ── settings ──

export function setTakeBack(def: Def, on: boolean): Def {
  const { undo: _was, ...meta } = def.meta
  return { ...def, meta: on ? { ...meta, undo: 'turn' } : meta }
}

export function setConfirm(def: Def, id: string, on: boolean): Def {
  return { ...def, actions: def.actions.map(a => {
    if (a.id !== id) return a
    const { confirm: _was, ...rest } = a
    return on ? { ...rest, confirm: true } : rest
  }) }
}

export function setFaceDown(def: Def, kind: string, on: boolean): Def {
  return sync({ ...def, components: def.components.map(c => {
    if (c.id !== kind) return c
    const { faceDown: _was, ...rest } = c
    return on ? { ...rest, faceDown: true } : rest
  }) })
}
