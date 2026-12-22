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
import { CanEntry, ObjKind, canDoOf, missingVerbs, objectsOf } from '../sentence/objectMenu'
import { addCmd } from '../palette/items'

/** A command that leaves the thing it was started from selected: nothing jumps, the new line opens in the list. */
export const stay = (cmd: C.Cmd): C.Cmd => d => { const r = cmd(d); return r ? { ...r, select: undefined, focus: undefined } : null }

/** Make a move from one entry of "what players can do": a verb block, or a ready-made step. */
export function runCan(ws: WorkshopCtx, e: CanEntry, stage: string | undefined, keep: boolean): void {
  if (e.adds) ws.commit(addsLabel(e.adds), stay(addCmd(e.adds)))
  else if (e.verb) { const { kind, set } = e.verb; commitBlock(ws, `Add ${e.label}`, d => addBlock(d, kind, { ...set, ...(stage ? { stage } : {}) })) }
  else if (e.step) { const step = e.step; const make: C.Cmd = d => C.addMoveWith(d, step, stage); ws.commit(`Add ${e.label}`, keep ? stay(make) : make) }
}

const THINGS: ObjKind[] = ['piece', 'place', 'board', 'die', 'value']

/** The things of the game that have something players can do, each a row that opens onto its verbs; "Something else" is a blank move. */
export function addMoveNodes(def: Parameters<typeof canDoOf>[0]): PickNode<CanEntry | null>[] {
  const out: PickNode<CanEntry | null>[] = []
  const seen: string[] = []
  const env = baseEnv(def)
  for (const o of objectsOf(env).filter(x => THINGS.includes(x.kind))) {
    const verbs = canDoOf(def, o)
    seen.push(...verbs.map(v => v.label))
    if (verbs.length > 0) out.push({ id: `${o.kind}:${o.id}`, label: o.label, value: null, children: verbs.map(v => ({ id: `${o.kind}:${o.id}:${v.id}`, label: v.label, value: v })) })
  }
  // A verb the game has nothing for yet stays findable: greyed, with what it needs; picking it adds that.
  for (const g of missingVerbs(env, seen)) out.push({ id: g.id, label: g.label, ghost: true, role: 'make', adds: g.adds, value: null })
  out.push({ id: 'blank', label: 'Something else\u2026', value: null })
  return out
}

/** What adding a missing thing is called in the history. */
export const addsLabel = (adds: string): string => `Add ${adds === 'dice' ? 'a die' : `a ${adds}`}`

/** One pick of the "What can players do?" list: a move is made, or a missing thing is added and the list opens again on its verb. */
export function pickMove(ws: WorkshopCtx, n: PickNode<CanEntry | null>, stage: string | undefined, close: () => void, again: (word: string) => void): void {
  if (n.ghost) {
    if (n.adds) { ws.commit(addsLabel(n.adds), stay(addCmd(n.adds))); again(n.label.split(' \u2014 ')[0].split(' or ')[0]) }
    return
  }
  close()
  if (n.value) runCan(ws, n.value, stage, false)
  else ws.commit('Add a move', d => C.addAction(d, stage))
}

/** The Rules page's "Add move": a button that opens the Picker, then makes the move and opens it. */
export function AddMove({ stage, label = 'Add move', className = 'dz-quiet' }: { stage?: string; label?: string; className?: string }): ReactNode {
  const ws = useWorkshop()
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const [start, setStart] = useState('')
  const nodes = useMemo(() => addMoveNodes(ws.def), [ws.def])
  return (
    <>
      <button type="button" className={className} aria-haspopup="listbox" aria-expanded={at !== null} onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setStart(''); setAt({ x: r.left, y: r.bottom + 4 }) }}>{label}</button>
      {at && (
        <Picker key={start} title="What can players do?" nodes={nodes} at={at} startQuery={start} onClose={() => setAt(null)}
          onPick={n => pickMove(ws, n, stage, () => setAt(null), w => setStart(w))} />
      )}
    </>
  )
}
