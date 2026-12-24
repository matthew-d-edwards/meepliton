// A ruleset as a flat list of lines. A line is added by its verb and reads as one sentence of dropdown slots, empty until
// chosen. Lines are changed only through the slot options of `model/reach.ts` and the edits of `model/lineEdits.ts`.
import { litOf, same, type Expr } from './model/ast'
import { dropDo, dropTest, moveLine, setJoin, setStop, unrefuse } from './model/lineEdits'
import { HOLE, ready, tested, type Cmp, type Do, type Line, type Test } from './model/lines'
import type { Def, NewThing } from './model/objects'
import {
  canRefuse, conditionLefts, endWinners, entryFor, forEachSets, literal, moveCount, moveWhats, moveWheres, operatorsFor, raiseTargets,
  refuseWith, rightsFor, runTargets, setHows, setTargets, shufflePlaces, testSets, verbs, type At, type Entry, type Option,
} from './model/reach'
import { lineWords, say, sayOne } from './model/words'
import { useState } from 'react'
import { newPlace, NumberInput, Pick, type New } from './Pick'

/** A changed line (null: taken off), with the definition it was made against when something new was created for it. */
type Edit = (line: Line | null, def?: Def) => void

/** A ruleset read at a glance: its lines as numbered sentences. */
export function RulesetWords({ def, at, lines }: { def: Def; at: At; lines: Line[] }) {
  if (lines.length === 0) return null
  return (
    <ol className="st-sentences">
      {lines.map((line, i) => (
        <li key={i}>
          {line.kind === 'each' ? `For each ${sayOne(def, line.each, at)}` : lineWords(def, line, at)}
          {!ready(line) && <span className="st-mark"> Not finished</span>}
          {line.kind === 'each' && <RulesetWords def={def} at={{ ...at, loop: line.each }} lines={line.lines} />}
        </li>
      ))}
    </ol>
  )
}

interface Props { def: Def; at: At; lines: Line[]; onChange: (lines: Line[], def?: Def) => void; label: string }

export function RulesetEditor({ def, at, lines, onChange, label }: Props) {
  const replace = (i: number, line: Line | null, next?: Def) => onChange(line ? lines.map((l, n) => (n === i ? line : l)) : lines.filter((_, n) => n !== i), next)
  return (
    <div className="st-ruleset" role="group" aria-label={label}>
      {lines.length > 0 && (
        <ol className="st-lines">
          {lines.map((line, i) => {
            const words = lineWords(def, line, at)
            const done = ready(line) || (line.kind === 'each' && line.each !== HOLE && line.lines.length > 0)
            const up = moveLine(lines, i, -1)
            const down = moveLine(lines, i, 1)
            return (
              <li key={i} className="st-line" data-words={words} data-incomplete={done ? undefined : true}>
                <span className="st-line-no" aria-hidden="true">{i + 1}</span>
                <div className="st-line-body" role="group" aria-label={`Line ${i + 1}: ${words}${done ? '' : ' (not finished)'}`}>
                  <LineView def={def} at={at} line={line} lines={lines} index={i} onEdit={(l, next) => replace(i, l, next)} />
                  {!done && <span className="st-mark">Not finished</span>}
                </div>
                <span className="st-line-tools">
                  <button type="button" className="st-icon" aria-label={`Move line ${i + 1} up`} disabled={!up} onClick={() => up && onChange(up)}>↑</button>
                  <button type="button" className="st-icon" aria-label={`Move line ${i + 1} down`} disabled={!down} onClick={() => down && onChange(down)}>↓</button>
                  <button type="button" className="st-icon" aria-label={`Delete line ${i + 1}`} onClick={() => replace(i, null)}>×</button>
                </span>
              </li>
            )
          })}
        </ol>
      )}
      <div className="st-add-line">
        <Verbs label="+ line" choices={verbs(at)} onPick={o => {
          const made = o.apply()
          // A method refuses before it does anything, so a Refuse line joins the ones at the top.
          const rest = made.kind === 'refuse' && at.trigger === 'method' ? lines.findIndex(l => l.kind !== 'refuse' && l.kind !== 'rawRefuse') : -1
          onChange(rest < 0 ? [...lines, made] : [...lines.slice(0, rest), made, ...lines.slice(rest)])
        }} />
      </div>
    </div>
  )
}

/** The one control that starts a line or an outcome: a short list of verbs. */
function Verbs({ label, choices, onPick }: { label: string; choices: Option<string>[]; onPick: (o: Option<string>) => void }) {
  return <Pick label={label} choices={choices} onPick={n => onPick(choices[n]!)} />
}

interface SlotProps<O> {
  def: Def
  label: string
  /** The choices, read again from the new definition when something is made here. */
  options: (def: Def) => O[]
  is: (o: O) => boolean
  shown?: string
  onPick: (o: O, def?: Def) => void
  news?: (NewThing | { kind: 'player' | 'game'; numberOnly: true })[]
}

