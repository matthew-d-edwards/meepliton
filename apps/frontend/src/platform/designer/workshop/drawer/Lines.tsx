// The one line of a move, a rule or a start-up step, and the editor it opens in place. A thing's panel and the Rules page both draw their lists
// with these, so a line reads and edits the same wherever you meet it.
import { ReactNode, useMemo } from 'react'
import { useDraggable } from '@dnd-kit/core'
import type { ActionDef, GameDefinition, RuleDef, Script, Stmt } from '../../../../engine/types'
import { VerbBlock } from '../blocks/VerbBlock'
import { ownerOf } from '../blocks/blockModel'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import { ProblemBadge, useThingProblems } from '../LeftRail'
import type { DragData } from '../dnd'
import { Thing } from '../model'
import { MoveCard } from '../rules/MoveCard'
import { neverStops } from '../goesOn'
import { OfferPrompt } from '../OfferPrompt'
import { kindOf } from '../blocks/registry'
import { makeOffered } from '../blocks/moveAsk'
import { RuleSentenceView } from '../RuleCards'
import { Also } from '../Also'
import { fxLines } from '../blocks/moveAsk'
import type { Fx } from '../blocks/mech/move'
import { sayRule, useActionSummary, useRuleTitle, useSaidScript } from '../RuleCard'
import { useSource } from '../sentence/Cards'
import { baseEnv, envForRule } from '../sentence/env'
import { StepList } from '../sentence/Steps'
import { sayStep, sayStepBrief } from '../sentence/words'
import { Glyph } from './Glyph'
import { ThingChips } from './ThingChips'
import './drawer.css'

export type Update = (fn: (d: GameDefinition) => GameDefinition) => void

function Badges({ thing }: { thing: Thing }) {
  const { errors, warnings } = useThingProblems(thing)
  return <><ProblemBadge count={errors} /><ProblemBadge count={warnings} severity="warning" /></>
}

/** Where a move is dragged from, to put it in another step. */
function Handle({ thing, label, stage }: { thing: Thing; label: string; stage: string | null }) {
  const ws = useWorkshop()
  const data: DragData = { type: 'thing', thing, label, fromStage: stage ?? undefined }
  const drag = useDraggable({ id: `card:${stage ?? 'none'}:${thing.id}`, data, disabled: ws.readOnly })
  return <button type="button" className="dz-handle dz-tr-handle dz-tap" ref={drag.setNodeRef} aria-label={`Drag ${label} to another step`} {...drag.attributes} {...drag.listeners}><span aria-hidden="true">{'\u283F'}</span></button>
}

export interface LineProps {
  text: string
  open: boolean
  onToggle: () => void
  /** The arrow to the same line on the Rules page. Not offered on the Rules page itself. */
  onJump?: () => void
  /** The move, rule or other thing the line is: problems show on it, and rename, copy and delete show when it is open. */
  thing?: Thing
  /** The things it works with, as chips under the closed line. */
  chipsOf?: ActionDef | RuleDef
  /** A move that can be dragged to another step; `stage` is the step it sits in. */
  stage?: string | null
  children: ReactNode
}

/** One line: its sentence, and under it, when open, its editor. */
/** A line wraps; its condition ("Only if…") sits on its own second line, never cut. */
export function Mid({ text }: { text: string }) {
  const at = text.indexOf(' \u00B7 Only if ')
  return at < 0 ? <span className="dz-mid">{text}</span> : <span className="dz-mid">{text.slice(0, at)}<span className="dz-mid-only">{text.slice(at + 3)}</span></span>
}

export function Line({ text, open, onToggle, onJump, thing, chipsOf, stage, children, more }: LineProps & { more?: string[] }) {
  const ws = useWorkshop()
  const tools = open && thing && !ws.readOnly
  const name = text.split(' \u2014 ')[0]
  return (
    <li className="dz-tr-item" data-open={open || undefined}>
      <div className="dz-tr-row">
        {stage !== undefined && thing && !ws.readOnly && <Handle thing={thing} label={name} stage={stage} />}
        <button type="button" className="dz-tr-line" aria-expanded={open} title={text} onClick={onToggle} data-dz-focus={thing ? `${thing.kind}:${thing.id}` : undefined}>
          <span className="dz-mid-caret" aria-hidden="true">{open ? '\u25BE' : '\u25B8'} </span><Mid text={text} />
        </button>
        {!open && chipsOf && <ThingChips of={chipsOf} line={thing?.id} />}
        {thing && <Badges thing={thing} />}
        {tools && (
          <>
            <button type="button" className="dz-icon-btn dz-tap" aria-label={`Rename ${name}`} title="Rename (F2)" onClick={() => ws.runEntry({ id: 'rename', label: 'Rename', group: 'change', ui: 'rename' }, thing)}><Glyph name="pencil" /></button>
            <button type="button" className="dz-icon-btn dz-tap" aria-label={`Copy ${name}`} title="Copy (Ctrl+D)" onClick={() => ws.commit('Duplicate', d => C.duplicateThing(d, thing))}><Glyph name="copy" /></button>
            <button type="button" className="dz-icon-btn dz-tap" aria-label={`Delete ${name}`} title="Delete" onClick={() => ws.requestDelete(thing)}><Glyph name="trash" /></button>
          </>
        )}
        {open && onJump && <button type="button" className="dz-icon-btn dz-tr-jump" aria-label="Open in Rules" title="Open in Rules" onClick={onJump}>{'\u2197'}</button>}
      </div>
      {more && <Also lines={more} />}
      {open && <div className="dz-tr-body dz-form">{children}</div>}
    </li>
  )
}

