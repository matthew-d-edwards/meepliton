// The ticked lines under a question: everything Yes will write, said before it is written.
export function Also({ lines }: { lines: string[] }) {
  return lines.length === 0 ? null : <ul className="dz-mp-also" aria-label="Also">{lines.map(x => <li key={x}><span aria-hidden="true">{'\u2611'} </span>{x}</li>)}</ul>
}

/** Two or three answers side by side, one of them chosen. */
export function Choice<T extends string | boolean>({ label, said, value, options, onChange }: { label: string; said?: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <span role="radiogroup" aria-label={label} className="dz-mp-seg">
      <span>{said ?? label}</span>
      {options.map(([v, words]) => <button key={words} type="button" role="radio" aria-checked={value === v} className="dz-quiet" onClick={() => onChange(v)}>{words}</button>)}
    </span>
  )
}
