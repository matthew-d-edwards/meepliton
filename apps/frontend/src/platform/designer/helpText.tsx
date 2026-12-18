import { ReactNode, useId } from 'react'

/**
 * Long help that is in the page for a screen reader and a keyboard user, not only on hover. Give the control `aria-describedby={id}`
 * (and keep `title` for the mouse); render `node` next to it.
 */
export function useHelp(text: string | undefined): { id: string | undefined; node: ReactNode } {
  const id = useId()
  return text ? { id, node: <span id={id} className="sr-only">{text}</span> } : { id: undefined, node: null }
}
