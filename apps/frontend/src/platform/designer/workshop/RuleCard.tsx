// One action in a stage, as a wide card. Collapsed it says in one plain line what the action does; expanded (one at a time)
// it is the full sentence view. Rules that fire when this action is done are listed under it and open in place.
import { ReactNode, useEffect, useId, useState } from 'react'
import { useDraggable } from '@dnd-kit/core'
import type { ActionDef, GameDefinition, RuleDef, Script, Stmt } from '../../../engine/types'
import type { DragData } from './dnd'
import { menuTriggerProps, useWorkshop } from './ctx'
import { ProblemBadge, useThingProblems } from './LeftRail'
import { ActionSentenceView, RuleSentenceView } from './RuleCards'
import { parseText } from './sentence/ast'
import { envForAction, type Env } from './sentence/env'
import { InfoButton } from '../ui'
import { leadStep, sayExpr, sayStepBrief } from './sentence/words'
import type { Thing } from './model'

const lower = (s: string): string => (s ? s[0].toLowerCase() + s.slice(1) : s)

/** The first step of a script in words, and how many steps there are. `null` while it is being read, or when it cannot be said. */
export interface Said { first: string | null; count: number }

function useSaidScript(def: GameDefinition, script: Script | undefined, env: (d: GameDefinition) => Env): Said | null {
  const [said, setSaid] = useState<Said | null>(null)
  const key = typeof script === 'string' ? `t:${script}` : `j:${JSON.stringify(script ?? null)}`
  useEffect(() => {
    let live = true
    const done = (steps: Stmt[] | null): void => {
      if (!live) return
      const next: Said = steps === null ? { first: null, count: -1 } : { first: steps.length > 0 ? sayStepBrief(leadStep(steps) ?? steps[0], env(def)) : null, count: steps.length }
      setSaid(prev => (prev && prev.first === next.first && prev.count === next.count ? prev : next))
    }
    if (script === undefined || script === '' || (Array.isArray(script) && script.length === 0)) done([])
    else if (Array.isArray(script)) done(script)
    else if (typeof script === 'string') void parseText(script, 'script').then(r => done(r.node === null ? null : (r.node as Stmt[])))
    else done(null)
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, def])
  return said
}

/** The condition in words ("it is your turn"), or null. */
function useSaidCond(def: GameDefinition, when: unknown, env: (d: GameDefinition) => Env): string | null {
  const [text, setText] = useState<string | null>(null)
  const key = typeof when === 'string' ? `t:${when}` : `j:${JSON.stringify(when ?? null)}`
  useEffect(() => {
    let live = true
    const done = (node: unknown): void => { if (live) setText(node === null || node === undefined || node === '' ? null : sayExpr(node as Parameters<typeof sayExpr>[0], env(def))) }
    if (when === undefined || when === '') done(null)
    else if (typeof when === 'string') void parseText(when, 'expr').then(r => done(r.node))
    else done(when)
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, def])
  return text
}

/** "Move the chosen card to your hand, and 2 more steps" for a script. */
export function sayScript(said: Said | null): string {
  if (!said) return '\u2026'
  if (said.count < 0) return 'Shown as code.'
  if (said.count === 0 || said.first === null) return 'Does nothing yet.'
  const more = said.count - 1
  return `${said.first}${more > 0 ? `, and ${more} more step${more === 1 ? '' : 's'}` : ''}`
}

/** What an action does, in a line: its first step, and when it is allowed. */
export function useActionSummary(def: GameDefinition, a: ActionDef): { does: string; only: string | null } {
  const env = (d: GameDefinition): Env => envForAction(d, a as { params?: { name: string; label?: string; kind?: string }[] })
  const said = useSaidScript(def, a.effect, env)
  const reqs = a.require ?? []
  const first = useSaidCond(def, reqs[0]?.when, env)
  const only = reqs.length === 0 ? null : first ? `Only if ${lower(first)}${reqs.length > 1 ? `, and ${reqs.length - 1} more` : ''}` : `${reqs.length} condition${reqs.length === 1 ? '' : 's'}`
  return { does: sayScript(said), only }
}

/** One stage line: "When the stage starts: ..." in words, or null when nothing happens. */
export function useStageLine(def: GameDefinition, script: Script | undefined, env: (d: GameDefinition) => Env): string | null {
  const said = useSaidScript(def, script, env)
  if (!said || said.count === 0) return null
  return sayScript(said)
}

