// The rows of a selected step that used to hide in Settings: Who acts (radio chips), Clock (a time limit, one pick) and Next (where play goes after).
// Each is a plain choice; the scripts behind them stay in the step's When and Fine-tune.
import { useId, useMemo } from 'react'
import type { GameDefinition, PhaseDef } from '../../../../engine/types'
import { buildFlow } from '../flow/flowModel'
import { canSetNext, readNext, setNext } from '../flow/nextModel'
import './stepPanel.css'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void
type WhoId = 'one' | 'any' | 'secret' | 'rule'

const WHO: { id: Exclude<WhoId, 'rule'>; label: string }[] = [
  { id: 'one', label: 'One at a time' },
  { id: 'any', label: 'Everyone, any order' },
  { id: 'secret', label: 'Everyone secretly' },
]

export function whoOf(p: PhaseDef): WhoId {
  const a = p.active
  const secret = p.mode === 'simultaneous'
  if (a === undefined || a === 'current') return secret ? 'secret' : 'one'
  if (a === 'all') return secret ? 'secret' : 'any'
  return secret ? 'secret' : 'rule'
}

/** The step with this "who": one player keeps no `active` or `mode` at all, so a step that never said anything stays as it was. */
export function withWho(p: PhaseDef, who: Exclude<WhoId, 'rule'>): PhaseDef {
  const n: PhaseDef = { ...p }
  delete n.active
  delete n.mode
  if (who === 'any') n.active = 'all'
  if (who === 'secret') { n.active = 'all'; n.mode = 'simultaneous' }
  return n
}

const CLOCKS: { secs: number; label: string }[] = [
  { secs: 15, label: '15 s' }, { secs: 30, label: '30 s' }, { secs: 60, label: '1 min' }, { secs: 120, label: '2 min' },
]
const PASS_ON_TIMEOUT = 'current = next(current);'

/** The seconds a step allows when that is a plain number, null when there is no limit, 'rule' when it is worked out. */
export function clockOf(p: PhaseDef): number | null | 'rule' {
  const t = p.timeLimit
  if (t === undefined) return null
  if (typeof t === 'number') return t
  if (typeof t === 'string' && /^\s*\d+\s*$/.test(t)) return Number(t)
  return 'rule'
}

/** The step with a time limit of `secs` seconds (the turn passes on when it runs out), or with none. */
export function withClock(p: PhaseDef, secs: number | null): PhaseDef {
  const n: PhaseDef = { ...p }
  if (secs === null) { delete n.timeLimit; delete n.onTimeout; return n }
  n.timeLimit = String(secs)
  if (n.onTimeout === undefined) n.onTimeout = p.mode === 'simultaneous' ? '' : PASS_ON_TIMEOUT
  return n
}

/** Arrow keys in a row of radio chips move to the next one that can be chosen and choose it. */
function chipArrows(e: React.KeyboardEvent<HTMLElement>): void {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (step === 0) return
  const radios = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)'))
  if (radios.length === 0) return
  e.preventDefault()
  const at = radios.indexOf(document.activeElement as HTMLButtonElement)
  const next = radios[(Math.max(0, at) + step + radios.length) % radios.length]
  next.focus()
  next.click()
}

function Chips({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId()
  return (
    <div className="dz-sp-row">
      <span className="dz-sp-label" id={id}>{label}</span>
      <span className="dz-sp-chips" role="radiogroup" aria-labelledby={id} onKeyDown={chipArrows}>{children}</span>
    </div>
  )
}

function Chip({ on, disabled, onPick, children }: { on: boolean; disabled?: boolean; onPick: () => void; children: React.ReactNode }) {
  return <button type="button" role="radio" aria-checked={on} disabled={disabled} className={`dz-chipbtn dz-tap${on ? ' dz-on' : ''}`} onClick={onPick}>{children}</button>
}

/** Who acts in the step, and its clock. */
export function StepWho({ def, stageId, update, readOnly }: { def: GameDefinition; stageId: string; update: Update; readOnly: boolean }) {
  const ph = def.phases.find(p => p.id === stageId)
  if (!ph) return null
  const who = whoOf(ph)
  const clock = clockOf(ph)
  const setPhase = (fn: (p: PhaseDef) => PhaseDef): void => update(d => ({ ...d, phases: d.phases.map(p => (p.id === stageId ? fn(p) : p)) }))
  return (
    <section className="dz-sp" aria-label="Who acts and the clock">
      <Chips label="Who">
        {WHO.map(w => <Chip key={w.id} on={who === w.id} disabled={readOnly} onPick={() => setPhase(p => withWho(p, w.id))}>{w.label}</Chip>)}
        {who === 'rule' && <Chip on disabled onPick={() => undefined}>Chosen by a rule</Chip>}
      </Chips>
      <Chips label="Clock">
        <Chip on={clock === null} disabled={readOnly} onPick={() => setPhase(p => withClock(p, null))}>Off</Chip>
        {CLOCKS.map(c => <Chip key={c.secs} on={clock === c.secs} disabled={readOnly} onPick={() => setPhase(p => withClock(p, c.secs))}>{c.label}</Chip>)}
        {typeof clock === 'number' && !CLOCKS.some(c => c.secs === clock) && <Chip on disabled onPick={() => undefined}>{clock} s</Chip>}
        {clock === 'rule' && <Chip on disabled onPick={() => undefined}>Worked out</Chip>}
      </Chips>
    </section>
  )
}

/** Where play goes after the step. */
export function StepNext({ def, stageId, update, readOnly }: { def: GameDefinition; stageId: string; update: Update; readOnly: boolean }) {
  const id = useId()
  const model = useMemo(() => buildFlow(def), [def])
  const ph = def.phases.find(p => p.id === stageId)
  if (!ph || def.phases.length < 2) return null
  const read = readNext(def, model, stageId)
  const name = (x: string): string => def.phases.find(p => p.id === x)?.label || x
  const others = def.phases.filter(p => p.id !== stageId)
  const pick = (to: string): void => { if (to) update(d => setNext(d, stageId, to) ?? d) }
  let body: React.ReactNode
  if (read.kind === 'one' || read.kind === 'none') {
    const can = !readOnly && others.length > 0 && (read.kind === 'one' ? read.editable : canSetNext(def, ph))
    const value = read.kind === 'one' ? read.to : ''
    body = can || read.kind === 'one'
      ? (
        <select id={id} className="dz-sl dz-sp-next" aria-label="Next step" disabled={!can} value={value} onChange={e => pick(e.target.value)}>
          {read.kind === 'none' && <option value="">Not set</option>}
          {read.kind === 'one' && !def.phases.some(p => p.id === read.to) && <option value={read.to}>{read.to}</option>}
          {def.phases.map(p => <option key={p.id} value={p.id}>{p.label || p.id}</option>)}
        </select>
      )
      : <span className="dz-sp-text">Not set</span>
  } else if (read.kind === 'many') body = <span className="dz-sp-text">{read.to.map(name).join(', ')}</span>
  else if (read.kind === 'rule') body = <span className="dz-sp-text">By a rule</span>
  else if (read.kind === 'end') body = <span className="dz-sp-text">Ends the game</span>
  else body = <span className="dz-sp-text">Back</span>
  return (
    <section className="dz-sp" aria-label="Next step">
      <div className="dz-sp-row"><label className="dz-sp-label" htmlFor={read.kind === 'one' || read.kind === 'none' ? id : undefined}>Next</label>{body}</div>
    </section>
  )
}