const TYPES: [string, string][] = [['number', 'number'], ['text', 'text'], ['yesno', 'yes/no']]
const NEW_WORDS: Record<NewThing, [words: string, group: string]> = {
  place: ['New place…', 'New'], ruleset: ['New ruleset…', 'New'], event: ['New event…', 'New'], player: ['New player property…', 'New'], game: ['New game property…', 'New'],
}

/** A dropdown of slot options; what it needs and does not have can be made from its end, and is then chosen. */
function Slot<O extends { words: string; group?: string; ast: unknown }>({ def, label, options, is, shown = 'choose…', onPick, news = [] }: SlotProps<O>) {
  const choices = options(def)
  const at = choices.findIndex(is)
  // The new thing is the choice that names it.
  const done = (next: Def, id: string) => {
    const found = options(next).find(o => JSON.stringify(o.ast).includes(`"${id}"`))
    if (found) onPick(found, next)
  }
  const made: New[] = news.map(n => {
    const kind = typeof n === 'string' ? n : n.kind
    const [words, group] = NEW_WORDS[kind]
    if (kind === 'place') return newPlace(done)
    const types = kind === 'ruleset' || kind === 'event' ? undefined : typeof n === 'string' ? TYPES : TYPES.slice(0, 1)
    return { words, group, kind, done, ...(types ? { types } : {}) }
  })
  return <Pick label={label} def={def} choices={choices} at={at} shown={shown} news={made} onPick={n => onPick(choices[n]!)} />
}

function LineView({ def, at, line, lines, index, onEdit }: { def: Def; at: At; line: Line; lines: Line[]; index: number; onEdit: Edit }) {
  switch (line.kind) {
    case 'raw':
    case 'rawRefuse':
      return (
        <details className="st-raw">
          <summary>Advanced</summary>
          <code>{JSON.stringify(line.kind === 'raw' ? line.stmt : line.require)}</code>
        </details>
      )
    case 'do':
      return (
        <span className="st-row">
          <DoSlots def={def} at={at} line={line} d={line.do} i={0} onEdit={onEdit} />
        </span>
      )
    case 'each': {
      const chosen = line.each !== HOLE
      return (
        <>
          <span className="st-row">
            <span className="st-word">For each</span>
            <Slot def={def} label="Each" options={d => forEachSets(d, at)} is={o => same(o.ast, line.each)} shown={chosen ? sayOne(def, line.each, at) : undefined}
              news={['place']} onPick={(o, next) => onEdit(o.apply(line), next)} />
          </span>
          {chosen && <RulesetEditor def={def} at={{ ...at, loop: line.each }} lines={line.lines} label={`For each ${sayOne(def, line.each, at)}`}
            onChange={(inner, next) => onEdit({ ...line, lines: inner }, next)} />}
        </>
      )
    }
    default: {
      const then = line.kind === 'if' ? line.then : []
      const tests = line.cond.tests.length
      const joins = tests > 1 ? [line.cond.join] : (['and', 'or'] as const)
      return (
        <span className="st-row st-sentence">
          <span className="st-word">If</span>
          {line.cond.tests.map((t, i) => (
            <span className="st-row" key={i}>
              {i > 0 && (
                <Pick label="And or" choices={[{ words: 'and' }, { words: 'or' }]} at={line.cond.join === 'and' ? 0 : 1} onPick={n => onEdit(setJoin(line, n === 0 ? 'and' : 'or'))} />
              )}
              <TestSlots def={def} at={at} line={line} t={t} i={i} onEdit={onEdit} />
              {tests > 1 && <button type="button" className="st-icon" aria-label={`Remove test ${i + 1}`} onClick={() => onEdit(dropTest(line, i))}>×</button>}
            </span>
          ))}
          {tested(line.cond) && joins.map(join => (
            <button type="button" key={join} className="st-quiet st-join"
              onClick={() => onEdit(setJoin({ ...line, cond: { ...line.cond, tests: [...line.cond.tests, { t: 'cmp', left: HOLE, op: '==', right: HOLE }] } }, join))}>+ {join}</button>
          ))}
          <span className="st-word" aria-label="then">→</span>
          {line.kind === 'refuse' ? (
            <span className="st-row">
              <span className="st-word">Refuse</span>
              <input type="text" className="st-reason" aria-label="Reason the player sees" placeholder="reason" value={line.message} onChange={e => onEdit(refuseWith(e.target.value).apply(line))} />
              {at.event?.name !== 'before' && <button type="button" className="st-icon" aria-label="Remove outcome" onClick={() => onEdit(unrefuse(line))}>×</button>}
            </span>
          ) : (
            <>
              {then.map((d, i) => (
                <span className="st-row st-outcome" key={i}>
                  {i > 0 && <span className="st-word">, </span>}
                  <DoSlots def={def} at={at} line={line} d={d} i={i} onEdit={onEdit} />
                  <button type="button" className="st-icon" aria-label={`Remove outcome ${i + 1}`} onClick={() => onEdit(dropDo(line, i))}>×</button>
                </span>
              ))}
              {/* Ending the game always stops, so nothing can follow it. */}
              {then[then.length - 1]?.do !== 'end' && (
                <>
                  <Verbs label={then.length ? '+ also' : 'do…'} choices={verbs(at, line, canRefuse(at, lines, index))} onPick={o => onEdit(o.apply(line, then.length))} />
                  <label className="st-row st-word st-stop">
                    <input type="checkbox" checked={!!line.stop} onChange={e => onEdit(setStop(line, e.target.checked))} />stop
                  </label>
                </>
              )}
            </>
          )}
        </span>
      )
    }
  }
}

