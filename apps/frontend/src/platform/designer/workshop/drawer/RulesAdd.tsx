// The Rules header's one add button: plain entries, nothing nested. "When..." makes a rule that reacts to a piece moving and opens it on the
// When, If, Do card. Everything else is still in the command palette (Ctrl+K).
import { useEffect, useMemo, useRef, useState } from 'react'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import { appendAfter, buildFlow } from '../flow/flowModel'
import * as P from '../promptModel'
import { Picker } from '../Picker'
import { fromEntries } from '../pickerModel'
import { whenMenu } from '../sentence/objectMenu'
import { openLibrary } from '../blocks/Library'
import { addMoveNodes, pickMove } from '../rules/addMove'

export function RulesAdd() {
  const ws = useWorkshop()
  const [open, setOpen] = useState(false)
  const [when, setWhen] = useState<{ x: number; y: number } | null>(null)
  const [move, setMove] = useState<{ x: number; y: number } | null>(null)
  const [moveStart, setMoveStart] = useState('')
  const moveNodes = useMemo(() => addMoveNodes(ws.def), [ws.def])
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return undefined
    const down = (e: PointerEvent): void => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setOpen(false); btn.current?.focus() } }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', esc, true) }
  }, [open])
  useEffect(() => { if (open) wrap.current?.querySelector<HTMLElement>('.dz-dr-addpop button')?.focus() }, [open])

  const items: { label: string; title: string; run: () => void }[] = [
    { label: 'When\u2026', title: 'Something happens, then something else does', run: () => { const r = btn.current?.getBoundingClientRect(); setWhen({ x: r?.left ?? 0, y: (r?.bottom ?? 0) + 4 }) } },
    { label: 'Move', title: 'Something players can do', run: () => { const r = btn.current?.getBoundingClientRect(); setMove({ x: r?.left ?? 0, y: (r?.bottom ?? 0) + 4 }) } },
    {
      label: 'Stage', title: 'A part of a turn',
      run: () => ws.commit('Add a step', d => {
        // After the last step in the turn's order, so nothing is left that play never reaches; the first step goes in as it is.
        const order = buildFlow(d).order
        const last = order[order.length - 1]
        const r = last ? appendAfter(d, last) : null
        return r?.ok ? { def: r.def, select: { kind: 'stage', id: r.stageId }, message: r.message } : C.addStage(d)
      }),
    },
    { label: 'Question', title: 'A question a player answers', run: () => ws.commit('Add a question', d => P.addPrompt(d, 'choices')) },
    { label: 'Value', title: 'A number the game keeps', run: () => ws.commit('Add a value', d => C.addValue(d)) },
    { label: 'Calculation', title: 'A way of working a number out, used in other rules', run: () => ws.commit('Add a calculation', d => C.addCalc(d)) },
    { label: 'Routine', title: 'Steps other rules can run', run: () => ws.commit('Add a routine', d => C.addRoutine(d)) },
    { label: 'Ready-made', title: 'A ready-made part of the game', run: () => { btn.current?.focus(); openLibrary() } },
  ]
  // Each object of the game with what it raises; the entry makes a rule titled from it. The rule's When row opens the same list.
  const tree = useMemo(() => whenMenu(ws.def), [ws.def])
  const nodes = useMemo(() => fromEntries(tree.entries), [tree])
  return (
    <div className="dz-popwrap" ref={wrap}>
      <button type="button" ref={btn} className="dz-quiet" disabled={ws.readOnly} aria-expanded={open} aria-controls="dz-rules-add" onClick={() => setOpen(o => !o)}>
        Add <span aria-hidden="true">{'\u25BE'}</span>
      </button>
      {when && (
        <Picker title="When" nodes={nodes} at={when}
          onPick={n => { setWhen(null); const w = tree.byId.get(n.id); if (w) ws.commit(w.phrase, w.run) }}
          onClose={() => setWhen(null)} />
      )}
      {move && (
        <Picker key={moveStart} title="What can players do?" nodes={moveNodes} at={move} startQuery={moveStart} onClose={() => setMove(null)}
          onPick={n => pickMove(ws, n, ws.stageHint, () => setMove(null), setMoveStart)} />
      )}
      {open && (
        <div className="dz-pop dz-dr-addpop" id="dz-rules-add" role="group" aria-label="Add"
          onKeyDown={e => {
            const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
            if (step === 0) return
            const list = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button'))
            const at = list.indexOf(document.activeElement as HTMLElement)
            e.preventDefault()
            list[(Math.max(0, at) + step + list.length) % list.length]?.focus()
          }}>
          {items.map(it => (
            <button key={it.label} type="button" className="dz-quiet dz-dr-additem" title={it.title} onClick={() => { setOpen(false); btn.current?.focus(); it.run() }}>{it.label}</button>
          ))}
        </div>
      )}
    </div>
  )
}
