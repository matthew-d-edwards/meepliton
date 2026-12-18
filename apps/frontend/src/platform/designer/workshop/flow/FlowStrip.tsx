// The turn as a picture: the stages as chips in the order play reaches them, with arrows, a "+" on each arrow to put a stage there, and
// a way to move or remove the selected stage. It reads the flow from the scripts (flowModel.ts); it never guesses a computed one.
// Arrow keys move along it, Enter opens a stage, Alt and the arrows move it, "+" adds a stage after it, Delete takes it out.
import { useHelp } from '../../helpText'
import { KeyboardEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import type { GameDefinition } from '../../../../engine/types'
import type { DropData } from '../dnd'
import { InfoButton } from '../../ui'
import { menuTriggerProps, useWorkshop } from '../ctx'
import { ProblemBadge, useThingProblems } from '../LeftRail'
import { Thing, thingKey } from '../model'
import type { Roving } from '../useRovingList'
import { EditResult, FlowModel, StageFlow, appendAfter, edgesBetween, insertBefore, insertBetween, moveStage, removeStage } from './flowModel'
import './flow.css'

export const FLOW_KEYS = 'Arrow keys move along the turn. Enter opens a stage. Alt and the left or right arrow moves the stage earlier or later. The plus key adds a stage after it. Delete takes it out.'

function Glyph({ name }: { name: 'one' | 'all' | 'rule' | 'ban' | 'warn' | 'skip' | 'enter' | 'back' | 'plus' | 'left' | 'right' | 'remove' }) {
  const p = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const, focusable: false as const }
  switch (name) {
    case 'one': return <svg {...p}><circle cx="8" cy="5" r="2.6" /><path d="M3 14c0-3 2.2-4.6 5-4.6s5 1.6 5 4.6" /></svg>
    case 'all': return <svg {...p}><circle cx="5.5" cy="5.5" r="2.2" /><circle cx="11" cy="6.2" r="1.9" /><path d="M1.5 13.5c0-2.6 1.8-4 4-4s4 1.4 4 4M10 9.7c2.2 0 4.5 1 4.5 3.8" /></svg>
    case 'rule': return <svg {...p}><path d="M8 14V8M8 8L3.5 3M8 8l4.5-5M3.5 3v2.4M12.5 3v2.4" /></svg>
    case 'ban': return <svg {...p}><circle cx="8" cy="8" r="6" /><path d="M3.8 12.2l8.4-8.4" /></svg>
    case 'warn': return <svg {...p}><path d="M8 2.2l6.2 11H1.8z" /><path d="M8 6.8v3M8 11.8v.1" /></svg>
    case 'skip': return <svg {...p}><path d="M3 4l4 4-4 4M9 4l4 4-4 4" /></svg>
    case 'enter': return <svg {...p}><rect x="2.5" y="2.5" width="11" height="6" rx="1.5" /><path d="M8 8.5v5M5.6 11.2L8 13.6l2.4-2.4" /></svg>
    case 'back': return <svg {...p}><path d="M13 3v5H4M7 5L4 8l3 3" /></svg>
    case 'plus': return <svg {...p}><path d="M8 3.5v9M3.5 8h9" /></svg>
    case 'left': return <svg {...p}><path d="M10 3L5 8l5 5" /></svg>
    case 'right': return <svg {...p}><path d="M6 3l5 5-5 5" /></svg>
    case 'remove': return <svg {...p}><path d="M4 4l8 8M12 4l-8 8" /></svg>
  }
}

const WHO: Record<StageFlow['who'], string> = { one: 'One player at a time', all: 'Everyone at once', some: 'Chosen by a rule' }

/** Where a chip's other arrows go, beside the arrow to the next chip. */
function tagsFor(s: StageFlow, nextId: string | undefined, orderIdx: Map<string, number>, name: (id: string) => string): { icon: ReactNode; text: string; title: string }[] {
  const mine = orderIdx.get(s.id) ?? 0
  const tags: { icon: ReactNode; text: string; title: string }[] = []
  for (const o of s.out) {
    if (o.to === nextId && o.kind === 'goto') continue
    const tIdx = orderIdx.get(o.to) ?? 0
    const loop = tIdx <= mine
    const n = name(o.to)
    if (o.kind === 'enter') tags.push({ icon: <Glyph name="enter" />, text: n, title: `Opens ${n} on top of this stage; it hands back when it is done` })
    else if (o.to === s.id) tags.push({ icon: <Glyph name="back" />, text: 'again', title: 'Goes back to this stage' })
    else tags.push({ icon: <span aria-hidden="true">{loop ? '\u21BA' : '\u21B7'}</span>, text: n, title: `${o.conditional ? 'Sometimes goes' : 'Goes'} ${loop ? 'back ' : ''}to ${n}` })
  }
  if (s.computedOut) tags.push({ icon: <Glyph name="rule" />, text: '', title: 'Where it goes next is decided by a rule' })
  if (s.leaves) tags.push({ icon: <Glyph name="back" />, text: '', title: 'Hands play back to the stage it was opened on top of' })
  return tags
}

