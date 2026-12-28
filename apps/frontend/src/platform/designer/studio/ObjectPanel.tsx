// The selected object: Properties, Methods ("Players can") and Events / rulesets ("When"), always in that order.
import { HeldSelect } from '../HeldSelect'
import { useState, type ReactNode } from 'react'
import type { ZoneLayout } from '../../../engine/types'
import { HOLE, unfinished, writables, written, type Line } from './model/lines'
import { same } from './model/ast'
import { boardAt, grows, isBoard, movesNowhere, places, shapeOf, startPlace } from './model/boards'
import { addEvent, eventChoices, eventInfo, moveChoices, namedEvents, type EventChoice } from './model/events'
import {
  actsOf, addMethod, middleOf, setMiddle, addSides, properties, seesOf, SIDES, type Made, hasTeams, setTeams, allow, create, kindName, kindOf, setActs, keyOf, linesOf, objects, rename, rulesetName, setPlace,
  setPlayers, setRuleset, stageName, startIn, startInOwn, studioOf, turnStays, uses, withStudio, type Def, type ObjRef, type Ruleset, type RulesetRef, type Sees, type Target,
} from './model/objects'
import { atFor, stagePlayers } from './model/reach'
import { gatable, setConfirm, setFaceDown, setTakeBack, setWhen, whenOf } from './model/settings'
import { Options, WhenPick } from './Settings'
import { focusAdded, focusSoon } from './focus'
import { AddForm, MiddlePick, Namer, NumberInput, optionsOf, OWN_PLACE, Pick, PlaceChoices, PlacePick } from './Pick'
import { Asks } from './Asks'
import { Properties } from './Properties'
import { RulesetEditor, RulesetWords } from './RulesetEditor'
import { BoardFacts, StartSquares } from './Board'
import { GameLook, KindLook, PlaceLook, type Change } from './Looks'

interface Props {
  def: Def
  /** The game's id on the server: where its pictures are kept. */
  gameId: string
  object: ObjRef
  /** The blocks closed by their headers; every other one is open. */
  shut: RulesetRef[]
  setOpen: (at: RulesetRef, open: boolean) => void
  commit: (label: string, next: Change, coalesce?: boolean) => void
  onRemove: (target: Target) => void
  /** Rulesets with a line not finished yet: all their lines, kept in the editor only. */
  drafts: Drafts
  setDraft: (at: RulesetRef, lines: Line[]) => void
  onUsed: (uses: string[]) => void
  onShow: (object: ObjRef, ruleset?: RulesetRef, move?: boolean) => void
  onNote: (words: string) => void
}

export type Drafts = Partial<Record<RulesetRef, Line[]>>

/** A ruleset that is one value: there are no places for unfinished lines to keep. */
const isValue = (at: RulesetRef) => at.startsWith('worked.') || at.startsWith('limit.')

/**
 * The editor's own lines while they still agree with what is stored. When something else has rewritten it (a new word, an
 * undo) the stored lines are shown, and the unfinished ones keep their places among them.
 */
export function shownLines(def: Def, at: RulesetRef, draft: Line[] | undefined): Line[] {
  if (draft && same(setRuleset(def, { ref: at, lines: written(draft) }), def)) return draft
  const stored = linesOf(def, at)
  // A worked-out value is one expression: there are no places to keep.
  if (!draft || isValue(at)) return stored
  const kept = writables(draft)
  return draft.reduce((all, line, i) => (kept[i] ? all : [...all.slice(0, i), line, ...all.slice(i)]), stored)
}

/** The game as it would be with every unfinished line in it: what one of them names is still in use. */
export const withDrafts = (def: Def, drafts: Drafts): Def =>
  Object.keys(drafts).filter(at => !isValue(at)).reduce((d, at) => setRuleset(d, { ref: at, lines: shownLines(def, at, drafts[at]) }), def)

const Section = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <section className="st-section" aria-label={title} data-list="">
    <h2>{title}{hint && <small> {hint}</small>}</h2>
    {children}
  </section>
)

