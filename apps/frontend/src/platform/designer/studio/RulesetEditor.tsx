// A ruleset as a flat list of lines. A line is added by its verb and reads as one sentence of dropdown slots, empty until
// chosen. Lines are changed only through the slot options of `model/reach.ts` and the edits of `model/lineEdits.ts`.
import { litOf, same } from './model/ast'
import { addElse, addIf, dropDo, dropLine, moveLine, moveStep, setStop } from './model/lineEdits'
import { isElse, isHole, isRefuse, otherwise, unfinished, type Do, type Line } from './model/lines'
import { openTurns } from './model/order'
import { create, type Def, type NewThing } from './model/objects'
import { doParts, inEach, lineCond, lineMark, lineWords, needs, verbs, whereNoun, type At, type News, type Option, type Part } from './model/reach'
import { shape } from './model/forms'
import { sayOne } from './model/words'
import { useContext, useRef, useState } from 'react'
import { Announce, FIELD, focusAdded, focusSoon } from './focus'
import { Namer, NumberInput, Pick, type New } from './Pick'
import { StepGrid } from './Board'

/** A changed line (null: taken off), with the definition it was made against when something new was created for it. */
type Edit = (line: Line | null, def?: Def) => void

/** The corner of a line, or of a step inside one: move it, copy it, take it off. `what`: how its buttons name it. */
function Tools({ what, gone = `Delete ${what}`, kind, up, down, onCopy, onDel }: { what: string; gone?: string; kind: 'line' | 'outcome'; up?: () => void; down?: () => void; onCopy?: () => void; onDel: () => void }) {
  return (
    <span className="st-line-tools">
      <button type="button" className="st-icon" aria-label={`Move ${what} up`} title={`Move ${what} up`} disabled={!up} onClick={up}>↑</button>
      <button type="button" className="st-icon" aria-label={`Move ${what} down`} title={`Move ${what} down`} disabled={!down} onClick={down}>↓</button>
      {onCopy && <button type="button" className="st-icon" aria-label={`Copy ${what}`} title="Copy" onClick={onCopy}>⧉</button>}
      <button type="button" className="st-icon" data-del={kind} aria-label={gone} onClick={onDel}>×</button>
    </span>
  )
}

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

interface Props { def: Def; at: At; lines: Line[]; onChange: (lines: Line[], def?: Def) => void; label: string; /** What a line added here goes into. */ into?: string }

