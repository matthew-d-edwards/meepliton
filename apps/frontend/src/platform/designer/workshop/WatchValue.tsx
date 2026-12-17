// "Which value" of a "when this changes" rule: a game or player value, a value of a piece or a place, or a count or calculation.
// It writes `of` (format reference 21.2) and keeps the older `var` on rules that already use it.
import type { GameDefinition, PieceRuleDef, RuleDef } from '../../../engine/types'
import { useFieldDiagnostics } from '../context'
import { SelectField } from '../fields'
import { DiagnosticList } from '../ui'
import { ExprSlot } from '../slots/RuleSlot'
import { NumberCard } from './sentence/Cards'
import { baseEnv, watchChoices, watchKindOf } from './sentence/env'

const CALC = '__calc__'

/** What a brand-new "count or calculation" watches: the number of pieces in a place, else the number of players. */
function starterCalc(def: GameDefinition): string {
  const z = def.zones.find(x => x.scope === 'shared') ?? def.zones[0]
  return z ? (z.scope === 'shared' ? `count(${z.id})` : `count(me.${z.id})`) : 'count(players)'
}

type Watchable = Pick<RuleDef, 'var' | 'of'>

/** The value a rule shows as chosen. */
function currentOf(def: GameDefinition, r: Watchable): string {
  if (r.var !== undefined) { const v = def.vars.find(x => x.id === r.var); return v?.scope === 'player' ? `player.${r.var}` : r.var }
  if (r.of === undefined) return ''
  return watchChoices(def).some(c => c.value === r.of) ? r.of : CALC
}

export function WatchValue<R extends RuleDef | PieceRuleDef>({ path, def, rule: r, onChange, mode, keepVar }: { path: string; def: GameDefinition; rule: R; onChange: (r: R) => void; mode: 'sentence' | 'text'; keepVar?: boolean }) {
  const watched = r as unknown as Watchable
  const choices = watchChoices(def)
  const cur = currentOf(def, watched)
  const pick = (v: string): void => {
    const n = { ...r } as R & { of?: string; var?: string }
    if (v === '') { delete n.of; delete n.var; onChange(n); return }
    if (v === CALC) { delete n.var; n.of = starterCalc(def); onChange(n); return }
    const c = choices.find(x => x.value === v)
    if (!c) return
    if ((n.var !== undefined || keepVar) && (c.kind === 'var' || c.kind === 'player')) { n.var = c.of.replace(/^player\./, ''); delete n.of; onChange(n); return }
    delete n.var; n.of = c.of; onChange(n)
  }
  const kind = r.var !== undefined ? 'var' : watchKindOf(def, (r as { of?: string }).of)
  const ofDiags = useFieldDiagnostics(`${path}.of`)
  return (
    <>
      <SelectField path={`${path}.${r.var !== undefined ? 'var' : 'ofKind'}`} label="Which value" value={cur}
        hint={kind === 'piece' || kind === 'place' ? 'In the steps, \u201Cthe thing that changed\u201D is the one whose value changed; the old and new values are there too.' : kind === 'player' ? 'In the steps, \u201Cthe player\u201D is the player whose value changed.' : undefined}
        options={[
          { value: '', label: 'Choose a value' },
          ...choices.map(c => ({ value: c.value, label: c.label })),
          { value: CALC, label: 'A count or calculation...' },
        ]}
        onChange={pick} />
      {cur !== CALC && <DiagnosticList items={ofDiags} />}
      {cur === CALC && (
        mode === 'sentence'
          ? <NumberCard path={`${path}.of`} label="Watch this count or calculation" env={baseEnv(def)} ro={false}
            hint="The rule fires when its answer changes, such as when a pile runs out. In the steps the old and new answers are there."
            value={(r as { of?: string }).of} onChange={v => onChange({ ...r, of: typeof v === 'string' ? v : undefined } as R)} />
          : <ExprSlot path={`${path}.of`} label="Watch this count or calculation" value={(r as { of?: string }).of} hint="For example count(deck). The rule fires when the answer changes."
            onChange={v => onChange({ ...r, of: typeof v === 'string' ? v : undefined } as R)} />
      )}
    </>
  )
}
