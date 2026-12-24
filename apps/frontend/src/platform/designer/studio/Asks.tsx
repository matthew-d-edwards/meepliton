// What a method asks the player for, one row each: its piece, a space, a number, a player, one of a list, several pieces.
import { useState, type ReactNode } from 'react'
import type { ActionDef, ZoneLayout } from '../../../engine/types'
import { places, toOf } from './model/boards'
import { a } from './model/events'
import { askOf, litOf, same, type AskSort, type Expr } from './model/ast'
import type { Line } from './model/lines'
import {
  addAsk, fromOf, kindName, objects, placeName, removeAsk, setExactly, setFrom, setList, setPick, setPlace, studioOf, takesTop,
  type Def, type ObjRef, type Ruleset, type RulesetRef,
} from './model/objects'
import { atFor, doParts, needs, whereNoun } from './model/reach'
import { LAYOUTS, Pick, PlacePick } from './Pick'
import { Parts } from './RulesetEditor'
import { shownLines, type Drafts } from './ObjectPanel'

type Param = NonNullable<ActionDef['params']>[number]
/** The engine takes this many parameters for one action. */
const MOST = 6

interface Props {
  def: Def
  object: ObjRef
  method: Ruleset
  isOpen: boolean
  drafts: Drafts
  change: (next: Def, at: RulesetRef) => (lines: Line[], from?: Def) => void
  body: (at: RulesetRef, isOpen: boolean, label: string, lines?: Line[]) => ReactNode
  commit: (label: string, next: Def, coalesce?: boolean) => void
  onUsed: (uses: string[]) => void
  onShow: (object: ObjRef, ruleset: RulesetRef) => void
  setOpen: (at: RulesetRef | null) => void
}

