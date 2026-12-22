// Opens the end-of-round question (AfterAll.tsx) from anywhere: a menu entry, a to-do's fix.
export type AfterAllMode = 'deal' | 'todo' | 'wins' | 'fill' | 'hands'
export const AFTER_ALL_OPEN = 'dz-open-after-all'
export function openAfterAll(mode: AfterAllMode, place?: string, why?: string): void {
  window.dispatchEvent(new CustomEvent<{ mode: AfterAllMode; place?: string; why?: string }>(AFTER_ALL_OPEN, { detail: { mode, place, why } }))
}
