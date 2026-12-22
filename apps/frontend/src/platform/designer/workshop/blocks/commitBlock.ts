// Adding a block when the game's start steps are written as text: the text is read into steps (by the server's parser, as placing a
// piece does), the block is added to them, and it is one undo step. Where the text cannot be read, nothing changes and the designer is told.
import type { WorkshopCtx } from '../ctx'
import { setupSteps } from '../boardEdit/placing'
import { isSetupTextError, type ModelResult } from './blockModel'
import type { GameDefinition } from '../../../../engine/types'

export const UNREADABLE_SETUP = 'The start steps are written so a block cannot add to them. Change them in Rules.'

export function commitBlock(ws: Pick<WorkshopCtx, 'commit' | 'announce' | 'def'>, label: string, fn: (d: GameDefinition) => ModelResult, coalesce?: string): boolean {
  let needText = false
  const ok = ws.commit(label, d => {
    const r = fn(d)
    if ('error' in r) { if (isSetupTextError(r)) needText = true; else ws.announce(r.error); return null }
    return { def: r.def, message: r.message }
  }, coalesce)
  if (!needText || typeof ws.def.setup !== 'string') return ok
  const text = ws.def.setup
  void setupSteps(text).then(steps => {
    if (steps === null) { ws.announce(UNREADABLE_SETUP); return }
    ws.commit(label, d => {
      if (d.setup !== text) return null
      const r = fn({ ...d, setup: steps })
      if ('error' in r) { ws.announce(r.error); return null }
      return { def: r.def, message: r.message }
    })
  }, () => ws.announce(UNREADABLE_SETUP))
  return true
}
