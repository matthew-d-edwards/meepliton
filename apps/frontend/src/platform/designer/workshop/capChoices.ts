// A number choice that sets how many to take from a place can never ask for more than the place holds: its Largest is written as `min(n, count(place))`.
// Run on every edit, so the choice stays capped however the amount was picked. Said once, in the choice itself, so the dialog and the rules agree.
import type { Expr, GameDefinition } from '../../../engine/types'

type Param = NonNullable<GameDefinition['actions'][number]['params']>[number] & { kind?: string; max?: Expr }

const TAKE_TEXT = /\btake\(\s*(?:reverse\(\s*([A-Za-z_]\w*)\s*\)|([A-Za-z_]\w*))\s*,\s*([A-Za-z_]\w*)\s*\)/g
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const refName = (v: unknown): string | null => (isObj(v) && v.op === 'ref' && typeof v.name === 'string' ? v.name : null)

/** Pairs of (choice name, place) where the effect takes that many from that place. */
function takes(v: unknown, out: [string, string][]): void {
  if (typeof v === 'string') { for (const m of v.matchAll(TAKE_TEXT)) out.push([m[3], m[1] ?? m[2]]) }
  else if (Array.isArray(v)) v.forEach(x => takes(x, out))
  else if (isObj(v)) {
    if (v.fn === 'take' && Array.isArray(v.args) && v.args.length === 2) {
      const a = v.args[0]
      const from = isObj(a) && a.fn === 'reverse' && Array.isArray(a.args) ? refName(a.args[0]) : refName(a)
      const n = refName(v.args[1])
      if (from && n) out.push([n, from])
    }
    for (const x of Object.values(v)) takes(x, out)
  }
}

const mentions = (max: unknown, place: string): boolean => typeof max !== 'string' && typeof max !== 'number' || String(max).includes(`count(${place})`)

export function capChoices(def: GameDefinition): GameDefinition {
  let changed = false
  const zones = new Set((def.zones ?? []).filter(z => z.scope === 'shared').map(z => z.id))
  const actions = def.actions.map(a => {
    const params = a.params as Param[] | undefined
    if (!params?.some(p => p.kind === 'number')) return a
    const found: [string, string][] = []
    takes(a.effect, found)
    if (found.length === 0) return a
    const next = params.map(p => {
      const place = found.find(([n, z]) => n === p.name && zones.has(z))?.[1]
      if (p.kind !== 'number' || !place || p.max === undefined || mentions(p.max, place)) return p
      changed = true
      return { ...p, max: `min(${String(p.max)}, count(${place}))` }
    })
    return { ...a, params: next }
  })
  return changed ? { ...def, actions } : def
}