const None = () => <p className="st-none">—</p>

export function ObjectPanel({ def, gameId, object, shut, setOpen, commit, onRemove, drafts, setDraft, onUsed, onShow, onNote }: Props) {
  const obj = objects(def).find(o => o.ref.on === object.on && (!('id' in o.ref) || ('id' in object && o.ref.id === object.id)))
  if (!obj) return null
  const change = (next: Def, at: RulesetRef) => (lines: Line[], from: Def = next) => {
    setDraft(at, lines)
    const ruled = setRuleset(from, { ref: at, lines: written(lines) })
    // Lines still to finish are saved beside the rules, so closing the page loses nothing.
    const { [at]: was, ...others } = studioOf(ruled).drafts ?? {}
    const half = lines.some(unfinished) ? lines : undefined
    const after = half || was ? withStudio(ruled, { drafts: half ? { ...others, [at]: half } : others }) : ruled
    if (!same(after, def)) commit(rulesetName(after, at), after, true)
  }
  /** A ruleset's lines: in the editor when open, else as its sentence. */
  const body = (at: RulesetRef, isOpen: boolean, label: string, lines = shownLines(def, at, drafts[at])) => (isOpen
    ? <RulesetEditor def={def} at={atFor(def, at)} lines={lines} label={label} onChange={change(def, at)} />
    : <RulesetWords def={def} at={atFor(def, at)} lines={lines} />)
  function row(named: Ruleset, editName = true, deletable = true) {
    const target: Target = { on: 'ruleset', ref: named.ref }
    const listed = obj!.rulesets.some(r => r.ref === named.ref)
    const lines = shownLines(def, named.ref, drafts[named.ref])
    const isOpen = !shut.includes(named.ref)
    const label = named.name
    return (
      <li key={named.ref} className="st-behaviour" data-ref={named.ref} data-open={isOpen || undefined}>
        <div className="st-row">
          <button type="button" className="st-open" aria-expanded={isOpen} onClick={() => setOpen(named.ref, !isOpen)}>
            <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span> {named.ref === 'setup' || !editName ? label : label || '(no name)'}
          </button>
          {listed && uses(def, { on: 'ruleset', ref: named.ref }).length === 0 && <span className="st-mark">Nothing runs this</span>}
          {named.event?.name === 'start' && named.event.on.on === 'stage' && named.event.on.id !== def.phases[0]!.id && !uses(def, named.event.on).length && <span className="st-mark">Never: nothing goes here</span>}
          {named.action && movesNowhere(named.action) && <span className="st-mark">Nothing moves here</span>}
          {named.action && turnStays(def, named.action.id) && (
            <>
              <span className="st-mark">Turn stays</span>
              <button type="button" className="st-quiet" data-add="" onClick={() => change(def, named.ref)([...lines, { kind: 'do', do: { do: 'pass' } }])}>+ End the turn</button>
            </>
          )}
          {isOpen && editName && named.ref !== 'setup' && (
            <input type="text" className="st-name" aria-label={`Name of ${label}`} value={label}
              onChange={e => commit('Rename', rename(def, { target, name: e.target.value }), true)} />
          )}
          {/* The stages it can be used in: the way back to the one that sent the designer here. */}
          {named.action && def.phases.filter(p => p.actions?.includes(named.action!.id)).map(p => (
            <button type="button" key={p.id} className="st-link" onClick={() => onShow({ on: 'stage', id: p.id })}>in {stageName(def, p.id)}</button>
          ))}
          {/* Words, not the × of its lines: this takes the whole of it. */}
          {deletable && <button type="button" data-del="rule" className="st-quiet st-end" aria-label={`Delete ${label}`} onClick={() => onRemove(target)}>Delete</button>}
        </div>
        {named.action && <Asks def={def} object={object} method={named} isOpen={isOpen} drafts={drafts} change={change} body={body}
          commit={commit} onUsed={onUsed} onShow={onShow} onNote={onNote} />}
        {isOpen && named.action && (
          <span className="st-row st-word">
            <label><input type="checkbox" checked={!!named.action.confirm} onChange={e => commit('Ask to confirm', setConfirm(def, named.action!.id, e.target.checked))} /> ask to confirm</label>
            <WhenPick def={def} of={label} value={whenOf(def, { on: 'method', id: named.action.id })} onPick={w => commit('Only when', setWhen(def, { on: 'method', id: named.action!.id }, w))} />
          </span>
        )}
        {isOpen && !named.action && gatable(def, named.ref) && <WhenPick def={def} of={label} value={whenOf(def, { on: 'event', ref: named.ref })} onPick={w => commit('Only when', setWhen(def, { on: 'event', ref: named.ref }, w))} />}
        {body(named.ref, isOpen, named.title)}
        {isOpen && named.event?.name === 'chosen' && named.event.on.on === 'stage' && <AfterRound def={def} stage={named.event.on.id} lines={lines} onChange={change(def, named.ref)} />}
      </li>
    )
  }

  /** How a worked-out value is found, under its row. */
  const working = (at: RulesetRef) => body(at, !shut.includes(at), rulesetName(def, at))
  const choices = eventChoices(def, object)
  /** Makes the event, or opens it when the game has it already. */
  const add = (choice: EventChoice) => {
    const made = addEvent(def, choice)
    if (made.def !== def) {
      focusAdded()
      commit('Add event', made.def)
    }
    setOpen(made.ref, true)
  }
  /** The event a property of the game or a player has, or is offered. */
  const whenChanged = (prop: string) => {
    const has = obj.events.find(e => e.ref !== 'setup' && eventInfo(def, e.ref)?.prop?.id === prop)
    if (has) setOpen(has.ref, true)
    else add(choices.find(c => c.info.prop?.id === prop)!)
  }
  return (
    <div className="st-panel">
      <header className="st-row st-head">
        {object.on === 'piece' || object.on === 'place' || object.on === 'stage' ? (
          <>
            <input type="text" className="st-title" aria-label="Name" placeholder="Name" value={obj.name}
              onChange={e => commit('Rename', rename(def, { target: object, name: e.target.value }), true)} />
            <span className="st-type">{object.on === 'piece' ? 'piece kind' : object.on === 'stage' ? 'stage' : isBoard(def, object.id) ? 'board' : 'place'}</span>
            <h1 className="sr-only">{obj.name}</h1>
            <button type="button" data-del="object" className="st-quiet st-end" onClick={() => onRemove(object)}>Delete</button>
          </>
        ) : <h1 className="st-title" tabIndex={-1}>{obj.name}</h1>}
      </header>

      <Section title="Properties">
        {object.on === 'piece' && (
          <span className="st-row st-word">Starts in
            <PlacePick def={def} label="Starts in" value={(set => (set ? startPlace(set) : ''))(def.components.find(c => c.id === object.id))}
              own onPick={place => commit('Starts in', place === OWN_PLACE ? startInOwn(def, object.id) : startIn(def, { kind: object.id, place }))} />
          </span>
        )}
        {/* Where on it each one starts is chosen right here. */}
        {object.on === 'piece' && <StartSquares def={def} kind={object.id} commit={commit} />}
        {object.on === 'game' && <PlayerCount def={def} commit={commit} onNote={onNote} />}
        {object.on === 'game' && (
          <label className="st-word"><input type="checkbox" checked={def.meta.undo === 'turn'} onChange={e => commit('Taking back', setTakeBack(def, e.target.checked))} /> Players can take back their move until the turn ends</label>
        )}
        {object.on === 'piece' && (
          <label className="st-word"><input type="checkbox" checked={!!def.components.find(c => c.id === object.id)?.faceDown} onChange={e => commit('Face down', setFaceDown(def, object.id, e.target.checked))} /> Starts face down, until turned up or moved</label>
        )}
        {object.on === 'place' && <WhenPick def={def} of={obj.name} value={whenOf(def, { on: 'place', id: object.id })} onPick={w => {
          commit('Only when', setWhen(def, { on: 'place', id: object.id }, w))
          // A place left out takes nothing with it: whatever names it would fail in that game.
          const used = w.kind === 'always' ? [] : uses(def, { on: 'place', id: object.id })
          if (used.length) onNote(`While ${obj.name} is left out, these fail: ${used.join(', ')}`)
        }} />}
        {object.on === 'place' && <PlaceFacts def={def} id={object.id} commit={commit} onUsed={onUsed} />}
        {object.on === 'place' && isBoard(def, object.id) && <BoardFacts def={def} id={object.id} commit={commit} onNote={onNote} />}
        {object.on === 'piece' && <Sides def={def} kind={object.id} commit={commit} />}
        {object.on === 'stage' ? <StageFacts def={def} id={object.id} commit={commit} /> : <Properties def={def} object={object} commit={commit} onRemove={onRemove} onUsed={onUsed} onWhen={whenChanged} onOpen={setOpen} shut={shut} working={working} gameId={gameId} onNote={onNote} onShow={onShow} />}
        {object.on === 'game' && <Options def={def} commit={commit} onUsed={onUsed} onRemove={onRemove} />}
        {object.on === 'game' && <GameLook def={def} gameId={gameId} commit={commit} onNote={onNote} />}
        {object.on === 'piece' && <KindLook def={def} gameId={gameId} kind={object.id} commit={commit} onNote={onNote} />}
        {object.on === 'place' && <PlaceLook def={def} gameId={gameId} id={object.id} commit={commit} onNote={onNote} />}
      </Section>

      {object.on === 'stage' ? <Section title="Methods" hint="Players can, in this stage"><Allowed def={def} stage={object.id} commit={commit} />
        {/* A method is made on what it is done with; this goes to that form. */}
        <div className="st-adds">
          {objects(def).filter(o => o.ref.on === 'game' || o.ref.on === 'piece').map(o => (
            <button type="button" key={keyOf(o.ref)} data-add="" className="st-quiet st-add" onClick={() => {
              onShow(o.ref, undefined, false)
              focusSoon(() => document.querySelector('form[aria-label="New method"] input'))
            }}>+ method on {o.name}</button>
          ))}
        </div>
      </Section> : (
      <Section title="Methods" hint="Players can">
        {obj.methods.length > 0 ? (
          <ul className="st-behaviours">
            {obj.methods.map(m => row(m))}
          </ul>
        ) : (object.on === 'player' || object.on === 'place') && <None />}
        {(object.on === 'game' || object.on === 'piece') && (
          <MethodForm kind={obj.name} key={'id' in object ? object.id : 'game'} def={def} piece={object.on === 'piece'}
            onAdd={(name, from) => {
              const next = addMethod(def, { on: object, name, from })
              commit('Add method', next)
              setOpen(`actions.${next.actions[next.actions.length - 1]!.id}`, true)
            }} />
        )}
      </Section>
      )}

      <Section title="Events" hint="When">
        {obj.events.length > 0 && <ul className="st-behaviours">{obj.events.map(e => row(e, false, e.ref !== 'setup'))}</ul>}
        <div className="st-adds" role="group" aria-label="Add an event">
          {object.on === 'piece' && (['arrive', 'leave'] as const).map(name => {
            const words = `+ this ${obj.name} ${name === 'arrive' ? 'arrives at' : 'leaves'}…`
            const moves = moveChoices(def, object.id, name)
            return <Pick key={name} label={words} shown={words} add choices={moves} onPick={i => add(moves[i]!)} />
          })}
          {/* A property offers its event on its row. */}
          {choices.filter(c => !c.info.prop).map(c => <button type="button" key={c.words} data-add="" className="st-quiet st-add" onClick={() => add(c)}>+ {c.words}</button>)}
          {object.on === 'game' && <Namer data-add="" className="st-quiet st-add" label="New event" onName={name => { focusAdded(); commit('Add event', create(def, 'event', name, '').def) }}>+ a named event…</Namer>}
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
            {obj.rulesets.length > 0 && (
              <>
                <h3>Rulesets</h3>
                <ul className="st-behaviours">{obj.rulesets.map(r => row(r))}</ul>
              </>
            )}
          </>
        )}
      </Section>
    </div>
  )
}