function Chip({ s, n, total, model, current, roving, tags, tools, onPick, onKey, nameOf }: {
  s: StageFlow; tools: ReactNode; n: number; total: number; model: FlowModel; current: boolean; roving: Roving<HTMLUListElement>
  tags: { icon: ReactNode; text: string; title: string }[]
  onPick: (t: Thing) => void; onKey: (e: KeyboardEvent<HTMLElement>, s: StageFlow) => void; nameOf: (id: string) => string
}) {
  const ws = useWorkshop()
  const t: Thing = { kind: 'stage', id: s.id }
  const key = thingKey(t)
  const dropData: DropData = { type: 'thing', thing: t }
  const drop = useDroppable({ id: `drop:stage:${s.id}`, data: dropData })
  const { errors, warnings } = useThingProblems(t)
  const trigger = menuTriggerProps(ws, t)
  const notReached = s.reached === 'no'
  const sentence = [
    `Stage ${n} of ${total}: ${s.name}.`,
    WHO[s.who] + (s.secret ? ', choices shown together' : '') + '.',
    notReached ? 'Not reached: nothing leads here.' : s.reached === 'maybe' ? 'A rule may lead here.' : '',
    s.stuck && !notReached ? 'Stuck: it never moves on and nothing ends the game.' : '',
    s.passThrough ? 'Moves on at once.' : '',
    s.out.length ? `Goes to ${s.out.map(o => `${nameOf(o.to)}${o.kind === 'enter' ? ' on top' : ''}${o.conditional ? ' sometimes' : ''}`).join(', ')}.` : '',
    s.computedOut ? 'Where it goes next is decided by a rule.' : '',
    errors > 0 ? `${errors} problem${errors === 1 ? '' : 's'}.` : '',
    warnings > 0 ? `${warnings} warning${warnings === 1 ? '' : 's'}.` : '',
  ].filter(Boolean).join(' ')
  void model
  const tagHelp = useHelp(tags.map(g => g.title).filter(Boolean).join('. '))
  return (
    <li ref={drop.setNodeRef} className={`dz-fl-item${drop.isOver && ws.dragging ? ' dz-drop-over' : ''}`}>
      <button type="button" data-dz-focus={key} data-dz-fl={key}
        className={`dz-fl-chip${current ? ' dz-fl-current' : ''}${notReached ? ' dz-fl-lost' : ''}${s.stuck && !notReached ? ' dz-fl-stuck' : ''}${s.passThrough ? ' dz-fl-pass' : ''}`}
        tabIndex={roving.tabIndex(key)} aria-current={current ? 'true' : undefined} aria-label={sentence} aria-describedby={['dz-fl-keys', tagHelp.id].filter(Boolean).join(' ')} title={sentence}
        onFocus={roving.onFocusRow(key)} onClick={() => onPick(t)} {...trigger}
        onKeyDown={e => { onKey(e, s); if (!e.defaultPrevented) trigger.onKeyDown(e) }}>
        <span className="dz-fl-line" aria-hidden="true">
          <span className="dz-fl-num">{n}</span>
          <span className="dz-fl-name">{s.name}</span>
          {s.reached === 'maybe' && <span className="dz-fl-icon" title="A rule decides where play goes, and may lead here"><Glyph name="rule" /></span>}
          {s.passThrough && <span className="dz-fl-icon" title="It has nothing to do yet and moves on at once"><Glyph name="skip" /></span>}
          <ProblemBadge count={errors} /><ProblemBadge count={warnings} severity="warning" />
          <span className="dz-fl-icon" title={WHO[s.who]}><Glyph name={s.who === 'all' ? 'all' : s.who === 'some' ? 'rule' : 'one'} /></span>
        </span>
        {(notReached || (s.stuck && !notReached)) && (
          <span className="dz-fl-line dz-fl-state" aria-hidden="true">
            {notReached && <span className="dz-fl-flag" title="Nothing leads to this stage"><Glyph name="ban" />Not reached</span>}
            {s.stuck && !notReached && <span className="dz-fl-flag" title="It never moves on and nothing ends the game"><Glyph name="warn" />Stuck</span>}
          </span>
        )}
        {tags.length > 0 && (
          <span className="dz-fl-line dz-fl-tags" aria-hidden="true">
            {tags.map((g, i) => <span key={i} className="dz-fl-tag" title={g.title}>{g.icon}{g.text && <span className="dz-fl-tagname">{g.text}</span>}</span>)}
          </span>
        )}
      </button>
      {tagHelp.node}
      {tools}
    </li>
  )
}

