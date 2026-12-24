// The selected object: Properties, Methods ("Players can") and Events / rulesets ("When"), always in that order.
import { useEffect, useState, type ReactNode } from 'react'
import type { ActionDef, ZoneLayout } from '../../../engine/types'
import { writables, written, type Line } from './model/lines'
import { same } from './model/ast'
import { isBoard, movesNowhere, places, startPlace, toOf } from './model/boards'
import { addEvent, eventChoices, eventInfo, moveChoices, namedEvents, type EventChoice } from './model/events'
import {
  addMethod, addRuleset, create, fromOf, kindName, linesOf, objects, rename, rulesetName, setPick, setPlace,
  placeName, setPlayers, setRuleset, startIn, takesTop, uses, type Def, type ObjRef, type Ruleset, type RulesetRef, type Sees, type Target,
} from './model/objects'
import { atFor, verbs } from './model/reach'
import { focusAdded, focusSoon } from './focus'
import { AddForm, LAYOUTS, NumberInput, Pick, PlaceChoices, PlacePick } from './Pick'
import { Properties } from './Properties'
import { RulesetEditor, RulesetWords } from './RulesetEditor'
import { BoardFacts, StartSquares } from './Board'

interface Props {
  def: Def
  object: ObjRef
  open: RulesetRef | null
  setOpen: (at: RulesetRef | null) => void
  commit: (label: string, next: Def, coalesce?: boolean) => void
  onRemove: (target: Target) => void
  /** Rulesets with a line not finished yet: all their lines, kept in the editor only. */
  drafts: Drafts
  setDraft: (at: RulesetRef, lines: Line[]) => void
  onUsed: (uses: string[]) => void
  onShow: (object: ObjRef, ruleset: RulesetRef) => void
  onNote: (words: string) => void
}

export type Drafts = Partial<Record<RulesetRef, Line[]>>

/**
 * The editor's own lines while they still agree with what is stored. When something else has rewritten it (a new word, an
 * undo) the stored lines are shown, and the unfinished ones keep their places among them.
 */
export function shownLines(def: Def, at: RulesetRef, draft: Line[] | undefined): Line[] {
  if (draft && same(setRuleset(def, { ref: at, lines: written(draft) }), def)) return draft
  const stored = linesOf(def, at)
  // A worked-out value is one expression: there are no places to keep.
  if (!draft || at.startsWith('worked.')) return stored
  const kept = writables(draft)
  return draft.reduce((all, line, i) => (kept[i] ? all : [...all.slice(0, i), line, ...all.slice(i)]), stored)
}

/** The game as it would be with every unfinished line in it: what one of them names is still in use. */
export const withDrafts = (def: Def, drafts: Drafts): Def =>
  Object.keys(drafts).filter(at => !at.startsWith('worked.')).reduce((d, at) => setRuleset(d, { ref: at, lines: shownLines(def, at, drafts[at]) }), def)

const Section = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <section className="st-section" aria-label={title} data-list="">
    <h2>{title}{hint && <small> {hint}</small>}</h2>
    {children}
  </section>
)

const None = () => <p className="st-none">—</p>

