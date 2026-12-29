// Where the keyboard goes when a control makes, takes away or opens something, and the way to Studio's one spoken line.
import { createContext } from 'react'

/** Says a few words in Studio's live region. */
export const Announce = createContext<(words: string) => void>(() => undefined)

export const FIELD = 'input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), summary'
const all = (root: Element, what = FIELD) => [...root.querySelectorAll<HTMLElement>(what)]

let next: ReturnType<typeof setTimeout> | undefined
/** After the next render, focuses what `find` gives, unless the player has gone somewhere else. The last call wins. */
export function focusSoon(find: () => Element | null | undefined) {
  const from = document.activeElement
  clearTimeout(next)
  next = setTimeout(() => {
    const now = document.activeElement
    if (!now || now === from || now === document.body) (find() as HTMLElement | null | undefined)?.focus()
  })
}

/** Call before adding something: focus goes to the first control that was not there; `open`: its list is shown, where the browser can. */
export function focusAdded(open = false) {
  // A button only disabled (Undo) is not new. A condition's new empty dropdown may reuse another's element.
  const what = open ? 'select[data-missing], select.st-slot-add' : FIELD
  const had = new Set(all(document.body, open ? what : 'input, select, textarea, button, summary'))
  focusSoon(() => {
    const added = all(document.body, what).find(e => !had.has(e))
    if (open && added) setTimeout(() => { try { (added as HTMLSelectElement).showPicker() } catch { /* it stays shut */ } })
    return added
  })
}

/** For every press on the page. One on a delete button (`data-del`) leaves focus on the next delete button of its list (`data-list`), else the list's add control (the last `data-add` in it); a
 *  deleted object leaves it on the object now shown. */
export function focusRemoved(target: EventTarget) {
  const button = (target as Element).closest('[data-del]')
  if (!button) return
  const list = button.closest('[data-list]')
  const dels = () => all(list!, `[data-del="${button.getAttribute('data-del')}"]`)
  const [at, count] = list ? [dels().indexOf(button as HTMLElement), dels().length] : [0, 0]
  focusSoon(() => {
    if (!list) {
      // Narrow screens do not show the list of objects: the shown object's title stands in for it.
      const shown = document.querySelector('.st-obj[aria-current]')
      return button.isConnected ? null : shown?.checkVisibility?.() === false ? document.querySelector('.st-head .st-title') : shown
    }
    const left = dels()
    return left.length >= count ? null : (left[at] ?? all(list, '[data-add]').at(-1) ?? all(list)[0])
  })
}
