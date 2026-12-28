// What a method asks the player for, one row each: its piece, a space, a number, a player, one of a list, several pieces.
import type { ReactNode } from 'react'
import type { ActionDef } from '../../../engine/types'
import { boardAt, places, shapeOf, targetOf } from './model/boards'
import { a } from './model/events'
import { askOf, same, type AskSort, type Expr } from './model/ast'
import { shareOf, type Line } from './model/lines'
import {
  addAsk, fromOf, isTop, kindName, objects, placeName, properties, removeAsk, setExactly, setFrom, setList, setPick, setRandom, setShare, studioOf, takesAny,
  type Def, type ObjRef, type Ruleset, type RulesetRef,
} from './model/objects'
import { atFor, doParts, needs, whereNoun } from './model/reach'
import { named, placeList, plural } from './model/words'
import { Pick, PlacePick } from './Pick'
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
  onUsed: (uses: string[], line?: { at: RulesetRef; i: number }) => void
  onShow: (object: ObjRef, ruleset: RulesetRef) => void
  onNote: (words: string) => void
}

export function Asks({ def, object, method, isOpen, drafts, change, body, commit, onUsed, onShow, onNote }: Props) {
  const action = method.action!
  const kind = object.on === 'piece' ? object.id : ''
  // Of a board, only your own of a kind each player has can be picked, and the choice says so.
  const pieces = def.components.flatMap(c => places(def).map(z => ({ kind: c.id, place: z.id, words: `${kindName(def, c.id)} from ${z.name}`, a: c.scope === 'player' && z.board ? `my ${kindName(def, c.id)}` : a(kindName(def, c.id)) })))
  // On a board each player has, a space of the acting player's own; a board drawn by hand also offers its links.
  const mine = (id: string) => (boardAt(def, id)?.scope === 'player' ? 'my ' : '')
  const spaces = (def.boards ?? []).flatMap(b => [[`|${b.id}`, `a space on ${mine(b.id)}${b.label}`] as const,
    ...(shapeOf(b) === 'map' ? [[`~|${b.id}`, `a link on ${mine(b.id)}${b.label}`] as const] : [])])
  const target = targetOf(action)
  const asks = (action.params ?? []).filter(p => askOf(p.name))

  const set = (pick: 'this' | 'target', value: string) => {
    const [to = '', place = ''] = value.split('|')
    const result = setPick(def, { method: action.id, pick, place, ...(to === '~' ? { links: true } : { kind: to }) })
    if ('uses' in result) return onUsed(result.uses)
    commit('Choose', result.def)
    // A method given another piece, or none, is listed on that object.
    if (pick === 'this' && to !== kind) {
      onShow(to ? { on: 'piece', id: to } : { on: 'game' }, method.ref)
      onNote(`${action.label} is now listed on ${to ? kindName(def, to) : 'Game'}`)
    }
  }
  const list = (label: string, value: string, options: readonly (readonly [string, string])[], pick: 'this' | 'target') => {
    const all = [['', '— nothing'] as const, ...options]
    return <Pick label={label} choices={all.map(([, words]) => ({ words }))} at={all.findIndex(([v]) => v === value)} onPick={i => set(pick, all[i]![0])} />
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

  /** Which piece of the place: its top one (nothing is asked) or one the player chooses. */
  const which = (p: Param) => {
    const { place, whose } = fromPlaceOf(p)
    // A board has no top.
    return def.zones.some(z => z.id === place) && (
      <Pick label={`${p.label}: which one`} choices={[{ words: 'the top one' }, { words: 'any one I choose' }, ...(whose || def.zones.find(z => z.id === place)!.scope === 'player' ? [] : [{ words: 'a random one' }])]}
        at={!isTop(p.from) ? 1 : takesAny(def, action.id, place) ? 2 : 0}
        onPick={i => commit('Choose', setRandom(setFrom(def, { method: action.id, name: p.name, place, whose, top: i !== 1 }), { method: action.id, place, random: i === 2 }))} />
    )
  }

  /** The place an ask's pieces come from and, where each player has one, whose. */
  const from = (p: Param) => {
    const { place, whose } = fromPlaceOf(p)
    const put = (to: { place?: string; whose?: string }) => commit('Choose', setFrom(def, { method: action.id, name: p.name, place, whose, ...to }))
    // Whoever was chosen before this, then the players the game remembers.
    const owners = [['', 'mine'],
      ...asks.slice(0, asks.indexOf(p)).filter(q => askOf(q.name)!.sort === 'player').map(q => [q.name, `the ${q.label!.toLowerCase()} chosen above`]),
      ...def.vars.filter(v => v.scope === 'shared' && v.type === 'player').map(v => [v.id, `${v.label ?? v.id}'s`])] as [string, string][]
    return (
      <>
        <PlacePick def={def} label={`${p.label} from`} value={place} onPick={to => put({ place: to })} />
        {places(def).find(z => z.id === place)?.each && owners.length > 1 && (
          <Pick label={`${p.label}: whose`} choices={owners.map(([, words]) => ({ words }))} at={owners.findIndex(([v]) => v === whose)} onPick={i => put({ whose: owners[i]![0] })} />
        )}
      </>
    )
  }

  /** Several pieces may have to be alike: two of the same colour. */
  const share = (p: Param) => {
    const props = properties(def, { on: 'piece', id: askOf(p.name)!.kind! }).filter(x => !x.worked)
    const now = action.require?.map(shareOf).find(x => x?.name === p.name)?.prop ?? ''
    return props.length > 0 && (
      <>
        <span className="st-word">that share</span>
        <Pick label={`${p.label}: that share`} choices={[{ words: 'nothing in particular' }, ...props.map(x => ({ words: x.name }))]} at={props.findIndex(x => x.id === now) + 1}
          onPick={i => commit('Choose', setShare(def, { method: action.id, name: p.name, prop: props[i - 1]?.id ?? '' }))} />
      </>
    )
  }

  const rows: Record<AskSort, (p: Param) => ReactNode> = {
    number: p => <><span className="st-word">a number from</span>{limit(p, 'min')}<span className="st-word">to</span>{limit(p, 'max')}</>,
    player: () => <span className="st-word">a player</span>,
    place: p => <span className="st-word">one of {placeList(def, p.from as Expr)?.map(id => placeName(def, id)).join(', ')}</span>,
    piece: p => <><span className="st-word">{named(def, atFor(def, `actions.${action.id}`), p.name).word.replace(/ chosen /, ' ')}:</span>{which(p)}<span className="st-word">from</span>{from(p)}</>,
    choice: p => <ListAsk def={def} method={action.id} param={p} commit={commit} />,
    several: p => {
      const exactly = same(p.min, p.max)
      return (
        <>
          <Pick label={`${p.label}: how many`} choices={[{ words: 'up to' }, { words: 'exactly' }]} at={exactly ? 1 : 0}
            onPick={i => commit('Choose', setExactly(def, { method: action.id, name: p.name, exactly: i === 1 }))} />
          {limit(p, 'max')}
          <span className="st-word">{p.label} from</span>
          {from(p)}
          {share(p)}
        </>
      )
    },
  }

  const more: { words: string; go: () => void }[] = (action.params?.length ?? 0) >= MOST ? [] : [
    // On a button, the first of each makes it that kind's method; the second asks and stays a button.
    ...(kind ? [] : pieces.map(x => ({ words: `${x.a} from ${placeName(def, x.place)}`, go: () => set('this', `${x.kind}|${x.place}`) }))),
    ...pieces.map(x => ({ words: kind ? `another ${x.words}` : `${x.words}, on this button`, go: () => add('piece', x.kind, x.place) })),
    ...(target ? [] : spaces.map(([value, words]) => ({ words, go: () => set('target', value) }))),
    ...(['number', 'player'] as const).map(sort => ({ words: `a ${sort}`, go: () => add(sort) })),
    ...(listsOf(def).length ? [{ words: 'one of a list', go: () => add('choice') }] : []),
    ...(def.zones.filter(z => z.scope !== 'player').length > 1 ? [{ words: 'one of the places', go: () => add('place') }] : []),
    ...pieces.map(x => ({ words: `several ${plural(kindName(def, x.kind))} from ${placeName(def, x.place)}`, go: () => add('several', x.kind, x.place) })),
  ]
  function add(sort: AskSort, of?: string, place?: string) {
    const next = addAsk(def, { method: action.id, sort, kind: of, place })
    const name = next.actions.find(x => x.id === action.id)!.params!.find(p => !action.params?.some(q => q.name === p.name))!.name
    commit('Ask for', sort === 'choice' ? setList(next, { method: action.id, name, of: listsOf(def)[0]!.of }) : next)
  }

  // One control adds the next thing to choose. A piece's method has it right beside its first choice.
  const another = more.length > 0 && <Pick label={`${action.label} asks for`} shown={kind ? '+ and…' : '+ ask for…'} add choices={more.map(({ words }) => ({ words }))} onPick={i => more[i]!.go()} />

  return (
    <ul className="st-asks" aria-label={`What ${action.label} asks`}>
      {kind && (
        <li className="st-row st-word">
          choose {list(`${action.label} picks`, `${kind}|${fromOf(action)}`, pieces.map(x => [`${x.kind}|${x.place}`, `${x.a} from ${placeName(def, x.place)}`] as const), 'this')}
          {fromOf(action) !== '' && which(action.params![0]!)}
          {another}
        </li>
      )}
      {target && (
        <li>
          <span className="st-row st-word">choose {list(`${action.label} to`, `${target.links ? '~' : ''}|${target.board}`, spaces, 'target')}</span>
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
                if (!('uses' in result)) return commit('Ask for', result.def)
                const at = `actions.${action.id}`, i = shownLines(def, at, drafts[at]).findIndex(l => JSON.stringify(l).includes(`"name":"${p.name}"`))
                onUsed(i < 0 ? result.uses : [`${result.uses}, line ${i + 1}`], i < 0 ? undefined : { at, i })
              }}>×</button>
            </span>
            {(sort === 'player' || sort === 'several' || sort === 'piece') && where(`where.${action.id}.${p.name}`)}
          </li>
        )
      })}
      {!kind && another && <li>{another}</li>}
    </ul>
  )
}