export function Asks({ def, object, method, isOpen, drafts, change, body, commit, onUsed, onShow, setOpen }: Props) {
  const action = method.action!
  const kind = object.on === 'piece' ? object.id : ''
  const pieces = def.components.flatMap(c => places(def).map(z => ({ kind: c.id, place: z.id, words: `${kindName(def, c.id)} from ${z.name}`, a: a(kindName(def, c.id)) })))
  const spaces = (def.boards ?? []).map(b => [`|${b.id}`, `a space on ${b.label}`] as const)
  const asks = (action.params ?? []).filter(p => askOf(p.name))

  const set = (pick: 'this' | 'target', value: string) => {
    const [to = '', place = ''] = value.split('|')
    const result = setPick(def, { method: action.id, pick, place, kind: to })
    if ('uses' in result) return onUsed(result.uses)
    commit('Choose', result.def)
    // A method given another piece, or none, is listed on that object.
    if (pick === 'this' && to !== kind) onShow(to ? { on: 'piece', id: to } : { on: 'game' }, method.ref)
    else setOpen(method.ref)
  }
  const list = (label: string, value: string, options: readonly (readonly [string, string])[], pick: 'this' | 'target') => {
    const all = [['', '— nothing'] as const, ...options]
    return <Pick label={label} choices={all.map(([, words]) => ({ words }))} at={all.findIndex(([v]) => v === value)} onPick={i => set(pick, all[i]![0])} />
  }

  /** A method that takes from a pile can only be given its top piece; what the place is made of is changed here. */
  const pile = () => {
    const z = def.zones.find(x => x.id === fromOf(action))
    if (!z || (z.layout ?? 'pile') !== 'pile') return null
    return (
      <span className="st-row st-type">pile: only the top can be chosen
        <select aria-label={`${placeName(def, z.id)} made of`} value="pile" onChange={e => {
          const result = setPlace(def, { id: z.id, layout: e.target.value as ZoneLayout })
          if ('def' in result) commit('Place', result.def)
        }}>
          {LAYOUTS.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
        </select>
      </span>
    )
  }

  /** Which of them: the sentence, or its one line when the method is open. */
  const where = (at: RulesetRef) => {
    const lines = shownLines(def, at, drafts[at])
    return body(at, isOpen, `Which ${whereNoun(def, atFor(def, at))}`, lines.length ? lines : [{ kind: 'where', cond: { join: 'and', tests: [] } }])
  }

  /** A limit: the same value slot as everywhere. */
  const limit = (p: Param, bound: 'min' | 'max') => {
    const at = `limit.${action.id}.${p.name}.${bound}`
    const [line] = shownLines(def, at, drafts[at])
    if (line?.kind !== 'if') return <span className="st-type">Advanced</span>
    const where_ = atFor(def, at)
    const lacks = needs(def, line, where_)
    return (
      <span className="st-row" role="group" aria-label={`${p.label}: ${bound === 'min' ? 'lowest' : 'highest'}`}>
        <Parts def={def} line={line} i={0} parts={doParts({ def, at: where_, line }, line.then[0]!)} onEdit={(l, next) => l && change(next ?? def, at)([l])} />
        {drafts[at] && !same(drafts[at], shownLines(def, at, undefined)) && lacks !== 'a value' && <span className="st-mark">Needs {lacks}</span>}
      </span>
    )
  }

  const rows: Record<AskSort, (p: Param) => ReactNode> = {
    number: p => <><span className="st-word">a number from</span>{limit(p, 'min')}<span className="st-word">to</span>{limit(p, 'max')}</>,
    player: () => <span className="st-word">a player</span>,
    choice: p => <ListAsk def={def} method={action.id} param={p} commit={commit} />,
    several: p => {
      const exactly = same(p.min, p.max)
      return (
        <>
          <Pick label={`${p.label}: how many`} choices={[{ words: 'up to' }, { words: 'exactly' }]} at={exactly ? 1 : 0}
            onPick={i => commit('Choose', setExactly(def, { method: action.id, name: p.name, exactly: i === 1 }))} />
          {limit(p, 'max')}
          <span className="st-word">{p.label} from</span>
          <PlacePick def={def} label={`${p.label} from`} value={fromPlaceOf(p)}
            onPick={(place, next) => commit('Choose', setFrom(next, { method: action.id, name: p.name, place }))} />
        </>
      )
    },
  }

  const more: { words: string; go: () => void }[] = (action.params?.length ?? 0) >= MOST ? [] : [
    ...(kind ? [] : pieces.map(x => ({ words: `${x.a} from ${placeName(def, x.place)}`, go: () => set('this', `${x.kind}|${x.place}`) }))),
    ...(toOf(action) ? [] : spaces.map(([value, words]) => ({ words, go: () => set('target', value) }))),
    ...(['number', 'player', 'choice'] as const).map(sort => ({ words: sort === 'choice' ? 'one of a list' : `a ${sort}`, go: () => add(sort) })),
    ...pieces.map(x => ({ words: `several ${x.words.replace(' from ', 's from ')}`, go: () => add('several', x.kind, x.place) })),
  ]
  function add(sort: AskSort, of?: string, place?: string) {
    commit('Ask for', addAsk(def, { method: action.id, sort, kind: of, place }))
    setOpen(method.ref)
  }

  return (
    <ul className="st-asks" aria-label={`What ${action.label} asks`}>
      {kind && (
        <li className="st-row st-word">
          choose {list(`${action.label} picks`, `${kind}|${fromOf(action)}`, pieces.map(x => [`${x.kind}|${x.place}`, `${x.a} from ${placeName(def, x.place)}`] as const), 'this')}
          {takesTop(def, action) ? <span className="st-type">takes the top — players cannot see into {placeName(def, fromOf(action))}</span> : pile()}
        </li>
      )}
      {toOf(action) && (
        <li>
          <span className="st-row st-word">choose {list(`${action.label} to`, `|${toOf(action)}`, spaces, 'target')}</span>
          {where(`where.${action.id}`)}
        </li>
      )}
      {asks.map(p => {
        const { sort } = askOf(p.name)!
        return (
          <li key={p.name} aria-label={p.label} data-ref={`ask.${action.id}.${p.name}`}>
            <span className="st-row st-word">
              choose {rows[sort](p)}
              <button type="button" className="st-icon st-end" data-del="rule" aria-label={`Stop asking for ${p.label}`} onClick={() => {
                const result = removeAsk(def, { method: action.id, name: p.name })
                if ('uses' in result) onUsed(result.uses)
                else commit('Ask for', result.def)
              }}>×</button>
            </span>
            {(sort === 'player' || sort === 'several') && where(`where.${action.id}.${p.name}`)}
          </li>
        )
      })}
      {more.length > 0 && (
        <li><Pick label={`${action.label} asks for`} shown="+ ask for…" add choices={more.map(({ words }) => ({ words }))} onPick={i => more[i]!.go()} /></li>
      )}
    </ul>
  )
}

/** The place "several" are chosen from, under whatever filters it. */
function fromPlaceOf(p: Param): string {
  let e = p.from as { op?: string; args?: Expr[]; name?: string; prop?: string }
  while (e.op === 'call') e = e.args![0] as typeof e
  return e.op === 'get' ? e.prop! : e.name!
}

/** "one of": the values of a list property, or words typed here. */
function ListAsk({ def, method, param, commit }: { def: Def; method: string; param: Param; commit: Props['commit'] }) {
  const [typed, setTyped] = useState<string | null>(null)
  const lists = objects(def).flatMap(o => o.properties.filter(x => x.type === 'list').map(x => ({
    words: `${o.name}'s ${x.name}`, of: { id: x.id, ...('id' in o.ref ? { kind: o.ref.id } : {}) },
  })))
  const had = studioOf(def).lists?.[`${method}.${param.name}`]
  const at = had ? lists.findIndex(l => l.of.id === had.id && l.of.kind === had.kind) : lists.length
  const from = param.from as { items?: Expr[] }
  const words = (from.items ?? []).map(x => String(litOf(x))).join(', ')
  const to = (more: Omit<Parameters<typeof setList>[1], 'method' | 'name'>) => commit('Choose', setList(def, { method, name: param.name, ...more }), true)
  return (
    <>
      <span className="st-word">one of</span>
      <Pick label={`${param.label}: which list`} choices={[...lists.map(l => ({ words: `${l.words} values` })), { words: 'words typed here' }]} at={at}
        onPick={i => to(lists[i] ? { of: lists[i]!.of } : { values: (from.items ?? []).map(x => String(litOf(x))) })} />
      {!had && (
        <>
          <label>Called <input type="text" className="st-name" value={param.label} onChange={e => to({ label: e.target.value })} /></label>
          <label>Words <input type="text" className="st-name" value={typed ?? words} onChange={e => setTyped(e.target.value)}
            onBlur={() => {
              const values = [...new Set((typed ?? words).split(',').map(x => x.trim()).filter(Boolean))]
              if (typed !== null && values.length) to({ values })
              setTyped(null)
            }}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
        </>
      )}
    </>
  )
}
