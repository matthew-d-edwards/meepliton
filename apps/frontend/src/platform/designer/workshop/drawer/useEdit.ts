// How the drawer changes the game: always through the Workshop's one door, so every change is one undo step and the selection stays put.
import { useMemo } from 'react'
import type { GameDefinition } from '../../../../engine/types'
import type { Cmd } from '../commands'
import { useWorkshop } from '../ctx'

export interface Edit {
  /** Change the definition and say so; nothing is selected or focused afterwards. */
  set: (label: string, fn: (d: GameDefinition) => GameDefinition) => void
  /** Run a command as it is (a new rule is selected and opened). */
  run: (label: string, cmd: Cmd) => void
  /** Run a command but keep the selection where it is. */
  quiet: (label: string, cmd: Cmd) => void
}

export function useEdit(): Edit {
  const ws = useWorkshop()
  const { commit } = ws
  return useMemo<Edit>(() => ({
    set: (label, fn) => { commit(label, d => { const n = fn(d); return n === d ? null : { def: n, message: `${label}.` } }) },
    run: (label, cmd) => { commit(label, cmd) },
    quiet: (label, cmd) => { commit(label, d => { const r = cmd(d); return r ? { def: r.def, message: r.message } : null }) },
  }), [commit])
}