/** What a test is about, however it is compared: the "what is tested" choice it came from. */
const about = (t: Test) => (t.t === 'cmp' ? t.left : t.t === 'oneOf' ? t.value : [t.t === 'any' && t.not, t.t])

interface TestProps { def: Def; at: At; line: Line; t: Test; i: number; onEdit: Edit }

function TestSlots({ def, at, line, t, i, onEdit }: TestProps) {
  const left = <Slot def={def} label="What is tested" options={d => conditionLefts(d, at)} is={o => same(about(o.ast), about(t))}
    shown={t.t === 'cmp' && t.left === HOLE ? undefined : t.t === 'cmp' ? say(def, t.left, at) : 'Advanced'}
    news={['player', 'game']} onPick={(o, next) => onEdit(o.apply(line, i), next)} />
  if (t.t === 'any' || t.t === 'count') {
    const inner: At = { ...at, within: t.set }
    const first = t.where.tests[0]!
    const which = <Slot def={def} label="Which" options={d => testSets(d, at, t)} is={o => same((o.ast as typeof t).set, t.set)}
      shown={t.set === HOLE ? 'which?' : sayOne(def, t.set, at)} onPick={(o, next) => onEdit(o.apply(line, i), next)} />
    if (t.set === HOLE) return <>{left}{which}</>
    return (
      <>
        {left}
        {which}
        <span className="st-word">where</span>
        <TestSlots def={def} at={inner} line={line} t={first} i={i} onEdit={onEdit} />
        {t.where.tests.length > 1 && <span className="st-word">{`${t.where.join} more (Advanced)`}</span>}
        {t.t === 'count' && <Compare def={def} at={at} line={line} i={i} onEdit={onEdit} entry={entryFor(def, at, { op: 'call', fn: 'count', args: [t.set] })} op={t.op} right={t.right} />}
      </>
    )
  }
  if (t.t === 'cmp' && t.left === HOLE) return left
  const entry = entryFor(def, at, t.t === 'cmp' ? t.left : t.value)
  if (t.t === 'oneOf') {
    const ops = operatorsFor(entry.type, at)
    return (
      <>
        {left}
        <Pick label="Compare" choices={ops} at={ops.findIndex(o => o.ast === 'oneOf')} onPick={n => onEdit(ops[n]!.apply(line, i))} />
        <fieldset className="st-values">
          <legend className="sr-only">Any of</legend>
          {(entry.values ?? []).map(v => (
            <label key={v}>
              <input type="checkbox" checked={t.of.includes(v)} onChange={() => onEdit(literal(at, v, 'test').apply(line, i))} />{v}
            </label>
          ))}
        </fieldset>
      </>
    )
  }
  return <>{left}<Compare def={def} at={at} line={line} i={i} onEdit={onEdit} entry={entry} op={t.op} right={t.right} /></>
}

function Compare({ def, at, line, i, entry, op, right, onEdit }: { def: Def; at: At; line: Line; i: number; entry: Entry; op: Cmp; right: Expr; onEdit: Edit }) {
  const ops = operatorsFor(entry.type, at)
  return (
    <>
      <Pick label="Compare" choices={ops} at={ops.findIndex(o => o.ast === op)} onPick={n => onEdit(ops[n]!.apply(line, i))} />
      <Value def={def} at={at} line={line} i={i} entry={entry} value={right} into="test" onEdit={onEdit} />
    </>
  )
}

