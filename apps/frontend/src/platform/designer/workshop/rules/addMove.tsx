// "Add move" starts from the Picker, like a thing's "Players can… +": the things of the game with what players can do with each.
// One place makes a move from an entry (`runCan`), for the thing's list and for the Rules page alike.
import { ReactNode, useEffect, useMemo, useState } from 'react'
import { addBlock } from '../blocks/blockModel'
import { commitBlock } from '../blocks/commitBlock'
import * as C from '../commands'
import { WorkshopCtx, useWorkshop } from '../ctx'
import { Picker } from '../Picker'
import type { PickNode } from '../pickerModel'
import { baseEnv } from '../sentence/env'
import { CanEntry, ObjKind, canDoOf, missingVerbs, objectsOf } from '../sentence/objectMenu'
import { openOffer } from '../offerOpen'
import { type AddWhere, addCmd, addItem } from '../palette/items'
import { dealAtStart } from '../drawer/startWith'
import { doneAdded, doneStep, ensureDone, withAlso } from '../done'
import { ref } from '../sentence/ast'
import { appendAfter } from '../flow/flowModel'
import { uniqueId } from '../../fields'
import { movesTurn } from '../blocks/mech/turns'
import type { GameDefinition, RuleDef } from '../../../../engine/types'
import type { MenuEntry } from '../menus'

/** A command that leaves the thing it was started from selected: nothing jumps, the new line opens in the list. */
export const stay = (cmd: C.Cmd): C.Cmd => d => { const r = cmd(d); return r ? { ...r, select: undefined, focus: undefined } : null }

/** Make a move from one entry of "what players can do": a verb block, or a ready-made step. */
export function runCan(ws: WorkshopCtx, e: CanEntry, stage: string | undefined, keep: boolean): void {
  if (e.id === 'deal-start') ws.commit('Deal', dealAtStart)
  else if (e.offer) openOffer({ ...e.offer, ...(stage ? { stage } : {}) })
  else if (e.adds) ws.commit(addsLabel(e.adds), stay(addCmd(e.adds)))
  else if (e.verb) { const { kind, set } = e.verb; commitBlock(ws, `Add ${e.label}`, d => addBlock(d, kind, { ...set, ...(stage ? { stage } : {}) })) }
  else if (e.step) { const step = e.step; const make: C.Cmd = d => { const base = step.ensure ? step.ensure(d) : d; const r = C.addMoveWith(base, step, stage); return r ? { ...r, message: withAlso(r.message, doneAdded(d, base)) } : null }; ws.commit(`Add ${e.label}`, keep ? stay(make) : make) }
}

// A move that is only a button: no piece, one step. Found by what it is called in play (pass, stand, skip, fold). The same entry is in every list that adds a move.
export const BUTTON_LABEL = 'A button'
const BUTTON_WORDS = 'stand, pass, skip, fold'
const BUTTONS: CanEntry[] = [
  { id: 'button-turn', label: 'Ends your turn', step: C.END_TURN_STEP },
  { id: 'button-done', label: 'You are finished for this round', step: { id: 'done', label: 'Finish', make: () => doneStep(ref('me')), ensure: ensureDone } },
]
export const buttonEntry = (): MenuEntry => ({ id: 'button', label: BUTTON_LABEL, detail: BUTTON_WORDS, group: 'add', children: BUTTONS.map(b => ({ id: b.id, label: b.label, detail: BUTTON_WORDS, group: 'add' })) })
export const buttonMove = (id: string): CanEntry | undefined => BUTTONS.find(b => b.id === id)

/** What a button on the table can do: the "A button" moves, take back, or a move the game has. */
export const buttonChoices = (def: Parameters<typeof canDoOf>[0]): PickNode<string>[] => [
  ...BUTTONS.map(b => ({ id: b.id, label: b.label, detail: BUTTON_WORDS, value: b.id })),
  { id: '$undo', label: 'Take back', detail: 'undo', value: '$undo' },
  ...def.actions.map(a => ({ id: `move:${a.id}`, label: a.label || a.id, value: a.id })),
]