export function ObjectPanel({ def, object, open, setOpen, commit, onRemove, drafts, setDraft, onUsed, onShow, onNote }: Props) {
  // What was just opened or made may be far down the panel.
  useEffect(() => { if (open) document.querySelector(`[data-ref="${open}"]`)?.scrollIntoView?.({ block: 'nearest' }) }, [open])
  const obj = objects(def).find(o => o.ref.on === object.on && (!('id' in o.ref) || ('id' in object && o.ref.id === object.id)))
  if (!obj) return null
  const change = (next: Def, at: RulesetRef) => (lines: Line[], from: Def = next) => {
    setDraft(at, lines)
    const after = setRuleset(from, { ref: at, lines: written(lines) })
    if (!same(after, def)) commit(rulesetName(after, at), after, true)
  }
  /** A ruleset's lines: in the editor when open, else as its sentence. */
  const body = (at: RulesetRef, isOpen: boolean, label: string, lines = shownLines(def, at, drafts[at])) => (isOpen
    ? <RulesetEditor def={def} at={atFor(def, at)} lines={lines} label={label} onChange={change(def, at)} />
    : <RulesetWords def={def} at={atFor(def, at)} lines={lines} />)
  /** The spaces a method picks: its sentence, or its one line when the method is open. */
  const where = (method: Ruleset, isOpen: boolean) => {
    if (!method.action || !toOf(method.action)) return null
    const at = `where.${method.action.id}`
    const lines = shownLines(def, at, drafts[at])
    return body(at, isOpen, 'Which space', lines.length ? lines : [{ kind: 'where', cond: { join: 'and', tests: [] } }])
  }
  function row(named: Ruleset, more?: ReactNode, editName = true, deletable = true) {
    const target: Target = { on: 'ruleset', ref: named.ref }
    const listed = obj!.rulesets.some(r => r.ref === named.ref)
    const isOpen = open === named.ref
    const label = named.name
    return (
      <li key={named.ref} className="st-behaviour" data-ref={named.ref} data-open={isOpen || undefined}>
        <div className="st-row">
          <button type="button" className="st-open" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : named.ref)}>
            <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span> {named.ref === 'setup' || !editName ? label : label || '(no name)'}
          </button>
          {more}
          {listed && uses(def, { on: 'ruleset', ref: named.ref }).length === 0 && <span className="st-mark">Nothing runs this</span>}
          {named.action && movesNowhere(named.action) && <span className="st-mark">Nothing moves here</span>}
          {isOpen && editName && named.ref !== 'setup' && (
            <input type="text" className="st-name" aria-label={`Name of ${label}`} value={label}
              onChange={e => commit('Rename', rename(def, { target, name: e.target.value }), true)} />
          )}
          {deletable && <button type="button" data-del="rule" className="st-icon st-end" aria-label={`Delete ${label}`} onClick={() => onRemove(target)}>×</button>}
        </div>
        {where(named, isOpen)}
        {body(named.ref, isOpen, named.title)}
      </li>
    )
  }

  /** What a method picks, on its header: a piece in a place or a space; with a piece, a space to go to as well. */
  const picks = (m: Ruleset) => {
    const action = m.action!
    const kind = object.on === 'piece' ? object.id : ''
    const pieces = def.components.flatMap(c => places(def).map(z => [`${c.id}|${z.id}`, `a ${kindName(def, c.id)} from ${z.name}`] as const))
    const spaces = (def.boards ?? []).map(b => [`|${b.id}`, `a space on ${b.label}`] as const)
    const set = (pick: 'this' | 'target', value: string) => {
      const [to = '', place = ''] = value.split('|')
      const result = setPick(def, { method: action.id, pick, place, kind: to })
      if ('uses' in result) return onUsed(result.uses)
      commit('Choose', result.def)
      // A method given another piece, or none, is listed on that object.
      if (pick === 'this' && to !== kind) onShow(to ? { on: 'piece', id: to } : { on: 'game' }, m.ref)
      else setOpen(m.ref)
    }
    const list = (label: string, value: string, options: readonly (readonly [string, string])[], pick: (value: string) => 'this' | 'target') => {
      const all = [['', '— nothing'] as const, ...options]
      return <Pick label={label} choices={all.map(([, words]) => ({ words }))} at={all.findIndex(([v]) => v === value)} onPick={i => set(pick(all[i]![0]), all[i]![0])} />
    }
    if (!pieces.length && !spaces.length) return null
    return (
      <span className="st-row st-word">
        choose {list(`${action.label} picks`, kind ? `${kind}|${fromOf(action)}` : toOf(action) && `|${toOf(action)}`, kind ? pieces : [...pieces, ...spaces], v => (kind || v.split('|')[0] ? 'this' : 'target'))}
        {kind && spaces.length > 0 && <>to {list(`${action.label} to`, toOf(action) && `|${toOf(action)}`, spaces, () => 'target')}</>}
        {kind && takesTop(def, action) && <span className="st-type">takes the top — players cannot see into {placeName(def, fromOf(action))}</span>}
        {kind && !takesTop(def, action) && pile(action)}
      </span>
    )
  }

  /** A method that takes from a pile can only be given its top piece; what the place is made of is changed here. */
  const pile = (action: ActionDef) => {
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

  /** How a worked-out value is found, under its row. */
  const working = (at: RulesetRef) => body(at, open === at, rulesetName(def, at))
  const choices = eventChoices(def, object)
  /** Makes the event, or opens it when the game has it already. A refusal starts with its line in place. */
  const add = (choice: EventChoice, from: Def = def) => {
    const made = addEvent(from, choice)
    if (made.def !== def) {
      focusAdded()
      commit('Add event', made.def)
      if (choice.info.name === 'before') setDraft(made.ref, [verbs(atFor(made.def, made.ref))[0]!.apply()])
    }
    setOpen(made.ref)
  }
  /** The event a property of the game or a player has, or is offered. */
  const whenChanged = (prop: string) => {
    const has = obj.events.find(e => e.ref !== 'setup' && eventInfo(def, e.ref)?.prop?.id === prop)
    if (has) setOpen(has.ref)
    else add(choices.find(c => c.info.prop?.id === prop)!)
  }
  return (
    <div className="st-panel">
      <header className="st-row st-head">
        {object.on === 'piece' || object.on === 'place' ? (
          <>
            <input type="text" className="st-title" aria-label="Name" value={obj.name}
              onChange={e => commit('Rename', rename(def, { target: object, name: e.target.value }), true)} />
            <span className="st-type">{object.on === 'piece' ? 'piece kind' : isBoard(def, object.id) ? 'board' : 'place'}</span>
            <h1 className="sr-only">{obj.name}</h1>
            <button type="button" data-del="object" className="st-quiet st-end" onClick={() => onRemove(object)}>Delete</button>
          </>
        ) : <h1 className="st-title" tabIndex={-1}>{obj.name}</h1>}
      </header>

      <Section title="Properties">
        {object.on === 'piece' && (
          <span className="st-row st-word">Starts in
            <PlacePick def={def} label="Starts in" value={(set => (set ? startPlace(set) : ''))(def.components.find(c => c.id === object.id))}
              onPick={(place, next) => commit('Starts in', startIn(next, { kind: object.id, place }))} />
          </span>
        )}
        {object.on === 'game' && <PlayerCount def={def} commit={commit} onNote={onNote} />}
        {object.on === 'place' && (isBoard(def, object.id) ? <BoardFacts def={def} id={object.id} commit={commit} onNote={onNote} /> : <PlaceFacts def={def} id={object.id} commit={commit} onUsed={onUsed} />)}
        <Properties def={def} object={object} commit={commit} onRemove={onRemove} onUsed={onUsed} onWhen={whenChanged} onOpen={setOpen} open={open} working={working} />
        {object.on === 'piece' && <StartSquares def={def} kind={object.id} commit={commit} />}
      </Section>

      <Section title="Methods" hint="Players can">
        {obj.methods.length > 0 ? (
          <ul className="st-behaviours">
            {obj.methods.map(m => row(m, picks(m)))}
          </ul>
        ) : (object.on === 'player' || object.on === 'place') && <None />}
        {(object.on === 'game' || object.on === 'piece') && (
          <MethodForm kind={obj.name} key={'id' in object ? object.id : 'game'} def={def} piece={object.on === 'piece'} commit={commit}
            onAdd={(name, from) => {
              const next = addMethod(def, { on: object, name, from })
              commit('Add method', next)
              setOpen(`actions.${next.actions[next.actions.length - 1]!.id}`)
            }} />
        )}
      </Section>

      <Section title="Events" hint="When">
        {obj.events.length > 0 && <ul className="st-behaviours">{obj.events.map(e => row(e, undefined, false, e.ref !== 'setup'))}</ul>}
        <div className="st-adds" role="group" aria-label="Add an event">
          {object.on === 'piece' && (['arrive', 'leave'] as const).map(name => {
            const words = `+ this ${obj.name} ${name === 'arrive' ? 'arrives at' : 'leaves'}…`
            return <PlacePick key={name} def={def} label={words} shown={words} value=""
              onPick={(place, next) => add(moveChoices(next, object.id, name).find(c => c.info.zone === place)!, next)} />
          })}
          {/* A property offers its event on its row. */}
          {choices.filter(c => !c.info.prop).map(c => <button type="button" key={c.words} data-add="" className="st-quiet st-add" onClick={() => add(c)}>+ {c.words}</button>)}
          {object.on === 'game' && <NameEvent def={def} commit={commit} />}
        </div>
        {object.on === 'game' && (
          <>
            {namedEvents(def).length > 0 && (
              <>
                <h3>Named events</h3>
                <ul className="st-behaviours">
                  {namedEvents(def).map(e => {
                    const ref = `procedures.${e.id}`
                    return (
                      <li key={e.id} className="st-behaviour st-row">
                        <input type="text" className="st-name" aria-label={`Name of event ${e.name}`} value={e.name}
                          onChange={x => commit('Rename', rename(def, { target: { on: 'ruleset', ref }, name: x.target.value }), true)} />
                        {uses(def, { on: 'ruleset', ref }).length === e.listeners.length && <span className="st-mark">Nothing starts this</span>}
                        {e.listeners.length === 0 && <span className="st-mark">Nothing happens on this</span>}
                        <button type="button" data-del="named" className="st-icon st-end" aria-label={`Delete event ${e.name}`} onClick={() => onRemove({ on: 'ruleset', ref })}>×</button>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
            <h3>Rulesets</h3>
            <ul className="st-behaviours">{obj.rulesets.map(r => row(r))}</ul>
            <AddForm label="New ruleset" row onAdd={name => {
              const next = addRuleset(def, { name })
              commit('Add ruleset', next)
              setOpen(`procedures.${next.procedures![next.procedures!.length - 1]!.id}`)
            }} />
          </>
        )}
      </Section>
    </div>
  )
}

function PlaceFacts({ def, id, commit, onUsed }: { def: Def; id: string; commit: Props['commit']; onUsed: Props['onUsed'] }) {
  const z = def.zones.find(x => x.id === id)!
  const starts = def.components.filter(c => startPlace(c) === id).map(c => `${(c.items ?? []).reduce((n, i) => n + (i.count ?? c.count ?? 1), 0)} ${kindName(def, c.id)}`)
  const change = (to: { each?: boolean; sees?: Sees; layout?: ZoneLayout }) => {
    const result = setPlace(def, { id, ...to })
    if ('uses' in result) onUsed(result.uses)
    else commit('Place', result.def)
  }
  return (
    <div className="st-facts">
      <PlaceChoices made={z.layout ?? 'pile'} onMade={v => change({ layout: v as ZoneLayout })} each={z.scope === 'player'} sees={z.visibility === 'public' ? 'everyone' : z.visibility === 'owner' ? 'owner' : 'nobody'}
        onEach={each => change({ each })} onSees={sees => change({ sees })} />
      <span>Starts with: {starts.join(', ') || 'nothing'}</span>
    </div>
  )
}

function PlayerCount({ def, commit, onNote }: { def: Def; commit: Props['commit']; onNote: Props['onNote'] }) {
  const { minPlayers: min, maxPlayers: max } = def.meta
  // The engine takes 1 to 8, the fewest no more than the most.
  const set = (next: { min: number; max: number }) => commit('Players', setPlayers(def, next), true)
  const cap = (n: number) => { if (n > 8) onNote(`A game takes at most 8 players, so ${n} became 8`); return Math.min(8, n) }
  return (
    <span className="st-row st-word" role="group" aria-label="Players">
      Players: from <NumberInput label="Fewest players" min={1} value={min} onCommit={n => { const c = cap(n); set({ min: c, max: Math.max(max, c) }) }} />
      to <NumberInput label="Most players" min={1} value={max} onCommit={n => { const c = cap(n); set({ min: Math.min(min, c), max: c }) }} />
    </span>
  )
}

/** A new named event: a button that turns into its name field. */
function NameEvent({ def, commit }: { def: Def; commit: Props['commit'] }) {
  const [naming, setNaming] = useState(false)
  if (!naming) return <button type="button" data-add="" data-namer="" className="st-quiet st-add" onClick={() => setNaming(true)}>+ a named event…</button>
  return <AddForm label="New event" onCancel={() => { setNaming(false); focusSoon(() => document.querySelector('[data-namer]')) }}
    onAdd={name => { focusAdded(); commit('Add event', create(def, 'event', name, '').def); setNaming(false) }} />
}

/** A method of a piece kind says which place the piece is in; a method of the game is a button. */
function MethodForm({ def, kind, piece, commit, onAdd }: { def: Def; kind: string; piece: boolean; commit: Props['commit']; onAdd: (name: string, from?: string) => void }) {
  const [from, setFrom] = useState('')
  return (
    <AddForm label="New method" row ready={!piece || places(def).some(z => z.id === from)} onAdd={name => onAdd(name, from || undefined)}>
      {!piece && <span className="st-word st-says">a button players can press</span>}
      {piece && (
        <span className="st-row st-word st-says">players do this with a {kind} from
          <PlacePick def={def} label="From" value={from} onPick={(place, next) => { if (next !== def) commit('Add place', next); setFrom(place) }} />
        </span>
      )}
    </AddForm>
  )
}
