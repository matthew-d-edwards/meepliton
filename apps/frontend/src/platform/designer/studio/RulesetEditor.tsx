// A ruleset as a flat list of lines. A line is added by its verb and reads as one sentence of dropdown slots, empty until
// chosen. Lines are changed only through the slot options of `model/reach.ts` and the edits of `model/lineEdits.ts`.
import { litOf, same } from './model/ast'
import { addGroup, addElse, addIf, addTest, dropDo, dropLine, dropTest, moveLine, readFirst, setJoin, setStop, type Conditional } from './model/lineEdits'
import { isElse, isHole, isRefuse, otherwise, unfinished, type Do, type Line } from './model/lines'
import type { Def, NewThing } from './model/objects'
import { doParts, inEach, lineMark, lineWords, needs, refuseWith, testParts, verbs, whereNoun, type At, type News, type Option, type Part } from './model/reach'
import { shape } from './model/forms'
import { sayOne } from './model/words'
import { useContext, useRef, useState } from 'react'
import { Announce, FIELD, focusAdded, focusSoon } from './focus'
import { NumberInput, Pick, type New } from './Pick'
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
          {line.kind === 'do' && line.do.do === 'each' ? `For each ${sayOne(def, line.do.each, at)}` : lineWords(def, line, at, lines.length === 1)}
          {unfinished(line) && <span className="st-mark"> Needs {needs(def, line, at)}</span>}
          {lineMark(def, at, lines, i) && <span className="st-mark"> {lineMark(def, at, lines, i)}</span>}
          {line.kind === 'do' && line.do.do === 'each' && <RulesetWords def={def} at={inEach(at, line.do.each)} lines={line.do.lines} />}
        </li>
      ))}
    </ol>
  )
}

type Lines = Line[]

interface Props { def: Def; at: At; lines: Line[]; onChange: (lines: Line[], def?: Def) => void; label: string; /** What a line added here goes into. */ into?: string }

