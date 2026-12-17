import { ReactNode, useId, useState } from 'react'

/** A heading with a body that opens and closes. Leave `open` out and it looks after itself; give it `open` and `onToggle` to open it from outside. */
export function Fold({ title, count, defaultOpen = true, open: forced, onToggle, children }: { title: string; count?: number; defaultOpen?: boolean; open?: boolean; onToggle?: (open: boolean) => void; children: ReactNode }) {
  const [own, setOwn] = useState(defaultOpen)
  const open = forced ?? own
  const id = useId()
  return (
    <section className="dz-fold">
      <h3 className="dz-fold-title">
        <button type="button" className="dz-fold-toggle" aria-expanded={open} aria-controls={id} onClick={() => { setOwn(!open); onToggle?.(!open) }}>
          <span aria-hidden="true">{open ? '\u25BE' : '\u25B8'}</span> {title}{count !== undefined ? ` (${count})` : ''}
        </button>
      </h3>
      {open && <div id={id} className="dz-fold-body">{children}</div>}
    </section>
  )
}