/** The chosen button, put on the table in one step (its move made first when it is a new one). */
export const buttonCmd = (choice: string, where: AddWhere): C.Cmd => d => {
  const step = buttonMove(choice)?.step
  const base = step?.ensure ? step.ensure(d) : d
  const made = step ? C.addMoveWith(base, step) : null
  const of = made ? made.def.actions[made.def.actions.length - 1].id : choice
  const r = addItem(made?.def ?? d, 'button', { ...where, of })
  if (!r.ok) return null
  return { def: r.def, message: made ? withAlso(made.message, doneAdded(d, base)) : r.message }
}

const THINGS: ObjKind[] = ['piece', 'place', 'board', 'die', 'value']

/** The things of the game that have something players can do, each a row that opens onto its verbs; a verb the game has nothing for yet is greyed. */
export function addMoveNodes(def: Parameters<typeof canDoOf>[0]): PickNode<CanEntry | null>[] {
  const out: PickNode<CanEntry | null>[] = []
  const seen: string[] = []
  const env = baseEnv(def)
  const things: PickNode<CanEntry | null>[] = []
  // A move that starts from a thing (a card played from Hand, a draw from the Draw pile) is listed once at the top; under each thing are the moves that start from or act on it.
  const top = new Set<string>()
  const node = (o: { kind: string; id: string }, v: CanEntry): PickNode<CanEntry | null> => ({ id: `${o.kind}:${o.id}:${v.id}`, label: v.label, value: v, ...(v.detail ? { detail: v.detail } : {}), ...(v.same ? { same: v.same } : {}) })
  for (const o of objectsOf(env).filter(x => THINGS.includes(x.kind))) {
    // A card's own list also draws from its pile; here that is listed once, at the top and under the pile.
    const verbs = canDoOf(def, o).filter(v => !(o.kind === 'piece' && v.offer))
    seen.push(...verbs.map(v => v.label))
    for (const v of verbs) if (v.own && v.same && !top.has(v.same)) { top.add(v.same); out.push(node(o, v)) }
    if (verbs.length > 0) things.push({ id: `${o.kind}:${o.id}`, label: o.label, value: null, children: verbs.map(v => node(o, v)) })
  }
  out.push(...things)
  out.push({ id: 'button', label: BUTTON_LABEL, detail: BUTTON_WORDS, value: null, children: BUTTONS.map(b => ({ id: b.id, label: b.label, detail: BUTTON_WORDS, value: b })) })
  // "Deal" looked for among the moves finds the deal at the start, where a deal is.
  if (dealAtStart(def)) out.push({ id: 'deal-start', label: 'Deal at the start', detail: 'deal', value: { id: 'deal-start', label: 'Deal at the start' } })
  // A verb the game has nothing for yet stays findable: greyed, with what it needs; picking it adds that.
  for (const g of missingVerbs(env, seen)) out.push({ id: g.id, label: g.label, ghost: true, role: 'make', adds: g.adds, value: null })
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
}

// The one route to a new move: every "Add a move" (the Rules page, a step, the top bar's fix, the palette) opens this list on the same rows
// as a thing's "Players can… +". Nothing makes a blank move.
const OPEN = 'dz-open-add-move'
interface OpenAt { stage: string | undefined; at: { x: number; y: number } }
export function openAddMove(stage: string | undefined, from: HTMLElement | { x: number; y: number }): void {
  const at = 'getBoundingClientRect' in from ? (r => ({ x: r.left, y: r.bottom + 4 }))(from.getBoundingClientRect()) : from
  window.dispatchEvent(new CustomEvent<OpenAt>(OPEN, { detail: { stage, at } }))
}

/**
 * A second step of the turn: what would end the turn after the first step keeps it and moves on, and what ends it after the second goes
 * back. Two rules of their own, so no move is changed.
 */
