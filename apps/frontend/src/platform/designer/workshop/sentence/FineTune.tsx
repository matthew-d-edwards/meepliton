// "Fine-tune": the one way into the text of a card, at the foot of it. Inside the fold the old form shows every field, each rule or step list as text
// with the block editor one toggle away. A card that holds several sentence rows has exactly one of these, so the rows themselves carry no button.
import { ReactNode, createContext, useContext, useState } from 'react'
import { useDesigner } from '../../context'
import { useRuleText } from '../advanced'

/** True inside a card that has its own Fine-tune fold: its sentence rows then show no fold of their own. */
const ScopeContext = createContext(false)

export function FineScope({ children }: { children: ReactNode }) {
  return <ScopeContext.Provider value>{children}</ScopeContext.Provider>
}

export const useFineScope = (): boolean => useContext(ScopeContext)

/** The fold at the foot of a card. Closed unless the card has something the sentences cannot show. `focusPath` is the text that opens first. */
export function FineTune({ open, focusPath, children }: { open?: boolean; focusPath?: string; children: ReactNode }) {
  const { expanded, setExpanded } = useDesigner()
  // The fold's fields exist only while it is open: closed, they would repeat the ids of the sentence editors above it.
  const [shown, setShown] = useState(open === true)
  const text = useRuleText()
  // Out of the way unless the card needs it (a rule the sentences cannot show) or the designer asked for rule text.
  if (!text && open !== true) return null
  return (
    <details className="dz-ru-fine" open={open}
      onToggle={e => {
        setShown(e.currentTarget.open)
        if (!focusPath) return
        if (e.currentTarget.open) setExpanded(focusPath)
        else if (expanded === focusPath) setExpanded(null)
      }}>
      <summary>Rule text</summary>
      <div className="dz-ru-fine-body">{(shown || open === true) && children}</div>
    </details>
  )
}