function PlaceFacts({ def, id, commit, onUsed }: { def: Def; id: string; commit: Props['commit']; onUsed: Props['onUsed'] }) {
  const z = boardAt(def, id) ?? def.zones.find(x => x.id === id)!
  const starts = def.components.filter(c => startPlace(c) === id).map(c => `${(c.items ?? []).reduce((n, i) => n + (i.count ?? c.count ?? 1), 0)} ${kindName(def, c.id)}`)
  const growing = grows(boardAt(def, id))
  const change = (to: { each?: boolean; sees?: Sees; layout?: Made; grows?: boolean }) => {
    const result = setPlace(def, { id, ...to })
    if ('uses' in result) onUsed(result.uses)
    else commit('Place', result.def)
  }
  return (
    <div className="st-facts">
      <PlaceChoices made={isBoard(def, id) ? shapeOf(boardAt(def, id)) : (z as { layout?: ZoneLayout }).layout ?? 'pile'} grows={growing} onMade={(layout, grows) => change({ layout, grows })}
        each={z.scope === 'player'} sees={seesOf(z)} onEach={each => change({ each, ...(each && !isBoard(def, id) && (z as { layout?: ZoneLayout }).layout === 'pile' ? { layout: 'fan' as const } : {}) })} onSees={sees => change({ sees })} />
      {!isBoard(def, id) && <span>Starts with: {starts.join(', ') || 'nothing'}</span>}
      {growing && <MiddlePick def={def} value={middleOf(def, id)} onPick={kind => commit('Starts in the middle', setMiddle(def, { board: id, kind }))} />}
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
      {hasTeams(def) ? 'Players: 4' : (
        <>
          Players: from <NumberInput label="Fewest players" min={1} value={min} onCommit={n => { const c = cap(n); set({ min: c, max: Math.max(max, c) }) }} />
          to <NumberInput label="Most players" min={1} value={max} onCommit={n => { const c = cap(n); set({ min: Math.min(min, c), max: c }) }} />
        </>
      )}
      <HeldSelect aria-label="Teams" value={hasTeams(def) ? 'pairs' : 'none'} onPick={v => commit('Teams', setTeams(def, v === 'pairs'))}>
        {optionsOf([['none', 'no teams'], ['pairs', 'partners sit opposite']])}
      </HeldSelect>
    </span>
  )
}

