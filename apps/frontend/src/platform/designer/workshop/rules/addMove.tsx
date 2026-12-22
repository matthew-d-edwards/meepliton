// "Add move" starts from the Picker, like a thing's "Players can… +": the things of the game with what players can do with each.
// One place makes a move from an entry (`runCan`), for the thing's list and for the Rules page alike.
import { ReactNode, useMemo, useState } from 'react'
import { addBlock } from '../blocks/blockModel'
import { commitBlock } from '../blocks/commitBlock'
import * as C from '../commands'
import { WorkshopCtx, useWorkshop } from '../ctx'
import { Picker } from '../Picker'
import type { PickNode } from '../pickerModel'
import { baseEnv } from '../sentence/env'
import { CanEntry, ObjKind, canDoOf, objectsOf } from '../sentence/objectMenu'

/** A command that leaves the thing it was started from selected: nothing jumps, the new line opens in the list. */
export const stay = (cmd: C.Cmd): C.Cmd => d => { const r = cmd(d); return r ? { ...r, select: undefined, focus: undefined } : null }

/** Make a move from one entry of "what players can do": a verb block, or a ready-made step. */
export function runCan(ws: WorkshopCtx, e: CanEntry, stage: string | undefined, keep: boolean): void {
  if (e.verb) { const { kind, set } = e.verb; commitBlock(ws, `Add ${e.label}`, d => addBlock(d, kind, { ...set, ...(stage ? { stage } : {}) })) }
  else if (e.step) { const step = e.step; const make: C.Cmd = d => C.addMoveWith(d, step, stage); ws.commit(`Add ${e.label}`, keep ? stay(make) : make) }
}

const THINGS: ObjKind[] = ['piece', 'place', 'board', 'die', 'value']

/** The things of the game that have something players can do, each a row that opens onto its verbs; "Something else" is a blank move. */
export function addMoveNodes(def: Parameters<typeof canDoOf>[0]): PickNode<CanEntry | null>[] {
  const out: PickNode<CanEntry | null>[] = []
  for (const o of objectsOf(baseEnv(def)).filter(x => THINGS.includes(x.kind))) {
    const verbs = canDoOf(def, o)
    if (verbs.length > 0) out.push({ id: `${o.kind}:${o.id}`, label: o.label, value: null, children: verbs.map(v => ({ id: `${o.kind}:${o.id}:${v.id}`, label: v.label, value: v })) })
  }
  out.push({ id: 'blank', label: 'Something else\u2026', value: null })
  return out
}

/** The Rules page's "Add move": a button that opens the Picker, then makes the move and opens it. */
export function AddMove({ stage, label = 'Add move', className = 'dz-quiet' }: { stage?: string; label?: string; className?: string }): ReactNode {
  const ws = useWorkshop()
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const nodes = useMemo(() => addMoveNodes(ws.def), [ws.def])
  return (
    <>
      <button type="button" className={className} aria-haspopup="listbox" aria-expanded={at !== null} onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setAt({ x: r.left, y: r.bottom + 4 }) }}>{label}</button>
      {at && (
        <Picker title="What can players do?" nodes={nodes} at={at} onClose={() => setAt(null)}
          onPick={n => { setAt(null); if (n.value) runCan(ws, n.value, stage, false); else ws.commit('Add a move', d => C.addAction(d, stage)) }} />
      )}
    </>
  )
}