export function RulesetEditor({ def, at, lines, onChange: save, label, into = label.split(' · ').at(-1)! }: Props) {
  // Said when a line was put above another by itself.
  const [reordered, setReordered] = useState(false)
  const onChange = (next: Lines, from?: Def) => {
    const ordered = readFirst(next, (from ?? def).zones.map(z => z.id))
    setReordered(ordered !== next)
    save(ordered, from)
  }
  const replace = (i: number, line: Line | null, next?: Def) => onChange(line ? lines.map((l, n) => (n === i ? line : l)) : dropLine(lines, i), next)
  const worked = at.trigger === 'worked'
  const own = useRef<HTMLDivElement>(null)
  const announce = useContext(Announce)
  const row = (i: number) => own.current?.querySelectorAll(':scope > ol > li')[i]
  /** Focus follows the line, so pressing again moves it on. */
  const move = (next: Line[], line: Line, way: 'up' | 'down') => {
    const to = next.indexOf(line)
    onChange(next)
    announce(`Line moved to ${to + 1}`)
    focusSoon(() => row(to)?.querySelector(`[aria-label="Move line ${to + 1} ${way}"]:not(:disabled)`) ?? row(to)?.querySelector('.st-line-tools button:not(:disabled)'))
  }
  /** A copy goes under the line, after any "Otherwise" that belongs to it. */
  const copy = (i: number) => {
    let at = i + 1
    while (isElse(lines[at])) at++
    onChange([...lines.slice(0, at), structuredClone(lines[i]!), ...lines.slice(at)])
    announce(`Line copied to ${at + 1}`)
    focusSoon(() => row(at)?.querySelector(FIELD))
  }
  return (
    <div className="st-ruleset" role="group" aria-label={label} ref={own} data-list="">
      {lines.length > 0 && (
        <ol className="st-lines">
          {lines.map((line, i) => {
            const words = lineWords(def, line, at, lines.length === 1)
            const done = !unfinished(line)
            const lacks = done ? '' : `needs ${needs(def, line, at)}`
            const up = moveLine(lines, i, -1)
            const down = moveLine(lines, i, 1)
            return (
              <li key={i} className={line.kind === 'where' ? 'st-line st-where' : isElse(line) ? 'st-line st-else' : 'st-line'} data-words={words} data-incomplete={done ? undefined : true}>
                {line.kind !== 'where' && <span className="st-line-no" aria-hidden="true">{i + 1}</span>}
                <div className="st-line-body" data-list="" role="group" aria-label={`Line ${i + 1}: ${words}${done ? '' : ` (${lacks})`}`}>
                  <LineView def={def} at={at} line={line} alone={lines.length === 1} name={`line ${i + 1}`} onEdit={(l, next) => replace(i, l, next)} />
                  {/* Under an If, or the last "Otherwise if" of one. */}
                  {line.kind === 'if' && line.cond.tests.length > 0 && line.then[0]?.do !== 'give' && !isElse(lines[i + 1]) && (
                    <span className="st-row">
                      {([['otherwise', false], ['otherwise if', true]] as const).map(([words, test]) => (
                        <button type="button" key={words} className="st-quiet st-join" data-add="" aria-label={`+ ${words}, under line ${i + 1}`}
                          onClick={() => { focusAdded(); onChange(addElse(lines, i, test)) }}>+ {words}</button>
                      ))}
                    </span>
                  )}
                  {/* The line as a sentence, or what it still needs. */}
                  {line.kind !== 'raw' && <p className={done ? 'st-says st-said' : 'st-mark st-said'}>{done ? words : `Needs ${lacks.slice(6)}`}</p>}
                  {lineMark(def, at, lines, i) && <p className="st-mark st-said">{lineMark(def, at, lines, i)}</p>}
                </div>
                {/* "Otherwise" stays last; a worked-out value's own is always there. */}
                {line.kind !== 'where' && (isElse(line) || !otherwise(line)) && <span className="st-line-tools">
                  <button type="button" className="st-icon" aria-label={`Move line ${i + 1} up`} disabled={!up} onClick={() => up && move(up, line, 'up')}>↑</button>
                  <button type="button" className="st-icon" aria-label={`Move line ${i + 1} down`} disabled={!down} onClick={() => down && move(down, line, 'down')}>↓</button>
                  {!isElse(line) && <button type="button" className="st-icon" aria-label={`Copy line ${i + 1}`} title="Copy" onClick={() => copy(i)}>⧉</button>}
                  <button type="button" className="st-icon" data-del="line" aria-label={`Delete line ${i + 1}`} onClick={() => replace(i, null)}>×</button>
                </span>}
              </li>
            )
          })}
        </ol>
      )}
      {reordered && <p className="st-type" role="status">Moved up: it picks a piece before the place is emptied.</p>}
      {worked ? lines[0]?.kind !== 'raw' && (
        <div className="st-add-line">
          <button type="button" className="st-quiet" data-add="" onClick={() => { focusAdded(); onChange(addIf(lines)) }}>+ If</button>
        </div>
      ) : lines[0]?.kind !== 'where' && <div className="st-add-line">
        <Pick label={`+ line in ${into}`} shown={`+ line in ${into}`} add choices={verbs(at, undefined, def)} onPick={n => {
          const made = verbs(at, undefined, def)[n]!.apply()
          // A method refuses before it does anything, so a Refuse line joins the ones at the top.
          const rest = made.kind === 'refuse' && at.trigger === 'method' ? lines.findIndex(l => !isRefuse(l)) : -1
          onChange(rest < 0 ? [...lines, made] : [...lines.slice(0, rest), made, ...lines.slice(rest)])
          focusSoon(() => row(rest < 0 ? lines.length : rest)?.querySelector(FIELD))
        }} />
      </div>}
    </div>
  )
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
  ruleset: ['New ruleset…', 'New'], event: ['New event…', 'New'], player: ['New player property…', 'New'], game: ['New game property…', 'New'],
}

/** A dropdown of slot options; what it needs and does not have can be made from its end, and is then chosen. */
function Slot<O extends { words: string; group?: string; ast: unknown; make?: (def: Def) => Def }>({ def, label, options, is, shown, onPick, news = [] }: SlotProps<O>) {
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
    const types = kind === 'ruleset' || kind === 'event' ? undefined : typeof n === 'string' ? TYPES : TYPES.slice(0, 1)
    return { words, group, kind, done, ...(types ? { types } : {}) }
  })
  return <Pick label={label} def={def} choices={choices} at={at} shown={shown} news={made} onPick={n => onPick(choices[n]!, choices[n]!.make?.(def))} />
}