export function RulesetEditor({ def, at, lines, onChange, label, into = label.split(' · ').at(-1)! }: Props) {
  const replace = (i: number, line: Line | null, next?: Def) => onChange(line ? lines.map((l, n) => (n === i ? line : l)) : dropLine(lines, i), next)
  const worked = at.trigger === 'worked'
  const open = at.trigger === 'method' && at.ref?.startsWith('actions.') && !at.loops && !label.startsWith('If inside') ? openTurns(def, at.ref.slice('actions.'.length), lines) : []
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
                          onClick={() => { focusAdded(true); onChange(addElse(lines, i, test)) }}>+ {words}</button>
                      ))}
                    </span>
                  )}
                  {/* A branch that leaves the turn open while others end it. */}
                  {open.filter(o => o.line === i).map(({ missing }) => (
                    <span className="st-row" key={String(!!missing)}>
                      <span className="st-mark">{missing ? 'Otherwise the turn stays' : 'Turn stays'}</span>
                      <button type="button" className="st-quiet" data-add="" aria-label={`+ ${missing ? 'otherwise: ' : ''}End the turn, line ${i + 1}`} onClick={() => {
                        const pass: Do = { do: 'pass', next: 'usual' }
                        focusAdded()
                        onChange(missing ? addElse(lines, i, false).map((l, n) => (n === i + 1 && l.kind === 'if' ? { ...l, then: [pass] } : l)) : lines.map((l, n) => (n === i && l.kind === 'if' ? { ...l, then: [...l.then, pass] } : l)))
                      }}>+ {missing ? 'otherwise: ' : ''}End the turn</button>
                    </span>
                  ))}
                  {/* The line as a sentence, or what it still needs. */}
                  {line.kind !== 'raw' && <p className={done ? 'st-says st-said' : 'st-mark st-said'}>{done ? words : `Needs ${lacks.slice(6)}`}</p>}
                  {lineMark(def, at, lines, i) && <p className="st-mark st-said">{lineMark(def, at, lines, i)}</p>}
                </div>
                {/* "Otherwise" stays last; a worked-out value's own is always there. */}
                {line.kind !== 'where' && (isElse(line) || !otherwise(line)) && (
                  <Tools what={`line ${i + 1}`} kind="line" up={up ? () => move(up, line, 'up') : undefined} down={down ? () => move(down, line, 'down') : undefined}
                    onCopy={isElse(line) ? undefined : () => copy(i)} onDel={() => replace(i, null)} />
                )}
              </li>
            )
          })}
        </ol>
      )}
      {worked ? lines[0]?.kind !== 'raw' && (
        <div className="st-add-line">
          <button type="button" className="st-quiet" data-add="" onClick={() => { focusAdded(); onChange(addIf(lines)) }}>+ If</button>
        </div>
      ) : lines[0]?.kind !== 'where' && <div className="st-add-line">
        <Pick label={`+ line in ${into}`} shown={`+ line in ${into}`} add choices={verbs(at, undefined, def)} onPick={n => {
          const made = verbs(at, undefined, def)[n]!.apply()
          // A method refuses before it does anything: a Refuse line joins the top ones. Others go above a closing "End the turn".
          const last = lines.at(-1), closed = last?.kind === 'do' && last.do.do === 'pass'
          const first = made.kind === 'refuse' && at.trigger === 'method' ? lines.findIndex(l => !isRefuse(l)) : -1
          const to = first >= 0 ? first : closed ? lines.length - 1 : lines.length
          onChange([...lines.slice(0, to), made, ...lines.slice(to)])
          focusSoon(() => row(to)?.querySelector(FIELD))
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
  /** With nothing to choose, a link that makes the one thing missing instead of an empty dropdown. */
  link?: string
}

const TYPES: [string, string][] = [['number', 'number'], ['text', 'text'], ['yesno', 'yes/no']]
const NEW_WORDS: Partial<Record<NewThing, string>> = { ruleset: 'New ruleset…', event: 'New event…', player: 'New player property…', game: 'New game property…' }

/** A dropdown of slot options; what it needs and does not have can be made from its end, and is then chosen. */
function Slot<O extends { words: string; group?: string; ast: unknown; make?: (def: Def) => Def }>({ def, label, options, is, shown, onPick, news = [], link }: SlotProps<O>) {
  const choices = options(def)
  const at = choices.findIndex(is)
  // The new thing is the choice that was not there before it was made.
  const done = (next: Def) => {
    const found = options(next).find(o => !choices.some(c => same(c.ast, o.ast)))
    if (found) onPick(found, next)
  }
  const made: New[] = news.map(n => {
    const kind = typeof n === 'string' ? n : n.kind
    const types = kind === 'ruleset' || kind === 'event' ? undefined : typeof n === 'string' ? TYPES : TYPES.slice(0, 1)
    return { words: NEW_WORDS[kind] ?? `New ${link}…`, group: 'New', kind, done, ...(types ? { types } : {}) }
  })
  if (link && !choices.length && made.length) return <Namer className="st-link" label={`${link} name`} onName={name => done(create(def, made[0]!.kind, name, 'number').def)}>+ {link}</Namer>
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
        <div className="st-row st-sentence">
          {!otherwiseLine && <span className="st-word">{line.kind === 'refuse' ? 'Refuse when' : !where ? (isElse(line) ? 'Otherwise if' : 'If') : line.cond.tests.length ? `A ${whereNoun(def, at)} where` : `Any ${whereNoun(def, at)}`}</span>}
          {!otherwiseLine && <Parts def={def} line={line} i={0} parts={lineCond({ def, at }, line, where ? 'the To line' : name)} onEdit={onEdit} />}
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
              <input type="text" className="st-reason" aria-label="Reason the player sees" placeholder="why not, told to the player" value={line.message} onChange={e => onEdit({ ...line, message: e.target.value })} />
            </span>
          ) : line.kind === 'if' && (
            <>
              {then.map((d, i) => {
                const [up, down] = [moveStep(line, i, -1), moveStep(line, i, 1)]
                return (
                  <div className="st-outcome" key={i}>
                    <div className="st-step">
                      <Parts def={def} line={line} i={i} parts={doParts({ def, at, line }, d)} onEdit={onEdit} />
                      <Nested def={def} at={at} d={d} name={name} onChange={(to, next) => onEdit({ ...line, then: then.map((x, n) => (n === i ? to : x)) }, next)} />
                    </div>
                    <Tools what={`step ${i + 1} of ${name}`} gone={`Remove outcome ${i + 1} of ${name}`} kind="outcome"
                      up={up ? () => onEdit(up) : undefined} down={down ? () => onEdit(down) : undefined} onDel={() => onEdit(dropDo(line, i))} />
                  </div>
                )
              })}
              {/* Ending the game always stops, so nothing can follow it. */}
              {then[then.length - 1]?.do !== 'end' && (
                <>
                  <Pick label={`${then.length ? 'then also…' : 'then…'} what happens to ${name}`} shown={then.length ? 'then also…' : 'then…'} add choices={verbs(at, line, def)}
                    onPick={n => { focusAdded(); onEdit(verbs(at, line, def)[n]!.apply(line, then.length)) }} />
                  <label className="st-row st-word st-stop">
                    <input type="checkbox" checked={!!line.stop} onChange={e => onEdit(setStop(line, e.target.checked))} />stop here
                  </label>
                </>
              )}
            </>
          )}
        </div>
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

/** The words and slots of one test or outcome, from the slot table; choosing puts it into the line at `i`. */
export function Parts({ def, line, i, parts, onEdit }: { def: Def; line: Line; i: number; parts: Part[]; onEdit: Edit }) {
  const put = (o: Option, next?: Def) => onEdit(o.apply(line, i), next)
  const drawn = parts.map((p, n) => {
        if (typeof p === 'string') return <span className="st-word" key={n}>{p}</span>
        if (p.hidden) return null
        if ('row' in p) return <span className={p.filter ? 'st-row st-filter' : 'st-row'} key={n}><Parts def={def} line={line} i={i} parts={p.row} onEdit={onEdit} /></span>
        if ('word' in p) return <span className="st-word" key={n}>{p.word}</span>
        switch (p.slot) {
          case 'pick': return <Slot key={n} def={def} label={p.label} options={p.options} is={o => p.is(o.ast, o.words)} shown={p.shown} news={p.news} link={p.link} onPick={put} />
          case 'value': return <Value key={n} slot={p} onPick={put} />
          case 'grid': return <StepGrid key={n} rows={p.rows} cols={p.cols} chosen={p.chosen} piece={p.piece} onTick={o => put(p.tick(o))} />
          case 'button': return <button type="button" key={n} className={p.look === 'del' ? 'st-icon' : 'st-quiet st-join'} {...(p.look === 'del' ? { 'data-del': 'test' } : { 'data-add': '' })} aria-label={p.label}
            onClick={() => { if (p.look === 'add') focusAdded(true); put(p.option) }}>{p.text}</button>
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
      <Pick label={slot.label} choices={[{ words: numeric ? 'typed number' : 'typed text' }, ...rights]} at={open ? 0 : found < 0 ? -1 : found + 1} shown={shown}
        onPick={n => { setTyping(n === 0); if (n > 0) onPick(rights[n - 1]!) }} />
      {open && (numeric
        ? <NumberInput label={`${slot.label} number`} autoFocus={typing} value={own ? (given as number) : null} onCommit={n => onPick(slot.type(n))} />
        : <input type="text" aria-label={`${slot.label} text`} autoFocus={typing} autoComplete="off" value={own ? (given as string) : ''} onChange={e => onPick(slot.type(e.target.value))} />)}
    </>
  )
}
