// A ruleset as a flat list of lines. A line is added by its verb and reads as one sentence of dropdown slots, empty until
// chosen. Lines are changed only through the slot options of `model/reach.ts` and the edits of `model/lineEdits.ts`.
import { isNode, litOf, same } from './model/ast'
import { addIf, addTest, dropDo, dropTest, moveLine, otherWay, setJoin, setStop, type Conditional } from './model/lineEdits'
import { isHole, isRefuse, otherwise, ready, tested, type Line } from './model/lines'
import type { Def, NewThing } from './model/objects'
import { doParts, eachParts, lineWords, refuseWith, testParts, verbs, workedParts, type At, type News, type Option, type Part } from './model/reach'
import { sayOne } from './model/words'
import { Fragment, useState } from 'react'
import { newPlace, NumberInput, Pick, type New } from './Pick'
import { StepGrid } from './Board'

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
  const worked = at.trigger === 'worked'
  const gives = lines.some(l => l.kind === 'give')
  return (
    <div className="st-ruleset" role="group" aria-label={label}>
      {worked && (
        <label className="st-row st-word">Worked out by
          <select aria-label="Worked out by" value={gives ? 'give' : 'calc'} onChange={e => onChange(otherWay(lines, e.target.value as 'calc' | 'give'))}>
            <option value="calc">a calculation</option>
            <option value="give">give back rules</option>
          </select>
        </label>
      )}
      {lines.length > 0 && (
        <ol className="st-lines">
          {lines.map((line, i) => {
            const words = lineWords(def, line, at)
            const done = ready(line) || (line.kind === 'each' && !isHole(line.each) && line.lines.length > 0)
            const up = moveLine(lines, i, -1)
            const down = moveLine(lines, i, 1)
            return (
              <li key={i} className="st-line" data-words={words} data-incomplete={done ? undefined : true}>
                <span className="st-line-no" aria-hidden="true">{i + 1}</span>
                <div className="st-line-body" role="group" aria-label={`Line ${i + 1}: ${words}${done ? '' : ' (not finished)'}`}>
                  <LineView def={def} at={at} line={line} name={`line ${i + 1}`} onEdit={(l, next) => replace(i, l, next)} />
                  {!done && <span className="st-mark">Not finished</span>}
                </div>
                {/* A calculation is the one line there is, and "otherwise" stays last. */}
                {line.kind !== 'calc' && !otherwise(line) && <span className="st-line-tools">
                  <button type="button" className="st-icon" aria-label={`Move line ${i + 1} up`} disabled={!up} onClick={() => up && onChange(up)}>↑</button>
                  <button type="button" className="st-icon" aria-label={`Move line ${i + 1} down`} disabled={!down} onClick={() => down && onChange(down)}>↓</button>
                  <button type="button" className="st-icon" aria-label={`Delete line ${i + 1}`} onClick={() => replace(i, null)}>×</button>
                </span>}
              </li>
            )
          })}
        </ol>
      )}
      {worked ? gives && (
        <div className="st-add-line">
          <button type="button" className="st-quiet" onClick={() => onChange(addIf(lines))}>+ If</button>
        </div>
      ) : <div className="st-add-line">
        <Verbs label="+ line" choices={verbs(at)} onPick={o => {
          const made = o.apply()
          // A method refuses before it does anything, so a Refuse line joins the ones at the top.
          const rest = made.kind === 'refuse' && at.trigger === 'method' ? lines.findIndex(l => !isRefuse(l)) : -1
          onChange(rest < 0 ? [...lines, made] : [...lines.slice(0, rest), made, ...lines.slice(rest)])
        }} />
      </div>}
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
  news?: News[]
}

const TYPES: [string, string][] = [['number', 'number'], ['text', 'text'], ['yesno', 'yes/no']]
const NEW_WORDS: Record<NewThing, [words: string, group: string]> = {
  place: ['New place…', 'New'], ruleset: ['New ruleset…', 'New'], event: ['New event…', 'New'], player: ['New player property…', 'New'], game: ['New game property…', 'New'],
}