/** Who acts while the game is in this stage. */
/** How a round of choosing ends, said at the foot of "everyone has chosen": the last thing those lines do, or another round. */
function AfterRound({ def, stage, lines, onChange }: { def: Def; stage: string; lines: Line[]; onChange: (lines: Line[]) => void }) {
  const last = lines.at(-1)
  const done = last?.kind === 'do' && (last.do.do === 'goto' || last.do.do === 'end') ? last.do : undefined
  const value = !done ? '' : done.do === 'goto' ? done.stage : '*'
  return (
    <label className="st-row st-word">Then
      <HeldSelect aria-label="After everyone has chosen" value={value} onPick={to => onChange([...(done ? lines.slice(0, -1) : lines),
        ...(to ? [{ kind: 'do' as const, do: to === '*' ? { do: 'end' as const, winners: { who: 'player' as const, player: HOLE } } : { do: 'goto' as const, stage: to } }] : [])])}>
        {optionsOf([['', 'choose again'], ...def.phases.filter(p => p.id !== stage).map(p => [p.id, `go to ${stageName(def, p.id)}`] as [string, string]), ['*', 'end the game']])}
      </HeldSelect>
    </label>
  )
}

function StageFacts({ def, id, commit }: { def: Def; id: string; commit: Props['commit'] }) {
  const acts = actsOf(def, id)
  const players = stagePlayers(def)
  const value = typeof acts === 'string' ? acts : String(players.findIndex(o => same(o.ast, acts)))
  return (
    <div className="st-facts">
      <label className="st-word">Who acts{' '}
        <HeldSelect value={value} onPick={v => commit('Who acts', setActs(def, { id, acts: v === 'turn' || v === 'any' || v === 'all' ? v : players[Number(v)]!.ast }))}>
          {optionsOf([['turn', 'the current player, in turn'], ['any', 'anyone, in any order'], ['all', 'everyone at once'],
            ...players.map((o, i) => [i, o.words] as const), ...(value === '-1' ? [['-1', 'one player (Advanced)'] as const] : [])])}
        </HeldSelect>
      </label>
      {acts === 'all' && <span className="st-word">Choices stay hidden until everyone has chosen.</span>}
      {def.phases[0]!.id === id && def.phases.length > 1 && <span className="st-word">The game starts here.</span>}
    </div>
  )
}