/** `name` is how the line is spoken of by its own buttons: "line 2". */
function LineView({ def, at, line, alone, name, onEdit }: { def: Def; at: At; line: Line; alone?: boolean; name: string; onEdit: Edit }) {
  switch (line.kind) {
    case 'raw':
      return (
        <details className="st-raw">
          <summary>Advanced</summary>
          <code>{JSON.stringify(line.code)}</code>
        </details>
      )
    case 'do':
      return (
        <>
          <span className="st-row">
            <Parts def={def} line={line} i={0} parts={doParts({ def, at, line }, line.do)} onEdit={onEdit} />
          </span>
          <Nested def={def} at={at} d={line.do} name={name} onChange={(d, next) => onEdit({ ...line, do: d }, next)} />
        </>
      )
    default: {
      const gives = line.kind === 'if' && line.then[0]?.do === 'give'
      const then = line.kind === 'if' ? line.then : []
      const otherwiseLine = otherwise(line)
      const where = line.kind === 'where'
      return (
        <>
        <span className="st-row st-sentence">
          {!otherwiseLine && <span className="st-word">{line.kind === 'refuse' ? 'Refuse when' : !where ? (isElse(line) ? 'Otherwise if' : 'If') : line.cond.tests.length ? `A ${whereNoun(def, at)} where` : `Any ${whereNoun(def, at)}`}</span>}
          {!otherwiseLine && <Tests def={def} at={at} line={line} name={name} onEdit={onEdit} />}
          {!otherwiseLine && <Joins line={line} name={where ? 'the To line' : name} onEdit={onEdit} />}
          {otherwiseLine && !alone && <span className="st-word">Otherwise</span>}
          {!where && line.kind !== 'refuse' && !(otherwiseLine && alone) && <span className="st-word"><span aria-hidden="true">→</span><span className="sr-only">then</span></span>}
          {gives ? (
            <>
              {!(otherwiseLine && alone) && <span className="st-word">give back</span>}
              <Parts def={def} line={line} i={0} parts={doParts({ def, at, line }, then[0]!)} onEdit={onEdit} />
            </>
          ) : line.kind === 'refuse' ? (
            <span className="st-row">
              <span className="st-word">because</span>
              <input type="text" className="st-reason" aria-label="Reason the player sees" placeholder="why not, told to the player" value={line.message} onChange={e => onEdit(refuseWith(e.target.value).apply(line))} />
            </span>
          ) : line.kind === 'if' && (
            <>
              {then.map((d, i) => (
                <span className="st-row st-outcome" key={i}>
                  <Parts def={def} line={line} i={i} parts={doParts({ def, at, line }, d)} onEdit={onEdit} />
                  <button type="button" className="st-icon" data-del="outcome" aria-label={`Remove outcome ${i + 1} of ${name}`} onClick={() => onEdit(dropDo(line, i))}>×</button>
                </span>
              ))}
              {/* Ending the game always stops, so nothing can follow it. */}
              {then[then.length - 1]?.do !== 'end' && (
                <>
                  <Pick label={`${then.length ? 'then also…' : 'then…'} what happens to ${name}`} shown={then.length ? 'then also…' : 'then…'} add choices={verbs(at, line, def)}
                    onPick={n => { focusAdded(); onEdit(verbs(at, line, def)[n]!.apply(line, then.length)) }} />
                  <label className="st-row st-word st-stop">
                    <input type="checkbox" checked={!!line.stop} onChange={e => onEdit(setStop(line, e.target.checked))} />then stop
                  </label>
                </>
              )}
            </>
          )}
        </span>
        {then.map((d, i) => <Nested key={i} def={def} at={at} d={d} name={name} onChange={(to, next) => onEdit({ ...(line as Extract<Line, { kind: 'if' }>), then: then.map((x, n) => (n === i ? to : x)) }, next)} />)}
        </>
      )
    }
  }
}

/** The lines inside a For each, or an If among the outcomes of a line: a ruleset of its own. */
function Nested({ def, at, d, name, onChange }: { def: Def; at: At; d: Do; name: string; onChange: (d: Do, def?: Def) => void }) {
  if (d.do !== 'if' && !(d.do === 'each' && !isHole(d.each))) return null
  const each = d.do === 'each'
  return <RulesetEditor def={def} at={each ? inEach(at, d.each) : at} lines={d.lines} label={each ? `For each ${sayOne(def, d.each, at)}` : `If inside ${name}`} into={each ? 'For each' : 'If'}
    onChange={(lines, next) => onChange({ ...d, lines }, next)} />
}

/** A condition: its tests, joined by "and" or "or", and the buttons that add one. A method's "to a space" may have none. */
function Tests({ def, at, line, name, onEdit }: { def: Def; at: At; line: Conditional; name: string; onEdit: Edit }) {
  const tests = line.cond.tests
  return (
    <>
      {tests.map((t, i) => {
        const parts = testParts({ def, at }, t)
        // A filter goes on a row of its own, under the test: the test's × stays with the test.
        const from = parts.findIndex(p => typeof p !== 'string' && p.said === 'where')
        const to = from < 0 ? -1 : parts.findIndex((p, n) => n > from && typeof p !== 'string' && 'slot' in p && p.slot === 'button' && p.text === '− where')
        const [own, filter] = from < 0 || to < 0 ? [parts, []] : [[...parts.slice(0, from), ...parts.slice(to + 1)], parts.slice(from, to + 1)]
        return (
        <span className="st-row" key={i}>
          {i > 0 && (
            <Pick label="And or" choices={[{ words: 'and' }, { words: 'or' }]} at={line.cond.join === 'and' ? 0 : 1} onPick={n => onEdit(setJoin(line, n === 0 ? 'and' : 'or'))} />
          )}
          <Parts def={def} line={line} i={i} parts={own} onEdit={onEdit} />
          {(tests.length > 1 || line.kind === 'where') && <button type="button" className="st-icon" data-del="test" aria-label={`Remove test ${i + 1} of ${name}`} onClick={() => onEdit(dropTest(line, i))}>×</button>}
          {filter.length > 0 && <span className="st-row st-filter"><Parts def={def} line={line} i={i} parts={filter} onEdit={onEdit} /></span>}
        </span>
        )
      })}
      {line.kind === 'where' && tests.length === 0 && <button type="button" className="st-quiet st-join" data-add="" onClick={() => { focusAdded(); onEdit(addTest(line, 'and')) }}>+ test</button>}
    </>
  )
}

