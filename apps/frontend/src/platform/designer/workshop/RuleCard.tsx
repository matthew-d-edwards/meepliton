// One action in a stage, as a wide card. Collapsed it says in one plain line what the action does; expanded (one at a time)
// it is the full sentence view. Rules that react to things are in the Index of Rules.
import { ReactNode, useEffect, useId, useState } from 'react'
import { useDraggable } from '@dnd-kit/core'
import type { ActionDef, Expr, GameDefinition, RuleDef, Script, Stmt } from '../../../engine/types'
import type { DragData } from './dnd'
import { menuTriggerProps, useWorkshop } from './ctx'
import { ProblemBadge, useThingProblems } from './LeftRail'
import { ActionSentenceView } from './RuleCards'
import { andList, keyOf, parseText } from './sentence/ast'
import { envForAction, envForRule, type Env } from './sentence/env'
import { choiceOf, eventPhrase, readEvent } from './rules/events'
import { humanName } from './rules/addWhen'
import { Said } from './sentence/Slots'
import { pickWords, sayCondBrief, sayLead } from './sentence/words'
import { Glyph } from './drawer/Glyph'
import { ThingChips } from './drawer/ThingChips'
import type { Thing } from './model'

/** What a sentence calls each of the move's picks. */
const pickNames = (env: Env): string[] => env.params.filter(p => p.kind !== 'amounts').map(p => pickWords(p.label)).filter(n => !n.startsWith('the '))
const lower = (s: string): string => (s ? s[0].toLowerCase() + s.slice(1) : s)

/** The first step of a script in words, and how many steps there are. `null` while it is being read, or when it cannot be said. */
export interface Said { first: string | null; count: number }

export function useSaidScript(def: GameDefinition, script: Script | undefined, env: (d: GameDefinition) => Env): Said | null {
  const [said, setSaid] = useState<Said | null>(null)
  const key = typeof script === 'string' ? `t:${script}` : `j:${JSON.stringify(script ?? null)}`
  useEffect(() => {
    let live = true
    const done = (steps: Stmt[] | null): void => {
      if (!live) return
      const next: Said = steps === null ? { first: null, count: -1 } : { first: steps.length > 0 ? sayLead(steps, env(def)) : null, count: steps.length }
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
    const done = (node: unknown): void => { if (live) setText(node === null || node === undefined || node === '' ? null : sayCondBrief(node as Parameters<typeof sayCondBrief>[0], env(def))) }
    if (when === undefined || when === '') done(null)
    else if (typeof when === 'string') void parseText(when, 'expr').then(r => done(r.node))
    else done(when)
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, def])
  return text
}

/** The conditions of rules, as trees (a condition written as text is read by the server). */
function useParsed(conds: unknown[]): (Expr | null | undefined)[] | null {
  const [nodes, setNodes] = useState<(Expr | null | undefined)[] | null>(null)
  const key = JSON.stringify(conds)
  useEffect(() => {
    let live = true
    void Promise.all(conds.map(c => (c === undefined || c === '' ? Promise.resolve(undefined) : typeof c === 'string' ? parseText(c, 'expr').then(r => r.node as Expr | null) : Promise.resolve(c as Expr)))).then(n => { if (live) setNodes(n) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return nodes
}

/**
 * A rule's title: its name, and when another rule starts from the same event and the name is just the event's words, the part of its
 * condition that tells them apart ("When a piece lands on Board, if the piece that moved is on row 1").
 */
export function useRuleTitle(def: GameDefinition, id: string): string {
  const rule = (def.rules ?? []).find(r => r.id === id)
  const base = humanName(id)
  const read = rule ? readEvent(def, rule) : null
  const phraseOf = (r: RuleDef): string | null => { const e = readEvent(def, r); return e.id === 'other' ? null : eventPhrase(def, choiceOf(e)) }
  const phrase = rule ? phraseOf(rule) : null
  const stem = base.replace(/ (copy|\d+)$/i, '')
  const twins = phrase !== null && stem.toLowerCase() === `when ${phrase}`.toLowerCase() ? (def.rules ?? []).filter(o => o.id !== id && phraseOf(o) === phrase) : []
  const nodes = useParsed(twins.length > 0 && rule ? [read?.rest, ...twins.map(t => readEvent(def, t).rest)] : [])
  if (!rule || nodes === null || nodes.length === 0 || !nodes[0]) return base
  const theirs = new Set(nodes.slice(1).flatMap(n => (n ? andList(n) : [])).map(keyOf))
  const part = andList(nodes[0]).find(n => !theirs.has(keyOf(n)))
  return part ? `${stem}, if ${sayCondBrief(part, envForRule(def, rule))}` : base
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
export function useActionSummary(def: GameDefinition, a: ActionDef): { does: string; only: string | null; names: string[] } {
  const env = (d: GameDefinition): Env => envForAction(d, a as { params?: { name: string; label?: string; kind?: string }[] })
  const said = useSaidScript(def, a.effect, env)
  const reqs = a.require ?? []
  const first = useSaidCond(def, reqs[0]?.when, env)
  const names = pickNames(env(def))
  const only = reqs.length === 0 ? null : first ? `Only if ${names.some(n => first.startsWith(n)) ? first : lower(first)}${reqs.length > 1 ? `, and ${reqs.length - 1} more` : ''}` : `${reqs.length} condition${reqs.length === 1 ? '' : 's'}`
  return { does: sayScript(said), only, names }
}

/** One stage line: "When the stage starts: ..." in words, or null when nothing happens. */
export function useStageLine(def: GameDefinition, script: Script | undefined, env: (d: GameDefinition) => Env): string | null {
  const said = useSaidScript(def, script, env)
  if (!said || said.count === 0) return null
  return sayScript(said)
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
  const body: ReactNode = expanded && index >= 0 && (
    <div id={bodyId} className="dz-rcard-body dz-rule-body dz-form">
      <ActionSentenceView def={def} index={index} update={update} readOnly={readOnly} />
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
                  <span className="dz-rcard-line"><Said text={summary.does} names={summary.names} /></span>
                  {summary.only && <span className="dz-rcard-line dz-rcard-only"><Said text={summary.only} names={summary.names} /></span>}
                </>
              )}
            </span>
          </button>
        </h4>
        {!readOnly && <button type="button" className="dz-icon-btn dz-tap" aria-label={`Delete ${name}`} title="Delete (Delete key)" onClick={() => ws.requestDelete(t)}><Glyph name="trash" /></button>}
      </div>
      {!expanded && <ThingChips of={a} line={a.id} />}
      {body}
    </li>
  )
}
