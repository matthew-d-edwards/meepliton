// A dropdown whose choice takes effect when it is meant: arrow keys and typing on a closed list only look through it, and
// Enter (or leaving the list) takes what is shown. A choice made with the pointer or in the open list applies at once.
import { forwardRef, useRef, useState, type SelectHTMLAttributes } from 'react'

type Props = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & {
  value: string
  onPick: (value: string) => void
  /** False for a choice that must be asked for: it is dropped, not taken, when the list is left. */
  keeps?: (value: string) => boolean
}

export const HeldSelect = forwardRef<HTMLSelectElement, Props>(function HeldSelect({ value, onPick, keeps = () => true, children, ...rest }, ref) {
  const [held, setHeld] = useState<string | null>(null)
  const browsing = useRef(false)
  const take = (v: string) => { setHeld(null); if (v !== value) onPick(v) }
  return (
    <select {...rest} ref={ref} value={held ?? value}
      onPointerDown={() => { browsing.current = false }}
      onKeyDown={e => {
        if (held !== null && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); e.stopPropagation() }
        if (e.key === 'Escape') setHeld(null)
        else if (e.key === 'Enter' && held !== null) take(held)
        // The keys that change a closed list's value. Space and Alt+arrow open it, and a choice made there is meant.
        browsing.current = !e.altKey && !e.ctrlKey && !e.metaKey && (/^(Arrow|Home$|End$|Page)/.test(e.key) || (e.key.length === 1 && e.key !== ' '))
      }}
      onBlur={() => { if (held !== null && keeps(held)) take(held); else setHeld(null) }}
      onChange={e => { if (browsing.current) setHeld(e.target.value); else take(e.target.value); browsing.current = false }}>
      {children}
    </select>
  )
})