/** "+ and" and "+ or", at the end of the line they add a test to, and named for it. */
function Joins({ line, name, onEdit }: { line: Conditional; name: string; onEdit: Edit }) {
  const { tests, join } = line.cond
  if (!tests.length) return null
  return (
    <>
      {(['and', 'or'] as const).map(j => (
        // Among several joined one way, the other way brackets the last of them.
        <button type="button" key={j} className="st-quiet st-join" aria-label={`+ ${j}: add a test to ${name}`}
          onClick={() => { focusAdded(); onEdit(tests.length > 1 && j !== join ? addGroup(line) : addTest(line, j)) }}>+ {j}</button>
      ))}
    </>
  )
}

/** The words and slots of one test or outcome, from the slot table; choosing puts it into the line at `i`. */
export function Parts({ def, line, i, parts, onEdit }: { def: Def; line: Line; i: number; parts: Part[]; onEdit: Edit }) {
  const put = (o: Option, next?: Def) => onEdit(o.apply(line, i), next)
  const drawn = parts.map((p, n) => {
        if (typeof p === 'string') return <span className="st-word" key={n}>{p}</span>
        if (p.hidden) return null
        if ('word' in p) return <span className="st-word" key={n}>{p.word}</span>
        switch (p.slot) {
          case 'pick': return <Slot key={n} def={def} label={p.label} options={p.options} is={o => p.is(o.ast, o.words)} shown={p.shown} news={p.news} onPick={put} />
          case 'value': return <Value key={n} slot={p} onPick={put} />
          case 'grid': return <StepGrid key={n} rows={p.rows} cols={p.cols} chosen={p.chosen} piece={p.piece} onTick={o => put(p.tick(o))} />
          case 'button': return <button type="button" key={n} className="st-quiet st-join" aria-label={p.label} onClick={() => put(p.option)}>{p.text}</button>
          case 'values': return (
            <fieldset className="st-values" key={n}>
              <legend className="sr-only">Any of</legend>
              {p.values.map(v => <label key={v}><input type="checkbox" checked={p.chosen.includes(v)} onChange={() => put(p.tick(v))} />{v}</label>)}
            </fieldset>
          )
        }
  })
  // "… player with the most Bid ['s Coins]" wraps as one: the possessive stays with whose it is.
  for (let n = drawn.length - 1; n > 0; n--) {
    const p = parts[n]!
    if (typeof p === 'string' || !p.said.startsWith("'s")) continue
    let from = n - 1
    while (from > 0 && (parts[from] as { slot?: string }).slot === 'button') from--
    drawn.splice(from, n - from + 1, <span className="st-unit" key={`unit${n}`}>{drawn.slice(from, n + 1)}</span>)
    n = from
  }
  return <>{drawn}</>
}

/** One dropdown of what is in reach; a number or text of your own is its first choice. */
function Value({ slot, onPick }: { slot: Extract<Part, { slot: 'value' }>; onPick: (o: Option) => void }) {
  const [typing, setTyping] = useState(false)
  const rights = slot.options()
  const shown = isHole(slot.value) ? undefined : slot.said
  const found = rights.findIndex(o => same(shape(o.ast), shape(slot.value)))
  if (!slot.typed) return <Pick label={slot.label} choices={rights} at={found} shown={shown} onPick={n => onPick(rights[n]!)} />
  const numeric = slot.typed === 'number'
  const given = litOf(slot.value)
  const own = typeof given === (numeric ? 'number' : 'string')
  const open = typing || own
  return (
    <>
      <Pick label={slot.label} choices={[{ words: numeric ? 'number…' : 'text…' }, ...rights]} at={open ? 0 : found < 0 ? -1 : found + 1} shown={shown}
        onPick={n => { setTyping(n === 0); if (n > 0) onPick(rights[n - 1]!) }} />
      {open && (numeric
        ? <NumberInput label={`${slot.label} number`} placeholder={slot.label} autoFocus={typing} value={own ? (given as number) : null} onCommit={n => onPick(slot.type(n))} />
        : <input type="text" aria-label={`${slot.label} text`} placeholder={`${slot.label} text`} autoFocus={typing} autoComplete="off" value={own ? (given as string) : ''} onChange={e => onPick(slot.type(e.target.value))} />)}
    </>
  )
}