/** The methods a stage allows: all of them unless unticked. */
function Allowed({ def, stage, commit }: { def: Def; stage: string; commit: Props['commit'] }) {
  if (!def.actions.length) return <None />
  const allowed = def.phases.find(p => p.id === stage)!.actions ?? []
  return (
    <ul className="st-behaviours">
      {def.actions.map(a => {
        const kind = kindOf(def, a)
        return (
          <li key={a.id}>
            <label className="st-word"><input type="checkbox" checked={allowed.includes(a.id)} onChange={e => commit('Methods', allow(def, { stage, method: a.id, on: e.target.checked }))} />
              {' '}{kind ? `${kindName(def, kind)} · ` : ''}{a.label}</label>
          </li>
        )
      })}
    </ul>
  )
}

/** A method of a piece kind says which place the piece is in; a method of the game is a button. */
function MethodForm({ def, kind, piece, onAdd }: { def: Def; kind: string; piece: boolean; onAdd: (name: string, from?: string) => void }) {
  const [from, setFrom] = useState('')
  return (
    <AddForm label="New method" row ready={!piece || places(def).some(z => z.id === from)} onAdd={name => onAdd(name, from || undefined)}>
      {!piece && <span className="st-word st-says">a button players can press</span>}
      {piece && (
        <span className="st-row st-word st-says">players do this with a {kind} from
          <PlacePick def={def} label="From" value={from} onPick={setFrom} />
        </span>
      )}
    </AddForm>
  )
}