/** A dropdown of slot options; what it needs and does not have can be made from its end, and is then chosen. */
function Slot<O extends { words: string; group?: string; ast: unknown }>({ def, label, options, is, shown = 'choose…', onPick, news = [] }: SlotProps<O>) {
  const choices = options(def)
  const at = choices.findIndex(is)
  // The new thing is the choice that was not there before it was made.
  const done = (next: Def) => {
    const found = options(next).find(o => !choices.some(c => same(c.ast, o.ast)))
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

/** `name` is how the line is spoken of by its own buttons: "line 2". */
function LineView({ def, at, line, name, onEdit }: { def: Def; at: At; line: Line; name: string; onEdit: Edit }) {
  switch (line.kind) {
    case 'raw':
    case 'rawRefuse':
      return (
        <details className="st-raw">
          <summary>Advanced</summary>
          <code>{JSON.stringify(line.kind === 'raw' ? line.stmt : line.require)}</code>
        </details>
      )
    case 'calc':
    case 'give': {
      const gives = <Parts def={def} line={line} i={0} parts={workedParts({ def, at, line }, line)} onEdit={onEdit} />
      if (line.kind === 'calc') return <span className="st-row">{gives}</span>
      return (
        <span className="st-row st-sentence">
          {otherwise(line) ? <span className="st-word">Otherwise</span> : <><span className="st-word">If</span><Tests def={def} at={at} line={line} onEdit={onEdit} /></>}
          <span className="st-word">→ give back</span>
          {gives}
          {!otherwise(line) && <Joins line={line} name={name} onEdit={onEdit} />}
        </span>
      )
    }
    case 'do':
      return (
        <span className="st-row">
          <Parts def={def} line={line} i={0} parts={doParts({ def, at, line }, line.do)} onEdit={onEdit} />
        </span>
      )
    case 'each':
      return (
        <>
          <span className="st-row"><Parts def={def} line={line} i={0} parts={eachParts(def, at, line.each)} onEdit={onEdit} /></span>
          {!isHole(line.each) && <RulesetEditor def={def} at={{ ...at, loop: line.each }} lines={line.lines} label={`For each ${sayOne(def, line.each, at)}`}
            onChange={(inner, next) => onEdit({ ...line, lines: inner }, next)} />}
        </>
      )
    default: {
      const then = line.kind === 'if' ? line.then : []
      return (
        <span className="st-row st-sentence">
          <span className="st-word">If</span>
          <Tests def={def} at={at} line={line} onEdit={onEdit} />
          <span className="st-word" aria-label="then">→</span>
          {line.kind === 'refuse' ? (
            <span className="st-row">
              <span className="st-word">Refuse</span>
              <input type="text" className="st-reason" aria-label="Reason the player sees" placeholder="reason" value={line.message} onChange={e => onEdit(refuseWith(e.target.value).apply(line))} />
            </span>
          ) : line.kind === 'if' && (
            <>
              {then.map((d, i) => (
                <span className="st-row st-outcome" key={i}>
                  {i > 0 && <span className="st-word">, </span>}
                  <Parts def={def} line={line} i={i} parts={doParts({ def, at, line }, d)} onEdit={onEdit} />
                  <button type="button" className="st-icon" aria-label={`Remove outcome ${i + 1}`} onClick={() => onEdit(dropDo(line, i))}>×</button>
                </span>
              ))}
              {/* Ending the game always stops, so nothing can follow it. */}
              {then[then.length - 1]?.do !== 'end' && (
                <>
                  <Verbs label={then.length ? '+ also' : 'do…'} choices={verbs(at, line)} onPick={o => onEdit(o.apply(line, then.length))} />
                  <label className="st-row st-word st-stop">
                    <input type="checkbox" checked={!!line.stop} onChange={e => onEdit(setStop(line, e.target.checked))} />stop
                  </label>
                </>
              )}
            </>
          )}
          <Joins line={line} name={name} onEdit={onEdit} />
        </span>
      )
    }
  }
}

/** A condition: its tests, joined by "and" or "or", and the buttons that add one. A method's "to a space" may have none. */
function Tests({ def, at, line, onEdit }: { def: Def; at: At; line: Conditional; onEdit: Edit }) {
  const tests = line.cond.tests
  return (
    <>
      {tests.map((t, i) => (
        <span className="st-row" key={i}>
          {i > 0 && (
            <Pick label="And or" choices={[{ words: 'and' }, { words: 'or' }]} at={line.cond.join === 'and' ? 0 : 1} onPick={n => onEdit(setJoin(line, n === 0 ? 'and' : 'or'))} />
          )}
          <Parts def={def} line={line} i={i} parts={testParts({ def, at }, t)} onEdit={onEdit} />
          {(tests.length > 1 || line.kind === 'where') && <button type="button" className="st-icon" aria-label={`Remove test ${i + 1}`} onClick={() => onEdit(dropTest(line, i))}>×</button>}
        </span>
      ))}
      {line.kind === 'where' && tests.length === 0 && <button type="button" className="st-quiet st-join" onClick={() => onEdit(addTest(line, 'and'))}>+ test</button>}
    </>
  )
}

/** "+ and" and "+ or", at the end of the line they add a test to, and named for it. */
function Joins({ line, name, onEdit }: { line: Conditional; name: string; onEdit: Edit }) {
  const { tests, join } = line.cond
  if (!tests.length || !tested(line.cond)) return null
  return (
    <>
      {(tests.length > 1 ? [join] : ['and', 'or'] as const).map(j => (
        <button type="button" key={j} className="st-quiet st-join" aria-label={`+ ${j}: add a test to ${name}`} onClick={() => onEdit(addTest(line, j))}>+ {j}</button>
      ))}
    </>
  )
}

/** The spaces a method may pick, as the one line of its own it is. */
export function SpaceEditor({ def, at, lines, onChange }: { def: Def; at: At; lines: Line[]; onChange: (lines: Line[], def?: Def) => void }) {
  const line = lines[0] ?? { kind: 'where' as const, cond: { join: 'and' as const, tests: [] } }
  const words = lineWords(def, line, at)
  return (
    <div className="st-line st-where" data-words={words} data-incomplete={line.kind !== 'where' || tested(line.cond) ? undefined : true}>
      <div className="st-line-body" role="group" aria-label={words}>
        {line.kind === 'where' ? (
          <span className="st-row st-sentence">
            <span className="st-word">{line.cond.tests.length ? 'To: a space where' : 'To: any space'}</span>
            <Tests def={def} at={at} line={line} onEdit={(l, next) => onChange(l ? [l] : [], next)} />
            <Joins line={line} name="the To line" onEdit={(l, next) => onChange(l ? [l] : [], next)} />
          </span>
        ) : <LineView def={def} at={at} line={line} name="the To line" onEdit={() => undefined} />}
        {line.kind === 'where' && !tested(line.cond) && <span className="st-mark">Not finished</span>}
      </div>
    </div>
  )
}

/** The words and slots of one test or outcome, from the slot table; choosing puts it into the line at `i`. */
function Parts({ def, line, i, parts, onEdit }: { def: Def; line: Line; i: number; parts: Part[]; onEdit: Edit }) {
  const put = (o: Option, next?: Def) => onEdit(o.apply(line, i), next)
  return (
    <>
      {parts.map((p, n) => {
        if (typeof p === 'string') return <span className="st-word" key={n}>{p}</span>
        if (p.hidden) return null
        if ('word' in p) return <span className="st-word" key={n}>{p.word}</span>
        switch (p.slot) {
          case 'pick': return <Slot key={n} def={def} label={p.label} options={p.options} is={o => p.is(o.ast, o.words)} shown={p.shown} news={p.news} onPick={put} />
          case 'value': return <Value key={n} slot={p} onPick={put} />
          case 'grid': return <StepGrid key={n} rows={p.rows} cols={p.cols} chosen={p.chosen} piece={p.piece} onTick={o => put(p.tick(o))} />
          case 'count': return <Fragment key={n}><span className="st-word">×</span><NumberInput label="How many" min={1} value={p.value} onCommit={c => put(p.type(c))} /></Fragment>
          case 'button': return <button type="button" key={n} className="st-quiet st-join" aria-label={p.label} onClick={() => put(p.option)}>{p.text}</button>
          case 'values': return (
            <fieldset className="st-values" key={n}>
              <legend className="sr-only">Any of</legend>
              {p.values.map(v => <label key={v}><input type="checkbox" checked={p.chosen.includes(v)} onChange={() => put(p.tick(v))} />{v}</label>)}
            </fieldset>
          )
        }
      })}
    </>
  )
}

/** One dropdown of what is in reach; a number or text of your own is its first choice, then (to set a number) chance. */
function Value({ slot, onPick }: { slot: Extract<Part, { slot: 'value' }>; onPick: (o: Option) => void }) {
  const [typing, setTyping] = useState(false)
  const rights = slot.options()
  const shown = isHole(slot.value) ? 'choose…' : slot.said
  const found = rights.findIndex(o => same(o.ast, slot.value))
  if (!slot.typed) return <Pick label="Value" choices={rights} at={found} shown={shown} onPick={n => onPick(rights[n]!)} />
  const numeric = slot.typed === 'number'
  const given = litOf(slot.value)
  const own = typeof given === (numeric ? 'number' : 'string')
  const chance = isNode(slot.value) && slot.value.op === 'call' && slot.value.fn === 'random' ? slot.value.args.map(a => Number(litOf(a))) : null
  const open = !chance && (typing || own)
  const first: { words: string; go: () => void }[] = [
    { words: numeric ? 'number…' : 'text…', go: () => setTyping(true) },
    ...(slot.chance ? [{ words: 'a random number…', go: () => { setTyping(false); onPick(slot.chance!(1, 6)) } }] : []),
  ]
  return (
    <>
      <Pick label="Value" choices={[...first, ...rights]} at={chance ? 1 : open ? 0 : found < 0 ? -1 : found + first.length} shown={shown}
        onPick={n => { if (n < first.length) first[n]!.go(); else { setTyping(false); onPick(rights[n - first.length]!) } }} />
      {open && (numeric
        ? <NumberInput label="Typed value" autoFocus={typing} value={own ? (given as number) : null} onCommit={n => onPick(slot.type(n))} />
        : <input type="text" aria-label="Typed value" autoFocus={typing} autoComplete="off" value={own ? (given as string) : ''} onChange={e => onPick(slot.type(e.target.value))} />)}
      {chance && (
        <>
          <span className="st-word">from</span>
          <NumberInput label="Random from" value={chance[0]!} onCommit={n => onPick(slot.chance!(n, Math.max(n, chance[1]!)))} />
          <span className="st-word">to</span>
          <NumberInput label="Random to" value={chance[1]!} onCommit={n => onPick(slot.chance!(Math.min(n, chance[0]!), n))} />
        </>
      )}
    </>
  )
}
