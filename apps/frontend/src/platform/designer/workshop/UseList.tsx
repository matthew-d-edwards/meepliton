// Where a thing is used, in the same plain sentences the rule cards use. Never rule source text, never an id.
import type { GameDefinition } from '../../../engine/types'
import { KindIcon } from './icons'
import { ruleTitle } from './rules/events'
import { sayRule, sayScript, useSaidScript } from './RuleCard'
import { KIND_WORD, thingKey, type Thing } from './model'
import { baseEnv, envForAction, envForRule } from './sentence/env'

type Use = { path: string; thing: Thing; snippet: string }

/** One line of words for the thing that mentions something. */
function Said({ def, thing, path }: { def: GameDefinition; thing: Thing; path: string }) {
  const a = thing.kind === 'action' ? def.actions.find(x => x.id === thing.id) : undefined
  const r = thing.kind === 'rule' ? (def.rules ?? []).find(x => x.id === thing.id) : undefined
  const setup = thing.kind === 'game' && path.startsWith('setup')
  const script = a ? a.effect : r ? r.do : setup ? def.setup : undefined
  const env = (d: GameDefinition) => (a ? envForAction(d, a as { params?: { name: string; label?: string; kind?: string }[] }) : r ? envForRule(d, r) : baseEnv(d))
  const said = useSaidScript(def, script, env)
  if (script === undefined) return null
  const text = r ? sayRule(r, said) : sayScript(said)
  return <span className="dz-use-says">{text}</span>
}

/** What to call the using thing: its own name when the designer gave it one, else the kind of thing. */
function titleOf(def: GameDefinition, u: Use): string {
  const t = u.thing
  if (t.kind === 'game') return u.path.startsWith('setup') ? 'Game start' : u.path.startsWith('result') ? 'Final score' : 'The game'
  const item = (def[({ action: 'actions', rule: 'rules', stage: 'phases', value: 'vars', piece: 'components', place: 'zones', board: 'boards', routine: 'procedures', calc: 'functions', option: 'options', prompt: 'prompts' } as Record<string, keyof GameDefinition>)[t.kind]] as { id: string; label?: string }[] | undefined)?.find(x => x.id === t.id)
  // A piece set, routine or calculation is named by its id: that is the name the designer typed.
  const name = item?.label || (t.kind === 'rule' ? ruleTitle(def, t.id) : t.kind === 'piece' || t.kind === 'routine' || t.kind === 'calc' ? item?.id : undefined)
  const kind = KIND_WORD[t.kind]
  return name ? name : `A ${kind}`
}

/** The uses, one line per using thing (a thing that mentions it twice shows once). */
export function uniqueUses(uses: Use[]): Use[] {
  const seen = new Set<string>()
  return uses.filter(u => { const k = thingKey(u.thing) + (u.thing.kind === 'game' ? u.path.split(/[.[]/)[0] : ''); if (seen.has(k)) return false; seen.add(k); return true })
}

export function UseList({ def, uses, onPick, limit = 12 }: { def: GameDefinition; uses: Use[]; onPick: (u: Use) => void; limit?: number }) {
  const rows = uniqueUses(uses)
  return (
    <>
      <ul className="dz-uselist">
        {rows.slice(0, limit).map(u => (
          <li key={thingKey(u.thing) + u.path}>
            <button type="button" className="dz-use" onClick={() => onPick(u)}>
              <KindIcon kind={u.thing.kind} /><span className="dz-use-name">{titleOf(def, u)}</span>
              <Said def={def} thing={u.thing} path={u.path} />
            </button>
          </li>
        ))}
      </ul>
      {rows.length > limit && <p className="dz-hint">+{rows.length - limit} more</p>}
    </>
  )
}