/**
 * Sides that turn: which four properties are printed on the sides of a piece. Choosing them adds how far it has been
 * turned and the side now facing each way, as properties like any other.
 */
function Sides({ def, kind, commit }: { def: Def; kind: string; commit: Props['commit'] }) {
  const props = properties(def, { on: 'piece', id: kind }).filter(p => p.fixed)
  const [sides, setSides] = useState<string[]>([])
  const made = properties(def, { on: 'piece', id: kind }).some(p => p.id === 'turned')
  if (made || props.length < SIDES.length || !(def.boards ?? []).some(b => shapeOf(b) === 'square')) return null
  const ready = SIDES.every((_, i) => sides[i]) && new Set(sides).size === SIDES.length && new Set(sides.map(id => props.find(p => p.id === id)?.type)).size === 1
  return (
    <details className="st-list-values">
      <summary>Sides that turn</summary>
      <span className="st-row st-word">
        {SIDES.map((way, i) => (
          <label key={way}>{way}{' '}
            <HeldSelect aria-label={`Side ${way}`} value={sides[i] ?? ''} onPick={v => setSides(SIDES.map((_, n) => (n === i ? v : sides[n] ?? '')))}>
              <option value="">—</option>
              {props.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </HeldSelect>
          </label>
        ))}
        <button type="button" className="st-quiet" disabled={!ready} onClick={() => { focusAdded(); commit('Sides', addSides(def, { kind, sides })) }}>Add Turned and Facing</button>
        {!ready && <span className="st-type">needs four different properties of one type</span>}
      </span>
    </details>
  )
}
