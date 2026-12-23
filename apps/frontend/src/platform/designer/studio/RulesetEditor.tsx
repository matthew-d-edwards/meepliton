// A ruleset as a flat list of lines. Each line is its sentence, built from dropdown slots. Lines are changed only through the
// slot options of `model/reach.ts` and the edits of `model/lineEdits.ts`.
import { litOf, pathOf, same, type Expr } from './model/ast'
import { dropDo, dropTest, moveLine, setJoin, setStop, unrefuse } from './model/lineEdits'
import type { Cmp, Do, Line, Test } from './model/lines'
import type { Def } from './model/objects'
import {
  conditionLefts, endWinners, entryFor, exitsFor, forEachSets, literal, moveCount, moveWhats, moveWheres, operatorsFor, refuseWith,
  rightsFor, runTargets, setHows, setTargets, shufflePlaces, type At, type Entry,
} from './model/reach'
import { lineWords, say, sayOne } from './model/words'
import { NumberInput, Pick, type Choice } from './Pick'

type Edit = (line: Line | null) => void

interface Props { def: Def; at: At; lines: Line[]; onChange: (lines: Line[]) => void; label: string }

export function RulesetEditor({ def, at, lines, onChange, label }: Props) {
  const replace = (i: number, line: Line | null) => onChange(line ? lines.map((l, n) => (n === i ? line : l)) : lines.filter((_, n) => n !== i))
  return (
    <div className="st-ruleset" role="group" aria-label={label}>
      {lines.length > 0 && (
        <ol className="st-lines">
          {lines.map((line, i) => {
            const words = lineWords(def, line, at)
            const up = moveLine(lines, i, -1)
            const down = moveLine(lines, i, 1)
            return (
              <li key={i} className="st-line" data-words={words}>
                <span className="st-line-no" aria-hidden="true">{i + 1}</span>
                <div className="st-line-body" role="group" aria-label={`Line ${i + 1}: ${words}`}>
                  <LineView def={def} at={at} line={line} lines={lines} index={i} onEdit={l => replace(i, l)} />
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
      <AddLine def={def} at={at} onAdd={line => onChange([...lines, line])} />
    </div>
  )
}

/** "What happens": every kind of outcome, grouped. `i` past the end of the line's outcomes adds one. */
function outcomes(def: Def, at: At, line: Line | undefined, i: number): (Choice & { make: () => Line })[] {
  const group = (name: string, options: { words: string; apply: (l?: Line, i?: number) => Line }[]) =>
    options.map(o => ({ words: o.words, group: name, make: () => o.apply(line, i) }))
  return [
    ...group('Set', setTargets(def, at)),
    ...group('Move', moveWhats(def, at)),
    ...group('Shuffle', shufflePlaces(def, at)),
    ...group('Run', runTargets(def, at)),
    ...group('End the game, winner', endWinners(def, at, line)),
  ]
}

function Outcomes({ label, def, at, line, i, onEdit }: { label: string; def: Def; at: At; line?: Line; i: number; onEdit: (l: Line) => void }) {
  const all = outcomes(def, at, line, i)
  return <Pick label={label} choices={all} onPick={n => onEdit(all[n]!.make())} />
}

function AddLine({ def, at, onAdd }: { def: Def; at: At; onAdd: (line: Line) => void }) {
  const lefts = conditionLefts(def, at)
  const sets = at.loop ? [] : forEachSets(def, at)
  return (
    <div className="st-add-line">
      <Pick label="+ If" choices={lefts} onPick={n => onAdd(lefts[n]!.apply())} />
      <Outcomes label="+ Do" def={def} at={at} i={0} onEdit={onAdd} />
      {sets.length > 0 && <Pick label="+ For each" choices={sets} onPick={n => onAdd(sets[n]!.apply())} />}
    </div>
  )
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
    case 'each': {
      const sets = forEachSets(def, at)
      return (
        <>
          <span className="st-row">
            <span className="st-word">For each</span>
            <Pick label="Each" choices={sets} at={sets.findIndex(s => same(s.ast, line.each))} shown={sayOne(def, line.each, at)} onPick={n => onEdit(sets[n]!.apply(line))} />
          </span>
          <RulesetEditor def={def} at={{ ...at, loop: line.each }} lines={line.lines} label={`For each ${sayOne(def, line.each, at)}`} onChange={inner => onEdit({ ...line, lines: inner })} />
        </>
      )
    }
    case 'do':
      return (
        <span className="st-row">
          <DoSlots def={def} at={at} line={line} d={line.do} i={0} onEdit={onEdit} />
          <AddIf def={def} at={at} line={line} onEdit={onEdit} />
        </span>
      )
    default: {
      const exits = exitsFor(at, { lines, index })
      const exit = line.kind === 'refuse' ? 'refuse' : line.stop ? 'stop' : ''
      const choices: { words: string; key: string; make: () => Line }[] = [
        { words: 'carry on', key: '', make: () => (line.kind === 'refuse' ? unrefuse(line) : setStop(line, false)) },
        ...exits.map(o => ({ words: o.words, key: o.ast, make: () => o.apply(line) })),
        ...(line.kind === 'refuse' ? [{ words: 'Refuse', key: 'refuse', make: () => line }] : []),
      ]
      const then = line.kind === 'if' ? line.then : []
      const tests = line.cond.tests.length
      const joins = tests > 1 ? [line.cond.join] : (['and', 'or'] as const)
      return (
        <>
          <span className="st-row">
            <span className="st-word">If</span>
            {line.cond.tests.map((t, i) => (
              <span className="st-row st-test" key={i}>
                {i > 0 && (
                  <Pick label="And or" choices={[{ words: 'and' }, { words: 'or' }]} at={line.cond.join === 'and' ? 0 : 1} onPick={n => onEdit(setJoin(line, n === 0 ? 'and' : 'or'))} />
                )}
                <TestSlots def={def} at={at} line={line} t={t} i={i} onEdit={onEdit} />
                {(tests > 1 || then.length > 0) && <button type="button" className="st-icon" aria-label={tests > 1 ? `Remove test ${i + 1}` : 'Remove If'} onClick={() => onEdit(dropTest(line, i))}>×</button>}
              </span>
            ))}
            <Pick label="+ test" choices={joins.map(join => ({ words: `${join}…` }))}
              onPick={n => {
                // A new test starts from what the last one is about.
                const lefts = conditionLefts(def, at)
                const from = lefts[leftIndex(lefts, line.cond.tests[tests - 1]!)] ?? lefts[0]!
                onEdit(setJoin(from.apply(line, tests), joins[n]!))
              }} />
          </span>
          <span className="st-row st-then">
            <span className="st-word" aria-hidden="true">→</span>
            {then.map((d, i) => (
              <span className="st-row st-outcome" key={i}>
                <DoSlots def={def} at={at} line={line} d={d} i={i} onEdit={onEdit} />
                {then.length > 1 && <button type="button" className="st-icon" aria-label={`Remove outcome ${i + 1}`} onClick={() => onEdit(dropDo(line, i))}>×</button>}
              </span>
            ))}
            {line.kind === 'if' && <Outcomes label={then.length ? 'also…' : 'then…'} def={def} at={at} line={line} i={then.length} onEdit={onEdit} />}
            {choices.length > 1 && <Pick label="Then" choices={choices} at={choices.findIndex(c => c.key === exit)} onPick={n => onEdit(choices[n]!.make())} />}
            {line.kind === 'refuse' && <input type="text" className="st-reason" aria-label="Reason the player sees" placeholder="Reason" value={line.message} onChange={e => onEdit(refuseWith(e.target.value).apply(line))} />}
          </span>
        </>
      )
    }
  }
}

function AddIf({ def, at, line, onEdit }: { def: Def; at: At; line: Line; onEdit: Edit }) {
  const lefts = conditionLefts(def, at)
  return <Pick label="+ If" choices={lefts} onPick={n => onEdit(lefts[n]!.apply(line))} />
}

/** Which "what is tested" choice a test came from. */
const leftIndex = (lefts: { ast: Test }[], t: Test): number => lefts.findIndex(({ ast: a }) => {
  if (t.t === 'cmp') return a.t === 'cmp' && same(a.left, t.left)
  if (t.t === 'oneOf') return a.t === 'cmp' && same(a.left, t.value)
  if (t.t === 'any') return a.t === 'any' && a.not === t.not && same(a.set, t.set)
  return a.t === 'count' && same(a.set, t.set)
})

interface TestProps { def: Def; at: At; line: Line; t: Test; i: number; onEdit: Edit }

function TestSlots({ def, at, line, t, i, onEdit }: TestProps) {
  const lefts = conditionLefts(def, at)
  const current = leftIndex(lefts, t)
  const left = <Pick label="What is tested" choices={lefts} at={current} shown={t.t === 'cmp' ? say(def, t.left, at) : 'Advanced'} onPick={n => onEdit(lefts[n]!.apply(line, i))} />
  if (t.t === 'any' || t.t === 'count') {
    const inner: At = { ...at, within: t.set }
    const first = t.where.tests[0]!
    return (
      <>
        {left}
        <span className="st-word">where</span>
        <TestSlots def={def} at={inner} line={line} t={first} i={i} onEdit={onEdit} />
        {t.where.tests.length > 1 && <span className="st-word">{`${t.where.join} more (Advanced)`}</span>}
        {t.t === 'count' && <Compare def={def} at={at} line={line} i={i} onEdit={onEdit} entry={entryFor(def, at, { op: 'call', fn: 'count', args: [t.set] })} op={t.op} right={t.right} />}
      </>
    )
  }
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

/** The right side of a test or the value of a Set: a typed-in number or text, a value of a list, or something in reach. */
function Value({ def, at, line, i, entry, value, into, onEdit }: { def: Def; at: At; line: Line; i: number; entry: Entry; value: Expr; into: 'test' | 'set'; onEdit: Edit }) {
  const typed = entry.type === 'number' ? { words: 'a number…', start: 0 } : entry.type === 'text' ? { words: 'some text…', start: '' } : null
  const rights = rightsFor(def, at, entry, into)
  const choices = [...(typed ? [{ words: typed.words, make: () => literal(at, typed.start, into).apply(line, i) }] : []), ...rights.map(o => ({ words: o.words, make: () => o.apply(line, i) }))]
  const given = litOf(value)
  const isTyped = typed !== null && typeof given === typeof typed.start
  const found = isTyped ? 0 : rights.findIndex(o => same(o.ast, value)) + (typed ? 1 : 0)
  return (
    <>
      <Pick label="Value" choices={choices} at={isTyped || found >= (typed ? 1 : 0) ? found : -1} shown={say(def, value, at)} onPick={n => onEdit(choices[n]!.make())} />
      {isTyped && typeof given === 'number' && <NumberInput label="Number" value={given} onCommit={n => onEdit(literal(at, n, into).apply(line, i))} />}
      {isTyped && typeof given === 'string' && <input type="text" className="st-reason" aria-label="Text" value={given} onChange={e => onEdit(literal(at, e.target.value, into).apply(line, i))} />}
    </>
  )
}

function DoSlots({ def, at, line, d, i, onEdit }: { def: Def; at: At; line: Line; d: Do; i: number; onEdit: Edit }) {
  switch (d.do) {
    case 'set': {
      const targets = setTargets(def, at)
      const entry = entryFor(def, at, d.target)
      const current = pathOf(d.target)?.join('.') === 'current'
      const hows = setHows(entry)
      const target = <Pick label="What changes" choices={targets} at={targets.findIndex(o => same(o.entry.path, d.target))} shown={say(def, d.target, at)} onPick={n => onEdit(targets[n]!.apply(line, i))} />
      if (current) {
        const choices = [...hows, ...rightsFor(def, at, entry, 'set')]
        return (
          <>
            <span className="st-word">Set</span>{target}<span className="st-word">to</span>
            <Pick label="Value" choices={choices} at={choices.findIndex(o => same(o.ast, d.value))} shown={say(def, d.value, at)} onPick={n => onEdit(choices[n]!.apply(line, i))} />
          </>
        )
      }
      const verbs = hows.map(h => ({ words: h.ast === 'to' ? 'Set' : h.ast === 'add' ? 'Add' : 'Subtract' }))
      const verb = <Pick label="How it changes" choices={verbs} at={hows.findIndex(h => h.ast === d.how)} onPick={n => onEdit(hows[n]!.apply(line, i))} />
      const value = <Value def={def} at={at} line={line} i={i} entry={entry} value={d.value} into="set" onEdit={onEdit} />
      return d.how === 'to'
        ? <>{verb}{target}<span className="st-word">to</span>{value}</>
        : <>{verb}{value}<span className="st-word">{d.how === 'add' ? 'to' : 'from'}</span>{target}</>
    }
    case 'move': {
      const whats = moveWhats(def, at)
      const wheres = moveWheres(def, at)
      const what = whats.findIndex(o => o.ast.do === 'move' && same(o.ast.what, d.what) && (o.ast.top !== undefined) === (d.top !== undefined))
      const where = wheres.findIndex(o => same(o.ast, d.to) && o.words.startsWith('the bottom of ') === !!d.bottom)
      return (
        <>
          <span className="st-word">Move</span>
          <Pick label="What moves" choices={whats} at={what} shown={say(def, d.what, at)} onPick={n => onEdit(whats[n]!.apply(line, i))} />
          {typeof d.top === 'number' && <><span className="st-word">×</span><NumberInput label="How many" min={1} value={d.top} onCommit={n => onEdit(moveCount(n).apply(line, i))} /></>}
          <span className="st-word">to</span>
          <Pick label="Where it goes" choices={wheres} at={where} shown={say(def, d.to, at)} onPick={n => onEdit(wheres[n]!.apply(line, i))} />
        </>
      )
    }
    case 'shuffle': {
      const places = shufflePlaces(def, at)
      return <><span className="st-word">Shuffle</span><Pick label="Place" choices={places} at={places.findIndex(o => same(o.ast, d))} onPick={n => onEdit(places[n]!.apply(line, i))} /></>
    }
    case 'run': {
      const runs = runTargets(def, at)
      return <><span className="st-word">Run</span><Pick label="Ruleset" choices={runs} at={runs.findIndex(o => same(o.ast, d))} shown={d.ruleset} onPick={n => onEdit(runs[n]!.apply(line, i))} /></>
    }
    case 'end': {
      const winners = endWinners(def, at, line)
      return <><span className="st-word">End the game, winner</span><Pick label="Winner" choices={winners} at={winners.findIndex(o => same(o.ast, d))} shown="players who match" onPick={n => onEdit(winners[n]!.apply(line, i))} /></>
    }
  }
}
