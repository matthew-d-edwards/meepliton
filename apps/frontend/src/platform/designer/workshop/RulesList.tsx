// The list on the left of Rules (about 280px): Game start, the Turn (the steps as a picture of the flow, see flow/FlowStrip.tsx), Game end and
// scoring, Turn comfort, then the Index: one fold with chips for When, Values, Questions and Fine-tune (calculations and routines, which a designer
// seldom needs). A step chip accepts moves dragged onto it. New things are added from the Add button in the header, not from here.
import { KeyboardEvent, useEffect, useMemo, useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import type { GameDefinition } from '../../../engine/types'
import * as C from './commands'
import type { DropData } from './dnd'
import { menuTriggerProps, useWorkshop } from './ctx'
import { ProblemBadge, useThingProblems } from './LeftRail'
import { KindIcon } from './icons'
import { Thing, ThingKind, ThingRow, listThings, thingKey } from './model'
import { humanName } from './rules/addWhen'
import { ownerOf } from './blocks/blockModel'
import { Roving, useRovingList } from './useRovingList'
import { FlowStrip } from './flow/FlowStrip'
import { buildFlow } from './flow/flowModel'

/** What the main area of Rules shows. A `thing` is a stage, action, rule, value, question, routine or calculation. */
export type RulesView =
  | { k: 'setup' } | { k: 'end' } | { k: 'comfort' } | { k: 'loose' }
  | { k: 'thing'; thing: Thing }

export const viewKey = (v: RulesView): string => (v.k === 'thing' ? thingKey(v.thing) : `pseudo:${v.k}`)

/** The Index chips. `Fine-tune` holds what a designer rarely needs: routines and calculations. */
type Chip = 'when' | 'values' | 'questions' | 'fine'
const CHIPS: { id: Chip; label: string; kinds: ThingKind[] }[] = [
  { id: 'when', label: 'When', kinds: ['rule'] },
  { id: 'values', label: 'Values', kinds: ['value'] },
  { id: 'questions', label: 'Questions', kinds: ['prompt'] },
  { id: 'fine', label: 'Fine-tune', kinds: ['routine', 'calc'] },
]
const chipOf = (key: string): Chip | null => CHIPS.find(c => c.kinds.some(k => key.startsWith(`${k}:`)))?.id ?? null
const rowName = (r: ThingRow): string => (r.thing.kind === 'rule' ? humanName(r.name) : r.name)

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

function ThingListRow({ row, tag, current, roving, onPick }: { row: ThingRow; tag?: string | null; current: boolean; roving: Roving<HTMLUListElement>; onPick: (v: RulesView) => void }) {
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
        {(t.kind === 'routine' || t.kind === 'calc') && <KindIcon kind={t.kind} />}
        <span className="dz-rl-name">{rowName(row)}</span>
        {tag ? <span className="dz-rl-sum">{tag}</span> : row.summary && t.kind !== 'rule' && <span className="dz-rl-sum">{row.summary}</span>}
        <ProblemBadge count={errors} /><ProblemBadge count={warnings} severity="warning" />
      </button>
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
  const [open, setOpen] = useState(false)
  const [chip, setChip] = useState<Chip>('when')
  const flow = useMemo(() => buildFlow(def), [def])
  const looseCount = def.actions.filter(a => !def.phases.some(p => p.actions?.includes(a.id))).length
  // What a mechanic block wrote is not a loose rule: it shows only under Fine-tune, tagged with the block's name.
  const ownerName = (r: ThingRow): string | null => {
    const list = r.thing.kind === 'rule' ? 'rules' : r.thing.kind === 'value' ? 'vars' : r.thing.kind === 'calc' ? 'functions' : null
    return list ? ownerOf(def, list, r.thing.id)?.kind ?? null : null
  }
  const chipRows = (c: Chip): ThingRow[] => rows.filter(r => (c === 'fine' ? (CHIPS[3].kinds.includes(r.thing.kind) || ownerName(r) !== null) : (CHIPS.find(x => x.id === c)?.kinds ?? []).includes(r.thing.kind) && ownerName(r) === null))
  const shown = chipRows(chip)

  // The Index opens on the chip that holds the current row, so the row can be seen.
  useEffect(() => {
    if (!current) return
    const row = rows.find(r => thingKey(r.thing) === current)
    const c = row && ownerName(row) !== null ? 'fine' : chipOf(current)
    if (c) { setOpen(true); setChip(c) }
  }, [current])

  // Everything with a focus target, in the order shown (the roving tab stop).
  const keys = [
    'pseudo:setup', ...flow.order.map(id => thingKey({ kind: 'stage', id })), 'pseudo:end', 'pseudo:comfort',
    ...(looseCount > 0 ? ['pseudo:loose'] : []),
    'group:index', ...(open ? shown.map(r => thingKey(r.thing)) : []),
  ]
  const roving = useRovingList<HTMLUListElement>(keys)
  const here = (k: string): boolean => current === k
  const errsIn = (c: Chip): number => chipRows(c).reduce((n, r) => n + (ws.problems.get(thingKey(r.thing)) ?? []).filter(d => d.severity === 'error').length, 0)
  const total = rows.filter(r => CHIPS.some(c => c.kinds.includes(r.thing.kind))).length

  return (
    <nav className={`dz-rules-list dz-rl${root.isOver && ws.dragging ? ' dz-drop-over' : ''}`} aria-label="Rules" ref={root.setNodeRef}>
      <ul ref={roving.ref} className="dz-rl-ul">
        <PseudoRow k="setup" label="Game start" summary="setup" current={here('pseudo:setup')} roving={roving} onPick={onPick} />
        <FlowStrip def={def} model={flow} current={current} roving={roving} onPick={t => onPick({ k: 'thing', thing: t })} />
        <UnassignZone />
        <li className="dz-rl-block" role="presentation"><h3 className="dz-rl-title">The whole game</h3></li>
        <PseudoRow k="end" label="Game end and scoring" current={here('pseudo:end')} roving={roving} onPick={onPick} />
        <PseudoRow k="comfort" label="Turn comfort" current={here('pseudo:comfort')} roving={roving} onPick={onPick} />
        {looseCount > 0 && <PseudoRow k="loose" label="Actions not in a stage" summary={String(looseCount)} current={here('pseudo:loose')} roving={roving} onPick={onPick} />}
        <li className="dz-rl-group">
          <button type="button" className="dz-rl-grouphead dz-tap" data-dz-focus="group:index" tabIndex={roving.tabIndex('group:index')} aria-expanded={open} aria-controls="dz-rl-index"
            onFocus={roving.onFocusRow('group:index')} onKeyDown={roving.onKeyDown} onClick={() => setOpen(o => !o)}>
            <span aria-hidden="true">{open ? '\u25BE' : '\u25B8'}</span>
            <span className="dz-rl-name">Index</span>
            <span className="dz-count-chip">{total}</span>
            <ProblemBadge count={CHIPS.reduce((n, c) => n + errsIn(c.id), 0)} />
          </button>
          {open && (
            <div id="dz-rl-index" className="dz-rl-index">
              <div className="dz-rl-chips" role="group" aria-label="Show in the Index">
                {CHIPS.map(c => (
                  <button key={c.id} type="button" className="dz-rl-chip dz-tap" aria-pressed={chip === c.id} onClick={() => setChip(c.id)}>
                    {c.label}<span className="sr-only">, </span><span className="dz-rl-chipn">{chipRows(c.id).length}</span>
                  </button>
                ))}
              </div>
              <ul className="dz-rl-sub" aria-label={CHIPS.find(c => c.id === chip)?.label}>
                {shown.map(r => <ThingListRow key={thingKey(r.thing)} row={r} tag={ownerName(r)} current={here(thingKey(r.thing))} roving={roving} onPick={onPick} />)}
                {shown.length === 0 && <li className="dz-rl-hint">None</li>}
                {chip === 'fine' && !ws.readOnly && (
                  <li className="dz-rl-addrow dz-rl-addpair">
                    <button type="button" className="dz-quiet dz-rl-add" onClick={() => ws.commit('Add a calculation', d => C.addCalc(d))}><span className="sr-only">Add a </span>Calculation</button>
                    <button type="button" className="dz-quiet dz-rl-add" onClick={() => ws.commit('Add a routine', d => C.addRoutine(d))}><span className="sr-only">Add a </span>Routine</button>
                  </li>
                )}
              </ul>
            </div>
          )}
        </li>
      </ul>
    </nav>
  )
}

