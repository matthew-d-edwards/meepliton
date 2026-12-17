// The list on the left of Rules (about 280px): Game start, the stages in the order they run, Game end and scoring, Turn comfort,
// then Other rules, Values, Questions, Routines and Calculations. It replaces the old flow strip: a stage row can be dragged
// to reorder (or moved with Alt and the arrow keys), and it accepts actions dragged onto it.
import { KeyboardEvent, useEffect, useMemo, useState } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import type { GameDefinition } from '../../../engine/types'
import * as C from './commands'
import * as P from './promptModel'
import type { DragData, DropData } from './dnd'
import { InfoButton } from '../ui'
import { menuTriggerProps, useWorkshop } from './ctx'
import { ProblemBadge, useThingProblems } from './LeftRail'
import { Thing, ThingKind, ThingRow, listThings, thingKey } from './model'
import { Roving, useRovingList } from './useRovingList'

/** What the main area of Rules shows. A `thing` is a stage, action, rule, value, question, routine or calculation. */
export type RulesView =
  | { k: 'setup' } | { k: 'end' } | { k: 'comfort' } | { k: 'loose' }
  | { k: 'thing'; thing: Thing }

export const viewKey = (v: RulesView): string => (v.k === 'thing' ? thingKey(v.thing) : `pseudo:${v.k}`)

interface GroupDef { id: string; title: string; kind: ThingKind; addLabel: string; add: C.Cmd; empty: string }

const GROUPS: GroupDef[] = [
  { id: 'rules', title: 'Other rules', kind: 'rule', addLabel: 'Add rule', add: d => C.asSoonAs(d), empty: 'Rules that watch the game, such as when a value changes or when a game should end.' },
  { id: 'values', title: 'Values', kind: 'value', addLabel: 'Add value', add: d => C.addValue(d), empty: 'Numbers and choices the game keeps track of, such as a score.' },
  { id: 'questions', title: 'Questions', kind: 'prompt', addLabel: 'Add question', add: d => P.addPrompt(d, 'choices'), empty: 'Questions the game asks players, such as \u201CAre you sure?\u201D.' },
  { id: 'routines', title: 'Routines', kind: 'routine', addLabel: 'Add routine', add: d => C.addRoutine(d), empty: 'Steps you can run from several places.' },
  { id: 'calcs', title: 'Calculations', kind: 'calc', addLabel: 'Add calculation', add: d => C.addCalc(d), empty: 'A named number worked out from other things.' },
]

const stageName = (s: GameDefinition['phases'][number]): string => s.label || s.id

function PseudoRow({ k, label, summary, current, roving, onPick }: { k: 'setup' | 'end' | 'comfort' | 'loose'; label: string; summary?: string; current: boolean; roving: Roving<HTMLUListElement>; onPick: (v: RulesView) => void }) {
  const key = viewKey({ k })
  return (
    <li className={`dz-rl-row${current ? ' dz-rl-current' : ''}`}>
      <button type="button" className="dz-rl-main dz-tap" data-dz-focus={key} tabIndex={roving.tabIndex(key)} aria-current={current ? 'true' : undefined}
        onFocus={roving.onFocusRow(key)} onKeyDown={roving.onKeyDown} onClick={() => onPick(k === 'setup' ? { k: 'setup' } : k === 'end' ? { k: 'end' } : k === 'comfort' ? { k: 'comfort' } : { k: 'loose' })}>
        <span className="dz-rl-name">{label}</span>
        {summary && <span className="dz-rl-sum">{summary}</span>}
      </button>
    </li>
  )
}