/** The right side of a test or the value of a Set: one dropdown of what is in reach; a number or text of your own is its first choice. */
function Value({ def, at, line, i, entry, value, into, onEdit }: { def: Def; at: At; line: Line; i: number; entry: Entry; value: Expr; into: 'test' | 'set'; onEdit: Edit }) {
  const [typing, setTyping] = useState(false)
  const rights = rightsFor(def, at, entry, into)
  const pick = (o: Option<Expr>) => onEdit(o.apply(line, i))
  const shown = value === HOLE ? 'choose…' : say(def, value, at)
  const found = rights.findIndex(o => same(o.ast, value))
  const numeric = entry.type === 'number'
  if (!numeric && entry.type !== 'text')
    return <Pick label="Value" choices={rights} at={found} shown={shown} onPick={n => pick(rights[n]!)} />
  const given = litOf(value)
  const own = typeof given === (numeric ? 'number' : 'string')
  const open = typing || own
  return (
    <>
      <Pick label="Value" choices={[{ words: numeric ? 'number…' : 'text…' }, ...rights]} at={open ? 0 : found < 0 ? -1 : found + 1} shown={shown}
        onPick={n => { setTyping(n === 0); if (n > 0) pick(rights[n - 1]!) }} />
      {open && (numeric
        ? <NumberInput label="Typed value" autoFocus={typing} value={own ? (given as number) : null} onCommit={n => pick(literal(at, n, into))} />
        : <input type="text" aria-label="Typed value" autoFocus={typing} autoComplete="off" value={own ? (given as string) : ''} onChange={e => pick(literal(at, e.target.value, into))} />)}
    </>
  )
}

function DoSlots({ def, at, line, d, i, onEdit }: { def: Def; at: At; line: Line; d: Do; i: number; onEdit: Edit }) {
  const apply = (o: Option, next?: Def) => onEdit(o.apply(line, i), next)
  switch (d.do) {
    case 'pass': return <span className="st-word">End the turn</span>
    case 'set': {
      const empty = d.target === HOLE
      const entry = entryFor(def, at, d.target)
      const target = <Slot def={def} label="What changes" options={n => setTargets(n, at, d.how)} is={o => same(o.entry.path, d.target)} shown={empty ? undefined : say(def, d.target, at)}
        news={d.how === 'to' ? ['player', 'game'] : [{ kind: 'player', numberOnly: true }, { kind: 'game', numberOnly: true }]} onPick={apply} />
      const hows = empty || entry.type === 'number' ? setHows({ ...entry, type: 'number' }) : []
      const verb = hows.length === 0 ? <span className="st-word">Set</span>
        : <Pick label="How it changes" choices={hows} at={hows.findIndex(h => h.ast === d.how)} onPick={n => apply(hows[n]!)} />
      const value = empty ? <span className="st-word">…</span> : <Value def={def} at={at} line={line} i={i} entry={entry} value={d.value} into="set" onEdit={onEdit} />
      if (d.how === 'to') return <>{verb}{target}<span className="st-word">to</span>{value}</>
      return <>{verb}{value}<span className="st-word">{d.how === 'add' ? 'to' : 'from'}</span>{target}</>
    }
    case 'move':
      return (
        <>
          <span className="st-word">Move</span>
          <Slot def={def} label="What moves" options={n => moveWhats(n, at)} is={o => o.ast.do === 'move' && same(o.ast.what, d.what) && (o.ast.top !== undefined) === (d.top !== undefined)}
            shown={d.what === HOLE ? undefined : say(def, d.what, at)} news={['place']} onPick={apply} />
          {typeof d.top === 'number' && <><span className="st-word">×</span><NumberInput label="How many" min={1} value={d.top} onCommit={n => apply(moveCount(n))} /></>}
          <span className="st-word">to</span>
          <Slot def={def} label="Where it goes" options={n => moveWheres(n, at)} is={o => same(o.ast, d.to) && o.words.startsWith('the bottom of ') === !!d.bottom}
            shown={d.to === HOLE ? undefined : say(def, d.to, at)} news={['place']} onPick={apply} />
        </>
      )
    case 'shuffle':
      return <><span className="st-word">Shuffle</span><Slot def={def} label="Place" options={n => shufflePlaces(n, at)} is={o => same(o.ast, d)} shown={d.place === HOLE ? undefined : say(def, d.place, at)} news={['place']} onPick={apply} /></>
    case 'raise':
      return <><span className="st-word">Raise</span><Slot def={def} label="Event" options={raiseTargets} is={o => same(o.ast, d)} shown={d.event || undefined} news={['event']} onPick={apply} /></>
    case 'run':
      return <><span className="st-word">Run</span><Slot def={def} label="Ruleset" options={n => runTargets(n, at)} is={o => same(o.ast, d)} shown={d.ruleset || undefined} news={['ruleset']} onPick={apply} /></>
    case 'end': {
      const empty = d.winners.who === 'player' && d.winners.player === HOLE
      return (
        <>
          <span className="st-word">End the game, winner</span>
          <Slot def={def} label="Winner" options={n => endWinners(n, at, line)} is={o => same(o.ast, d)} shown={empty ? undefined : 'players who match'}
            news={[{ kind: 'player', numberOnly: true }]} onPick={apply} />
        </>
      )
    }
  }
}
