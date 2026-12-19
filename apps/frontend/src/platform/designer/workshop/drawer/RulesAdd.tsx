// The Rules header's one add button: plain entries, nothing nested. "When..." makes a rule that reacts to a piece moving and opens it on the
// When, If, Do card. Everything else is still in the command palette (Ctrl+K).
import { useEffect, useRef, useState } from 'react'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import { appendAfter, buildFlow } from '../flow/flowModel'
import * as P from '../promptModel'
import { addWhenRule } from '../rules/addWhen'
import { openLibrary } from '../blocks/Library'

export function RulesAdd() {
  const ws = useWorkshop()
  const [open, setOpen] = useState(false)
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
    { label: 'When\u2026', title: 'Something happens, then something else does', run: () => ws.commit('Add a When', d => addWhenRule(d)) },
    { label: 'Move', title: 'Something players can do', run: () => ws.commit('Add a move', d => C.addAction(d, ws.stageHint)) },
    {
      label: 'Step', title: 'A part of a turn',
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
    { label: 'Mechanic', title: 'A ready-made part of the game', run: () => { btn.current?.focus(); openLibrary() } },
  ]
  return (
    <div className="dz-popwrap" ref={wrap}>
      <button type="button" ref={btn} className="dz-quiet" disabled={ws.readOnly} aria-expanded={open} aria-controls="dz-rules-add" onClick={() => setOpen(o => !o)}>
        Add <span aria-hidden="true">{'\u25BE'}</span>
      </button>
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