function StageRow({ stage, index, total, current, roving, onPick }: { stage: GameDefinition['phases'][number]; index: number; total: number; current: boolean; roving: Roving<HTMLUListElement>; onPick: (v: RulesView) => void }) {
  const ws = useWorkshop()
  const t: Thing = { kind: 'stage', id: stage.id }
  const key = thingKey(t)
  const name = stageName(stage)
  const dragData: DragData = { type: 'thing', thing: t, label: name }
  const drag = useDraggable({ id: `stage:${stage.id}`, data: dragData, disabled: ws.readOnly })
  const dropData: DropData = { type: 'thing', thing: t }
  const drop = useDroppable({ id: `drop:stage:${stage.id}`, data: dropData })
  const { errors, warnings } = useThingProblems(t)
  const trigger = menuTriggerProps(ws, t)
  const n = stage.actions?.length ?? 0
  const active = roving.tabIndex(key)
  return (
    <li ref={drop.setNodeRef} aria-label={`Stage ${index + 1} of ${total}: ${name}`}
      className={`dz-rl-row dz-rl-stage${current ? ' dz-rl-current' : ''}${drop.isOver && ws.dragging ? ' dz-drop-over' : ''}${drag.isDragging ? ' dz-dragging' : ''}`}>
      {!ws.readOnly && (
        <button type="button" className="dz-handle dz-rl-handle dz-tap" ref={drag.setNodeRef} aria-label={`Drag stage ${name} to reorder`} {...drag.attributes} tabIndex={active} {...drag.listeners}>
          <span aria-hidden="true">{'\u283F'}</span>
        </button>
      )}
      <button type="button" className="dz-rl-main dz-tap" data-dz-focus={key} tabIndex={active} aria-current={current ? 'true' : undefined}
        onFocus={roving.onFocusRow(key)} onClick={() => onPick({ k: 'thing', thing: t })} {...trigger}
        onKeyDown={e => { roving.onKeyDown(e); if (!e.defaultPrevented) trigger.onKeyDown(e) }}>
        <span className="dz-stage-num" aria-hidden="true">{index + 1}</span>
        <span className="dz-rl-name">{name}</span>
        <span className="dz-rl-sum">{n === 0 ? 'nothing to do yet' : n === 1 ? '1 action' : `${n} actions`}{stage.mode === 'simultaneous' ? ', at once' : ''}</span>
        <ProblemBadge count={errors} /><ProblemBadge count={warnings} severity="warning" />
      </button>
      <button type="button" className="dz-icon-btn dz-rl-more dz-tap" tabIndex={active} aria-label={`Actions for stage ${name}`} aria-haspopup="menu"
        onClick={e => { const r = e.currentTarget.getBoundingClientRect(); ws.openMenu(t, { x: r.left - 200, y: r.bottom }, e.currentTarget) }}><span aria-hidden="true">{'\u22EF'}</span></button>
    </li>
  )
}

function ThingListRow({ row, current, roving, onPick }: { row: ThingRow; current: boolean; roving: Roving<HTMLUListElement>; onPick: (v: RulesView) => void }) {
  const ws = useWorkshop()
  const t = row.thing
  const key = thingKey(t)
  const { errors, warnings } = useThingProblems(t)
  const trigger = menuTriggerProps(ws, t)
  const active = roving.tabIndex(key)
  return (
    <li className={`dz-rl-row${current ? ' dz-rl-current' : ''}`}>
      <button type="button" className="dz-rl-main dz-tap" data-dz-focus={key} tabIndex={active} aria-current={current ? 'true' : undefined}
        onFocus={roving.onFocusRow(key)} onClick={() => onPick({ k: 'thing', thing: t })} {...trigger}
        onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => { roving.onKeyDown(e); if (!e.defaultPrevented) trigger.onKeyDown(e) }}>
        <span className="dz-rl-name">{row.name}</span>
        {row.summary && <span className="dz-rl-sum">{row.summary}</span>}
        <ProblemBadge count={errors} /><ProblemBadge count={warnings} severity="warning" />
      </button>
      <button type="button" className="dz-icon-btn dz-rl-more dz-tap" tabIndex={active} aria-label={`Actions for ${row.name}`} aria-haspopup="menu"
        onClick={e => { const r = e.currentTarget.getBoundingClientRect(); ws.openMenu(t, { x: r.left - 200, y: r.bottom }, e.currentTarget) }}><span aria-hidden="true">{'\u22EF'}</span></button>
    </li>
  )
}

/** While an action is being dragged out of a stage: a place to drop it to take it out of that stage. */
function UnassignZone() {
  const ws = useWorkshop()
  const d = ws.dragging?.data
  const from = d && d.type === 'thing' && d.thing.kind === 'action' ? d.fromStage : undefined
  const drop = useDroppable({ id: `unassign:${from ?? 'none'}`, data: { type: 'unassign', stage: from ?? '' } satisfies DropData, disabled: !from })
  if (!from) return null
  const name = stageName(ws.def.phases.find(p => p.id === from) ?? { id: from })
  return <li ref={drop.setNodeRef} className={`dz-rl-unassign${drop.isOver ? ' dz-drop-over' : ''}`}>Drop here to take it out of {name}</li>
}