function Join({ arrow, label, onAdd, readOnly }: { arrow: 'goto' | 'enter' | 'none'; label: string; onAdd: (() => void) | null; readOnly: boolean }) {
  return (
    <li className="dz-fl-join" role="presentation">
      {arrow !== 'none' && <span className={`dz-fl-arrow${arrow === 'enter' ? ' dz-fl-arrow-enter' : ''}`} aria-hidden="true">{'\u2193'}</span>}
      {onAdd && !readOnly && (
        <button type="button" className="dz-fl-plus" data-dz-fl={`plus:${label}`} tabIndex={-1} aria-label={label} title={label} onClick={onAdd}>
          <Glyph name="plus" />
        </button>
      )}
    </li>
  )
}

export function FlowStrip({ def, model, current, roving, onPick }: { def: GameDefinition; model: FlowModel; current: string | null; roving: Roving<HTMLUListElement>; onPick: (t: Thing) => void }) {
  const ws = useWorkshop()
  const [note, setNote] = useState<string | null>(null)
  const wrap = useRef<HTMLLIElement>(null)
  const refocus = useRef<string | null>(null)
  const nameOf = (id: string): string => model.stages.find(s => s.id === id)?.name ?? id
  const byId = useMemo(() => new Map(model.stages.map(s => [s.id, s])), [model])
  const orderIdx = useMemo(() => new Map(model.order.map((id, i) => [id, i])), [model])

  // After an edit, the stage that was added or moved keeps the focus.
  useEffect(() => {
    const k = refocus.current
    if (!k) return
    refocus.current = null
    wrap.current?.querySelector<HTMLElement>(`[data-dz-fl="${k}"]`)?.focus()
  }, [def])

  const run = (label: string, make: (d: GameDefinition) => EditResult, focusId?: string): void => {
    const first = make(ws.def)
    if (!first.ok) { setNote(first.reason); ws.announce(first.reason); return }
    setNote(null)
    refocus.current = thingKey({ kind: 'stage', id: focusId ?? first.stageId })
    ws.commit(label, d => {
      const r = make(d)
      return r.ok ? { def: r.def, select: r.stageId ? { kind: 'stage', id: r.stageId } : undefined, message: r.message } : null
    })
  }

  const add = (a: string): void => run('Add a stage', d => appendAfter(d, a))
  const between = (a: string, b: string): void => run('Add a stage', d => insertBetween(d, a, b))
  const move = (id: string, delta: -1 | 1): void => run('Move a stage', d => moveStage(d, id, delta), id)
  const remove = (id: string): void => {
    const at = model.order.indexOf(id)
    const near = model.order[at + 1] ?? model.order[at - 1]
    run('Remove a stage', d => removeStage(d, id), near)
  }

  const onKey = (e: KeyboardEvent<HTMLElement>, s: StageFlow): void => {
    if (e.ctrlKey || e.metaKey) return
    const items = Array.from(wrap.current?.querySelectorAll<HTMLElement>('[data-dz-fl]') ?? [])
    const at = items.indexOf(e.currentTarget)
    if (e.altKey) {
      const d = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0
      if (d && !ws.readOnly) { e.preventDefault(); e.stopPropagation(); move(s.id, d) }
      return
    }
    if (e.key === 'ArrowRight' && at >= 0 && at < items.length - 1) { e.preventDefault(); items[at + 1].focus() }
    else if (e.key === 'ArrowLeft' && at > 0) { e.preventDefault(); items[at - 1].focus() }
    else if ((e.key === '+' || e.key === '=' || e.key === 'Insert') && !ws.readOnly) { e.preventDefault(); add(s.id) }
    else if (e.key === 'Delete' && !ws.readOnly) { e.preventDefault(); remove(s.id) }
    else roving.onKeyDown(e)
  }

  const onPlusKey = (e: KeyboardEvent<HTMLUListElement>): void => {
    const t = e.target as HTMLElement
    if (!t.matches('.dz-fl-plus')) return
    const items = Array.from(wrap.current?.querySelectorAll<HTMLElement>('[data-dz-fl]') ?? [])
    const at = items.indexOf(t)
    if (e.key === 'ArrowRight' && at < items.length - 1) { e.preventDefault(); items[at + 1].focus() }
    else if (e.key === 'ArrowLeft' && at > 0) { e.preventDefault(); items[at - 1].focus() }
  }

  // With one step there is nothing to move and nothing to remove, so no tools at all (a lone remove button was all that showed).
  const tools = (s: StageFlow): ReactNode => (ws.readOnly || model.stages.length < 2 || current !== thingKey({ kind: 'stage', id: s.id }) ? null : (
    <div className="dz-fl-tools" role="toolbar" aria-label={`${s.name}: move or remove`}>
      <button type="button" className="dz-icon-btn dz-tap" aria-label={`Move ${s.name} earlier`} title="Earlier (Alt and left arrow)" onClick={() => move(s.id, -1)}><Glyph name="left" /></button>
      <button type="button" className="dz-icon-btn dz-tap" aria-label={`Move ${s.name} later`} title="Later (Alt and right arrow)" onClick={() => move(s.id, 1)}><Glyph name="right" /></button>
      <button type="button" className="dz-icon-btn dz-tap" aria-label={`Remove ${s.name}`} title="Remove (Delete)" onClick={() => remove(s.id)}><Glyph name="remove" /></button>
    </div>
  ))
  const first = model.order[0]
  const rows: ReactNode[] = []
  model.order.forEach((id, i) => {
    const s = byId.get(id) as StageFlow
    const nextId = model.order[i + 1]
    if (i === 0 && first) {
      rows.push(<Join key="lead" arrow="none" label={`Add a stage before ${s.name}`} readOnly={ws.readOnly} onAdd={() => run('Add a stage', d => insertBefore(d, s.id))} />)
    }
    rows.push(<Chip key={id} s={s} n={i + 1} total={model.order.length} model={model} current={current === thingKey({ kind: 'stage', id })} roving={roving}
      tools={tools(s)} tags={tagsFor(s, nextId, orderIdx, nameOf)} onPick={onPick} onKey={onKey} nameOf={nameOf} />)
    if (nextId) {
      const lit = edgesBetween(model, id, nextId)
      const kind = lit.some(e => e.kind === 'goto') ? 'goto' : lit.length ? 'enter' : 'none'
      rows.push(<Join key={`j${id}`} arrow={kind} label={`Add a stage between ${s.name} and ${nameOf(nextId)}`} readOnly={ws.readOnly} onAdd={kind === 'goto' ? () => between(id, nextId) : null} />)
    } else {
      rows.push(<Join key="tail" arrow="none" label={`Add a stage after ${s.name}`} readOnly={ws.readOnly} onAdd={() => add(id)} />)
    }
  })

  return (
    <li className="dz-fl" ref={wrap} role="presentation">
      <div className="dz-fl-head">
        <h3 className="dz-rl-title" id="dz-rl-stages">Turn</h3>
        <InfoButton label="How to use the turn" text={FLOW_KEYS} />
      </div>
      {model.stages.length === 0 && !ws.readOnly && (
        <button type="button" className="dz-quiet dz-rl-add" onClick={() => ws.commit('Add a stage', d => {
          const id = 'play'
          return { def: { ...d, phases: [{ id, label: 'Play', active: 'current', actions: [] }] }, select: { kind: 'stage', id }, message: 'Added the first stage.' }
        })}>Add a stage</button>
      )}
      {model.stages.length === 0 && ws.readOnly && <p className="dz-rl-hint">No stages</p>}
      {model.stages.length > 0 && (
        <ul className="dz-fl-row" aria-labelledby="dz-rl-stages" onKeyDown={onPlusKey}>{rows}</ul>
      )}
      <p className="dz-fl-note" role="status">{note ?? ''}</p>
      <p id="dz-fl-keys" className="sr-only">{FLOW_KEYS}</p>
    </li>
  )
}