/** The place an ask's pieces are chosen from, under whatever filters it, and whose it is when not the one acting. */
function fromPlaceOf(p: Param): { place: string; whose: string } {
  let e = p.from as { op?: string; args?: Expr[]; name?: string; prop?: string; target?: { name?: string } }
  while (e.op === 'call') e = e.args![0] as typeof e
  return e.op === 'get' ? { place: e.prop!, whose: e.target!.name === 'me' ? '' : e.target!.name! } : { place: e.name!, whose: '' }
}

/** The list properties there are, to offer "one of" their values. */
const listsOf = (def: Def) => objects(def).flatMap(o => o.properties.filter(x => x.type === 'list').map(x => ({
  words: `${o.name}'s ${x.name}`, of: { id: x.id, ...('id' in o.ref ? { kind: o.ref.id } : {}) },
})))

/** "one of": the values of a list property. */
function ListAsk({ def, method, param, commit }: { def: Def; method: string; param: Param; commit: Props['commit'] }) {
  const lists = listsOf(def)
  const had = studioOf(def).lists?.[`${method}.${param.name}`]
  return (
    <>
      <span className="st-word">one of</span>
      <Pick label={`${param.label}: which list`} choices={lists.map(l => ({ words: `${l.words} values` }))} at={lists.findIndex(l => l.of.id === had?.id && l.of.kind === had?.kind)}
        onPick={i => commit('Choose', setList(def, { method, name: param.name, of: lists[i]!.of }))} />
    </>
  )
}