export function RulesList({ def, current, onPick }: { def: GameDefinition; current: string | null; onPick: (v: RulesView) => void }) {
  const ws = useWorkshop()
  const root = useDroppable({ id: 'drop:flow', data: { type: 'root', area: 'flow' } satisfies DropData })
  const rows = useMemo(() => listThings(def), [def])
  const byKind = (k: ThingKind): ThingRow[] => rows.filter(r => r.thing.kind === k)
  const [open, setOpen] = useState<Set<string>>(new Set())
  const looseCount = def.actions.filter(a => !def.phases.some(p => p.actions?.includes(a.id))).length

  // The group that holds the current row is opened, so the row can be seen.
  useEffect(() => {
    if (!current) return
    const g = GROUPS.find(x => current.startsWith(`${x.kind}:`))
    if (g) setOpen(o => (o.has(g.id) ? o : new Set(o).add(g.id)))
  }, [current])
  const toggle = (id: string): void => setOpen(o => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n })

  // Everything with a focus target, in the order shown (the roving tab stop).
  const keys = [
    'pseudo:setup', ...def.phases.map(p => thingKey({ kind: 'stage', id: p.id })), 'pseudo:end', 'pseudo:comfort',
    ...(looseCount > 0 ? ['pseudo:loose'] : []),
    ...GROUPS.flatMap(g => [`group:${g.id}`, ...(open.has(g.id) ? byKind(g.kind).map(r => thingKey(r.thing)) : [])]),
  ]
  const roving = useRovingList<HTMLUListElement>(keys)
  const here = (k: string): boolean => current === k

  return (
    <nav className={`dz-rules-list dz-rl${root.isOver && ws.dragging ? ' dz-drop-over' : ''}`} aria-label="Rules" ref={root.setNodeRef}>
      <ul ref={roving.ref} className="dz-rl-ul">
        <PseudoRow k="setup" label="Game start" summary="setup" current={here('pseudo:setup')} roving={roving} onPick={onPick} />
        <li className="dz-rl-block" role="presentation">
          <h3 className="dz-rl-title" id="dz-rl-stages">Turn order</h3>
          {def.phases.length === 0
            ? <p className="dz-rl-hint">No stages</p>
            : <p className="sr-only">Stages, in the order they run. Alt and the up or down arrow moves a stage.</p>}
        </li>
        {def.phases.map((s, i) => <StageRow key={s.id} stage={s} index={i} total={def.phases.length} current={here(thingKey({ kind: 'stage', id: s.id }))} roving={roving} onPick={onPick} />)}
        <UnassignZone />
        {!ws.readOnly && (
          <li className="dz-rl-addrow"><button type="button" className="dz-quiet dz-rl-add" onClick={() => ws.commit('Add a stage', d => C.addStage(d))}>Add stage</button></li>
        )}
        <li className="dz-rl-block" role="presentation"><h3 className="dz-rl-title">The whole game</h3></li>
        <PseudoRow k="end" label="Game end and scoring" current={here('pseudo:end')} roving={roving} onPick={onPick} />
        <PseudoRow k="comfort" label="Turn comfort" current={here('pseudo:comfort')} roving={roving} onPick={onPick} />
        {looseCount > 0 && <PseudoRow k="loose" label="Actions not in a stage" summary={String(looseCount)} current={here('pseudo:loose')} roving={roving} onPick={onPick} />}
        <li className="dz-rl-block" role="presentation"><h3 className="dz-rl-title">More</h3></li>
        {GROUPS.map(g => {
          const items = byKind(g.kind)
          const isOpen = open.has(g.id)
          const gkey = `group:${g.id}`
          const errs = items.reduce((n, r) => n + (ws.problems.get(thingKey(r.thing)) ?? []).filter(d => d.severity === 'error').length, 0)
          return (
            <li key={g.id} className="dz-rl-group">
              <button type="button" className="dz-rl-grouphead dz-tap" data-dz-focus={gkey} tabIndex={roving.tabIndex(gkey)} aria-expanded={isOpen} aria-controls={`dz-rl-g-${g.id}`}
                onFocus={roving.onFocusRow(gkey)} onKeyDown={roving.onKeyDown} onClick={() => toggle(g.id)}>
                <span aria-hidden="true">{isOpen ? '\u25BE' : '\u25B8'}</span>
                <span className="dz-rl-name">{g.title}</span>
                <span className="dz-count-chip">{items.length}</span>
                <ProblemBadge count={errs} />
              </button>
              {isOpen && (
                <ul id={`dz-rl-g-${g.id}`} className="dz-rl-sub" aria-label={g.title}>
                  {items.map(r => <ThingListRow key={thingKey(r.thing)} row={r} current={here(thingKey(r.thing))} roving={roving} onPick={onPick} />)}
                  {items.length === 0 && <li className="dz-rl-hint">None yet<InfoButton label={`About ${g.title.toLowerCase()}`} text={g.empty} /></li>}
                  {!ws.readOnly && <li className="dz-rl-addrow"><button type="button" className="dz-quiet dz-rl-add" onClick={() => ws.commit(g.addLabel, g.add)}>{g.addLabel}</button></li>}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

