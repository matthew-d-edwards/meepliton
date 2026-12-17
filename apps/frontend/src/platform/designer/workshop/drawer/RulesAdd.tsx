// The Rules header's one add button: six plain entries, nothing nested. Everything else is still in the command palette (Ctrl+K).
import { useEffect, useRef, useState } from 'react'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import { appendAfter, buildFlow } from '../flow/flowModel'
import * as P from '../promptModel'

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
    {
      label: 'Stage', title: 'A part of a turn',
      run: () => ws.commit('Add a stage', d => {
        // After the last stage in the turn's order, so nothing is left that play never reaches; the first stage goes in as it is.
        const order = buildFlow(d).order
        const last = order[order.length - 1]
        const r = last ? appendAfter(d, last) : null
        return r?.ok ? { def: r.def, select: { kind: 'stage', id: r.stageId }, message: r.message } : C.addStage(d)
      }),
    },
    { label: 'Action', title: 'Something players can do', run: () => ws.commit('Add an action', d => C.addAction(d, ws.stageHint)) },
    { label: 'Question', title: 'A question a player answers', run: () => ws.commit('Add a question', d => P.addPrompt(d, 'choices')) },
    { label: 'Rule', title: 'Checked all the time, such as when the game ends', run: () => ws.commit('Add a rule', d => C.asSoonAs(d)) },
    { label: 'Value', title: 'A number the game keeps', run: () => ws.commit('Add a value', d => C.addValue(d)) },
    { label: 'Recipe', title: 'A ready-made pattern', run: () => ws.openRecipes() },
  ]
  return (
    <div className="dz-popwrap" ref={wrap}>
      <button type="button" ref={btn} className="dz-quiet" disabled={ws.readOnly} aria-expanded={open} aria-controls="dz-rules-add" onClick={() => setOpen(o => !o)}>
        Add <span aria-hidden="true">{'\u25BE'}</span>
      </button>
      {open && (
        <div className="dz-pop dz-dr-addpop" id="dz-rules-add" role="group" aria-label="Add">
          {items.map(it => (
            <button key={it.label} type="button" className="dz-quiet dz-dr-additem" title={it.title} onClick={() => { setOpen(false); it.run() }}>{it.label}</button>
          ))}
        </div>
      )}
    </div>
  )
}
