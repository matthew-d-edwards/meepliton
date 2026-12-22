// "Rule text": the raw text of rules (Fine-tune) is out of the way until the designer asks for it, in the bar's More menu. Kept on this device.
import { useSyncExternalStore } from 'react'

const KEY = 'workshop.ruleText'
const listeners = new Set<() => void>()
const read = (): boolean => { try { return window.localStorage.getItem(KEY) === '1' } catch { return false } }
let on = read()

export function setRuleText(v: boolean): void {
  on = v
  try { window.localStorage.setItem(KEY, v ? '1' : '0') } catch { /* private mode: it lasts for this visit */ }
  listeners.forEach(l => l())
}
export const useRuleText = (): boolean => useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb) } }, () => on, () => on)
