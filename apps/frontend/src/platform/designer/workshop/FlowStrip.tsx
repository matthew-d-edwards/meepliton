import { KeyboardEvent } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import type { ActionDef, PhaseDef } from '../../../engine/types'
import type { DragData, DropData } from './dnd'
import { menuTriggerProps, useWorkshop } from './ctx'
import { KindIcon } from './icons'
import { ProblemBadge, useThingProblems } from './LeftRail'
import { Thing, sameThing } from './model'

function ActionChip({ action, stage }: { action: ActionDef; stage: PhaseDef }) {
  const ws = useWorkshop()
  const t: Thing = { kind: 'action', id: action.id }
  const data: DragData = { type: 'thing', thing: t, label: action.label || action.id, fromStage: stage.id }
  const drag = useDraggable({ id: `chip:${stage.id}:${action.id}`, data, disabled: ws.readOnly })
  const { errors } = useThingProblems(t)
  const selected = sameThing(ws.selected, t)
  const trigger = menuTriggerProps(ws, t)
  return (
    <li className={`dz-chip-action${selected ? ' dz-row-selected' : ''}${drag.isDragging ? ' dz-dragging' : ''}`}>
      <button type="button" className="dz-chip-btn dz-tap" ref={drag.setNodeRef} {...drag.attributes} {...drag.listeners}
        aria-label={`${action.label || action.id}, action in ${stage.label || stage.id}${errors ? `, ${errors} problem${errors === 1 ? '' : 's'}` : ''}${selected ? ', selected' : ''}`}
        onClick={() => ws.select(t)} {...trigger}
        onKeyDown={e => { (drag.listeners?.onKeyDown as ((ev: KeyboardEvent) => void) | undefined)?.(e); if (!e.defaultPrevented) trigger.onKeyDown(e) }}>
        <KindIcon kind="action" /><span>{action.label || action.id}</span><ProblemBadge count={errors} />
      </button>
    </li>
  )
}

function StageChip({ stage, index, total }: { stage: PhaseDef; index: number; total: number }) {
  const ws = useWorkshop()
  const t: Thing = { kind: 'stage', id: stage.id }
  const dragData: DragData = { type: 'thing', thing: t, label: stage.label || stage.id }
  const drag = useDraggable({ id: `stage:${stage.id}`, data: dragData, disabled: ws.readOnly })
  const dropData: DropData = { type: 'thing', thing: t }
  const drop = useDroppable({ id: `drop:stage:${stage.id}`, data: dropData })
  const unassign = useDroppable({ id: `unassign:${stage.id}`, data: { type: 'unassign', stage: stage.id } satisfies DropData })
  const { errors } = useThingProblems(t)
  const selected = sameThing(ws.selected, t)
  const trigger = menuTriggerProps(ws, t)
  const actions = (stage.actions ?? []).map(id => ws.def.actions.find(a => a.id === id)).filter((a): a is ActionDef => !!a)
  const draggingAction = ws.dragging?.kind === 'action'
  return (
    <li className={`dz-stage${selected ? ' dz-row-selected' : ''}${drop.isOver && ws.dragging ? ' dz-drop-over' : ''}${drag.isDragging ? ' dz-dragging' : ''}`} ref={drop.setNodeRef} aria-label={`Stage ${index + 1} of ${total}: ${stage.label || stage.id}`}>
      <div className="dz-stage-head">
        {!ws.readOnly && (
          <button type="button" className="dz-handle dz-tap" ref={drag.setNodeRef} aria-label={`Drag stage ${stage.label || stage.id}`} {...drag.attributes} {...drag.listeners}>
            <span aria-hidden="true">{'\u283F'}</span>
          </button>
        )}
        <button type="button" className="dz-stage-main dz-tap" onClick={() => ws.select(t)} {...trigger}>
          <span className="dz-stage-num" aria-hidden="true">{index + 1}</span>
          <span className="dz-row-name">{stage.label || stage.id}</span>
          {stage.mode === 'simultaneous' && <span className="dz-tag">at once</span>}
          {stage.timeLimit !== undefined && <span className="dz-tag">timed</span>}
          <ProblemBadge count={errors} />
        </button>
        <button type="button" className="dz-icon-btn dz-tap" aria-label={`Actions for stage ${stage.label || stage.id}`} aria-haspopup="menu"
          onClick={e => { const r = e.currentTarget.getBoundingClientRect(); ws.openMenu(t, { x: r.left - 200, y: r.top - 320 }, e.currentTarget) }}><span aria-hidden="true">{'\u22EF'}</span></button>
      </div>
      <ul className="dz-stage-actions" aria-label={`Actions allowed in ${stage.label || stage.id}`}>
        {actions.map(a => <ActionChip key={a.id} action={a} stage={stage} />)}
        {actions.length === 0 && <li className="dz-hint dz-empty-row">Players cannot do anything here yet. Drop an action here, or use the {'\u22EF'} menu.</li>}
      </ul>
      {draggingAction && (
        <div ref={unassign.setNodeRef} className={`dz-unassign${unassign.isOver ? ' dz-drop-over' : ''}`}>Drop here to take it out of {stage.label || stage.id}</div>
      )}
    </li>
  )
}

export function FlowStrip() {
  const ws = useWorkshop()
  const root = useDroppable({ id: 'drop:flow', data: { type: 'root', area: 'flow' } satisfies DropData })
  const stages = ws.def.phases
  return (
    <section className={`dz-flow${root.isOver && ws.dragging ? ' dz-drop-over' : ''}`} aria-labelledby="dz-flow-h" ref={root.setNodeRef}>
      <div className="dz-flow-head">
        <h2 id="dz-flow-h" className="dz-region-title">Flow of play</h2>
      </div>
      {stages.length === 0 ? (
        <p className="dz-hint dz-flow-empty">There are no stages yet, so players cannot do anything. Add a stage from the Add list, or use the game menu.</p>
      ) : (
        <ol className="dz-stages" aria-label="Stages, in the order they start" tabIndex={0}>
          {stages.map((s, i) => <StageChip key={s.id} stage={s} index={i} total={stages.length} />)}
          <li className="dz-stage-end" aria-hidden="true">{'\u2192'} end</li>
        </ol>
      )}
    </section>
  )
}
