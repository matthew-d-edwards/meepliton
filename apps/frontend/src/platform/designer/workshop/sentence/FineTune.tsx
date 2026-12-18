// "Fine-tune": the one way into the text of a card, at the foot of it. Inside the fold the old form shows every field, each rule or step list as text
// with the block editor one toggle away. A card that holds several sentence rows has exactly one of these, so the rows themselves carry no button.
import { ReactNode, createContext, useContext } from 'react'
import { useDesigner } from '../../context'

/** True inside a card that has its own Fine-tune fold: its sentence rows then show no fold of their own. */
const ScopeContext = createContext(false)

export function FineScope({ children }: { children: ReactNode }) {
  return <ScopeContext.Provider value>{children}</ScopeContext.Provider>
}

export const useFineScope = (): boolean => useContext(ScopeContext)

/** The fold at the foot of a card. Closed unless the card has something the sentences cannot show. `focusPath` is the text that opens first. */
export function FineTune({ open, focusPath, children }: { open?: boolean; focusPath?: string; children: ReactNode }) {
  const { expanded, setExpanded } = useDesigner()
  return (
    <details className="dz-ru-fine" open={open}
      onToggle={e => {
        if (!focusPath) return
        if (e.currentTarget.open) setExpanded(focusPath)
        else if (expanded === focusPath) setExpanded(null)
      }}>
      <summary>Fine-tune</summary>
      <div className="dz-ru-fine-body">{children}</div>
    </details>
  )
}
