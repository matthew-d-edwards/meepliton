import { radioArrows, useRadioStops } from './radioGroup'

// The ticked lines under a question: everything Yes will write, said before it is written.
// A plain tick, not a ticked box: these lines cannot be unticked.
export function Also({ lines }: { lines: string[] }) {
  return lines.length === 0 ? null : <ul className="dz-mp-also" aria-label="Also">{lines.map(x => <li key={x}><span aria-hidden="true">{'\u2713'} </span>{x}</li>)}</ul>
}

/** Two or three answers side by side, one of them chosen. */
export function Choice<T extends string | boolean>({ label, said, value, options, onChange }: { label: string; said?: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const ref = useRadioStops<HTMLSpanElement>()
  return (
    <span ref={ref} role="radiogroup" aria-label={said ?? label} className={options.some(([, words]) => words.length > 30) ? 'dz-mp-seg dz-mp-stack' : 'dz-mp-seg'} onKeyDown={radioArrows}>
      <span aria-hidden="true">{said ?? label}</span>
      {options.map(([v, words]) => <button key={words} type="button" role="radio" aria-checked={value === v} className="dz-quiet" onClick={() => onChange(v)}>{words}</button>)}
    </span>
  )
}