function AlsoRule({ def, rule, index, update, readOnly }: { def: GameDefinition; rule: RuleDef; index: number; update: (fn: (d: GameDefinition) => GameDefinition) => void; readOnly: boolean }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const t: Thing = { kind: 'rule', id: rule.id }
  const { errors } = useThingProblems(t)
  return (
    <li className="dz-also-item">
      <button type="button" className="dz-also-btn dz-tap" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
        <span aria-hidden="true">{open ? '\u25BE' : '\u25B8'}</span><span className="dz-also-name">{rule.id}</span><ProblemBadge count={errors} />
      </button>
      {open && <div id={id} className="dz-also-body dz-form"><RuleSentenceView def={def} index={index} update={update} readOnly={readOnly} /></div>}
    </li>
  )
}

export interface ActionCardProps {
  def: GameDefinition
  action: ActionDef
  /** The stage this card sits under, or null when it is in none. */
  stage: string | null
  expanded: boolean
  onToggle: () => void
  update: (fn: (d: GameDefinition) => GameDefinition) => void
  readOnly: boolean
}

export function ActionCard({ def, action: a, stage, expanded, onToggle, update, readOnly }: ActionCardProps) {
  const ws = useWorkshop()
  const t: Thing = { kind: 'action', id: a.id }
  const index = def.actions.findIndex(x => x.id === a.id)
  const bodyId = useId()
  const name = a.label || a.id
  const data: DragData = { type: 'thing', thing: t, label: name, fromStage: stage ?? undefined }
  const drag = useDraggable({ id: `card:${stage ?? 'none'}:${a.id}`, data, disabled: ws.readOnly })
  const { errors, warnings } = useThingProblems(t)
  const summary = useActionSummary(def, a)
  const trigger = menuTriggerProps(ws, t)
  const also = (def.rules ?? []).map((r, i) => ({ r, i })).filter(x => x.r.on === 'acted' && x.r.action === a.id)
  const body: ReactNode = expanded && index >= 0 && (
    <div id={bodyId} className="dz-rcard-body dz-rule-body dz-form">
      <ActionSentenceView def={def} index={index} update={update} readOnly={readOnly} />
      <section className="dz-also" aria-label={`Also when ${name} happens`}>
        <h5 className="dz-also-title">Also when done<InfoButton label="About rules that react to this action" text={<>Other rules can react when this action is done. To add one, use the {'\u22EF'} menu, {'\u201C'}When this is done{'\u201D'}.</>} /></h5>
        {also.length === 0
          ? <p className="dz-hint">None.</p>
          : <ul className="dz-also-list">{also.map(x => <AlsoRule key={x.r.id} def={def} rule={x.r} index={x.i} update={update} readOnly={readOnly} />)}</ul>}
      </section>
    </div>
  )
  return (
    <li className={`dz-rcard${expanded ? ' dz-rcard-open' : ''}${drag.isDragging ? ' dz-dragging' : ''}${errors > 0 ? ' dz-rcard-bad' : ''}`} data-dz-card={a.id}>
      <div className="dz-rcard-head">
        {!readOnly && stage && (
          <button type="button" className="dz-handle dz-rcard-handle dz-tap" ref={drag.setNodeRef} aria-label={`Drag ${name} to another stage`} {...drag.attributes} {...drag.listeners}>
            <span aria-hidden="true">{'\u283F'}</span>
          </button>
        )}
        <h4 className="dz-rcard-title">
          <button type="button" className="dz-rcard-toggle dz-tap" aria-expanded={expanded} aria-controls={bodyId} data-dz-focus={`action:${a.id}`}
            onClick={onToggle} {...trigger}>
            <span className="dz-rcard-chev" aria-hidden="true">{expanded ? '\u25BE' : '\u25B8'}</span>
            <span className="dz-rcard-text">
              <span className="dz-rcard-name">{name}<ProblemBadge count={errors} /><ProblemBadge count={warnings} severity="warning" /></span>
              {!expanded && (
                <>
                  <span className="dz-rcard-line">{summary.does}</span>
                  {summary.only && <span className="dz-rcard-line dz-rcard-only">{summary.only}</span>}
                </>
              )}
            </span>
          </button>
        </h4>
        <button type="button" className="dz-icon-btn dz-rcard-more dz-tap" aria-label={`Actions for ${name}`} aria-haspopup="menu"
          onClick={e => { const r = e.currentTarget.getBoundingClientRect(); ws.openMenu(t, { x: r.left - 200, y: r.bottom }, e.currentTarget) }}><span aria-hidden="true">{'\u22EF'}</span></button>
      </div>
      {body}
    </li>
  )
}