export function thenStep(def: GameDefinition, firstId: string): { def: GameDefinition; stageId: string; message: string } | null {
  const added = appendAfter(def, firstId)
  if (!added.ok) return null
  const on = (from: string, to: string, keep: string, passed = ' and current != me'): RuleDef => ({ id: uniqueId(`after_${from}`, (def.rules ?? []).map(r => r.id)), on: 'acted', if: `phase == ${JSON.stringify(from)}${passed}`, do: `${keep}goto(${JSON.stringify(to)});` })
  // A first step with only buttons that keep the turn (a roll) moves on after any of them.
  const passes = def.actions.some(a => def.phases.find(p => p.id === firstId)?.actions?.includes(a.id) && movesTurn(a))
  return { def: { ...added.def, phases: added.def.phases.map(p => (p.id === added.stageId ? { ...p, label: 'Then' } : p)), rules: [on(firstId, added.stageId, 'current = me;\n', passes ? undefined : ''), on(added.stageId, firstId, ''), ...(added.def.rules ?? [])] }, stageId: added.stageId, message: 'The turn now has two steps.' }
}

/** Mounted once in the Workshop: the list every "Add a move" opens. */
export function AddMovePicker(): ReactNode {
  const ws = useWorkshop()
  const [open, setOpen] = useState<OpenAt | null>(null)
  const [start, setStart] = useState('')
  const nodes = useMemo(() => addMoveNodes(ws.def), [ws.def])
  // A turn that has a move already: is the new one instead of it, or after it? Asked once the new one is picked, while the turn is one step.
  const [picked, setPicked] = useState<CanEntry | null>(null)
  const only = ws.def.phases.length === 1 ? ws.def.phases[0] : undefined
  const has = ws.def.actions.filter(a => only?.actions?.includes(a.id))
  // A roll that only serves a drag or key move is not named beside it.
  const first = (has.some(a => a.input) ? has.filter(a => a.input) : has).map(a => a.label || a.id).join(' or ')
  useEffect(() => {
    const on = (e: Event): void => { setStart(''); setPicked(null); setOpen((e as CustomEvent<OpenAt>).detail) }
    window.addEventListener(OPEN, on)
    return () => window.removeEventListener(OPEN, on)
  }, [])
  if (!open) return null
  const close = (): void => setOpen(null)
  if (picked && only) {
    return (
      <Picker key="order" title="What can players do?" at={open.at} onClose={close}
        nodes={[{ id: 'or', label: `Another thing they can do, instead of ${first}`, value: 'or' }, { id: 'then', label: `The next thing they do, after ${first}`, value: 'then' }]}
        onPick={n => {
          const next = n.value === 'then' ? thenStep(ws.def, only.id) : null
          if (next) ws.commit('Add a step to the turn', d => { const r = thenStep(d, only.id); return r ? { def: r.def, message: r.message } : null })
          close()
          runCan(ws, picked, next?.stageId ?? open.stage, false)
        }} />
    )
  }
  return (
    <Picker key={start} title="What can players do?" nodes={nodes} at={open.at} startQuery={start} onClose={close}
      onPick={n => {
        const v = n.ghost ? null : n.value
        // A piece along a track is a whole turn (it rolls first), so there is no order to ask.
        if (v && only && first && v.id !== 'deal-start' && !v.offer?.piece) setPicked(v)
        else pickMove(ws, n, open.stage, close, setStart)
      }} />
  )
}

/** A button that starts a move. */
export function AddMove({ stage, label = '+ Move', className = 'dz-quiet' }: { stage?: string; label?: string; className?: string }): ReactNode {
  const ws = useWorkshop()
  return <button type="button" className={className} aria-haspopup="listbox" aria-label="Add a move" disabled={ws.readOnly} onClick={e => openAddMove(stage, e.currentTarget)}>{label}</button>
}