type Open = { open: boolean; onToggle: () => void; update: Update; onJump?: () => void; chips?: boolean; stage?: string | null }

/** A move's editor: the block it was made from, or else its card. The one place that choice is made, wherever the move is opened. */
export function MoveEditor({ id, update }: { id: string; update: Update }) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const o = ownerOf(def, 'actions', id)
  const b = o && kindOf(o.kind)?.group === 'verb' ? o : undefined
  // A move's card is on its own line, not on its roll's.
  const block = b && (b.owns.actions?.length ?? 0) > 1 && !def.actions.find(x => x.id === id)?.input ? undefined : b
  // Switching "Ends turn" off answers "goes on": what ends the go is asked right here, by the same question.
  const open = neverStops(def).find(x => x.moveId === id)
  return block ? <><VerbBlock block={block} />{open && !readOnly && <OfferPrompt key={id} offer={open} yes={(o, a) => { makeOffered(ws, o, a) }} />}</> : <MoveCard def={def} index={def.actions.findIndex(x => x.id === id)} update={update} readOnly={readOnly} />
}

/** A move's line, and its editor when open. */
export function MoveLine({ a, open, onToggle, update, onJump, chips, stage }: Open & { a: ActionDef }) {
  const { def } = useWorkshop()
  const said = useActionSummary(def, a).line
  // A move made by the Move question says itself in the question's words, not its steps.
  const block = ownerOf(def, 'actions', a.id)
  const more = block && a.input ? fxLines(def, (block.set.fx ?? []) as unknown as Fx[]) : []
  const summary = (block && a.input && kindOf(block.kind)?.line?.(def, block.set)) || (more.length > 0 ? '' : said)
  return (
    <Line text={summary ? `${a.label || a.id} \u2014 ${summary}` : a.label || a.id} more={more.length > 0 ? more : undefined} open={open} onToggle={onToggle} onJump={onJump} thing={{ kind: 'action', id: a.id }} chipsOf={chips ? a : undefined} stage={stage}>
      <MoveEditor id={a.id} update={update} />
    </Line>
  )
}

export function RuleLine({ r, open, onToggle, update, onJump, chips }: Open & { r: RuleDef }) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const said = useSaidScript(def, r.do, d => envForRule(d, r))
  const text = `${useRuleTitle(def, r.id)} \u2014 ${sayRule(r, said)}`
  return (
    <Line text={text} open={open} onToggle={onToggle} onJump={onJump} thing={{ kind: 'rule', id: r.id }} chipsOf={chips ? r : undefined}>
      <RuleSentenceView def={def} index={(def.rules ?? []).findIndex(x => x.id === r.id)} update={update} readOnly={readOnly} />
    </Line>
  )
}

/** The game's start-up steps, read and written through one hook. `null` until they are read. */
export function useSetup(update: Update): { steps: Stmt[]; edit: (v: Stmt[]) => void; env: ReturnType<typeof baseEnv> } | null {
  const { def } = useWorkshop()
  const env = useMemo(() => ({ ...baseEnv(def), atStart: true }), [def])
  const { src, edit } = useSource(def.setup, 'script', v => update(d => ({ ...d, setup: v as Script | undefined })), true)
  return src.state === 'ready' ? { steps: src.node as Stmt[], edit: edit as (v: Stmt[]) => void, env } : null
}

/** One start-up step: its sentence, and when open the step's own editor. */
export function SetupLine({ setup, i, open, onToggle, onJump }: { setup: NonNullable<ReturnType<typeof useSetup>>; i: number; open: boolean; onToggle: () => void; onJump?: () => void }) {
  const ws = useWorkshop()
  const { steps, edit, env } = setup
  const st = steps[i]
  if (!st) return null
  return (
    <Line text={st.op === 'foreach' || st.op === 'if' ? sayStepBrief(st, env) : sayStep(st, env)} open={open} onToggle={onToggle} onJump={onJump}>
      <StepList steps={[st]} env={env} ro={ws.readOnly} add={false} onChange={next => edit([...steps.slice(0, i), ...next, ...steps.slice(i + 1)])} />
    </Line>
  )
}
