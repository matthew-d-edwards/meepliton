// Turn comfort in the Workshop: the game's settings, one stage's way of ending a turn, and one action's "are you sure?".
import { ReactNode, useEffect, useId, useState } from 'react'
import type { ActionDef, ConfirmMode, GameDefinition, PhaseDef } from '../../../engine/types'
import { useDesigner } from '../context'
import { CheckField, SegField, SelectField, TextField } from '../fields'
import { ExprSlot } from '../slots/RuleSlot'
import * as K from './comfort'
import type { Cmd } from './commands'
import { ScriptCard } from './sentence/Cards'
import { baseEnv } from './sentence/env'
import { plainWords, textExpr } from './sentence/plainText'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

const run = (update: Update, cmd: Cmd): void => update(d => cmd(d)?.def ?? d)

/** The "Turn comfort" fold of the game's settings. It opens itself when a menu or the palette points at one of its fields. */
export function ComfortFold({ children, defaultOpen }: { children: ReactNode; defaultOpen: boolean }) {
  const { focusRequest } = useDesigner()
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  useEffect(() => { if (focusRequest && /^meta\.(undo|confirm|endTurn)/.test(focusRequest.path)) setOpen(true) }, [focusRequest])
  return (
    <section className="dz-fold">
      <h3 className="dz-fold-title">
        <button type="button" className="dz-fold-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
          <span aria-hidden="true">{open ? '\u25BE' : '\u25B8'}</span> Turn comfort
        </button>
      </h3>
      {open && <div id={id} className="dz-fold-body">{children}</div>}
    </section>
  )
}

export function ComfortSettings({ def, update }: { def: GameDefinition; update: Update }) {
  const { readOnly } = useDesigner()
  const undo = K.undoOf(def)
  const end = K.gameEndMode(def)
  const stages = K.turnStages(def)
  const confirm = K.confirmOf(def)
  return (
    <div className="dz-form">
      <SegField
        path="meta.undo" label="Players can take moves back" readOnly={readOnly} value={undo}
        hint={K.UNDO_OPTIONS.find(o => o.value === undo)?.hint}
        options={K.UNDO_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
        onChange={v => run(update, d => K.setUndo(d, v))} />
      <SelectField
        path="meta.endTurn" label="How a turn ends"
        value={end ?? 'mixed'}
        hint={end ? K.END_OPTIONS.find(o => o.value === end)?.hint : stages.length === 0 ? 'This game has no turn-based stage yet.' : 'Stages differ. Choose one to give every stage the same way, or set each stage on its own.'}
        options={[...(end ? [] : [{ value: 'mixed' as const, label: stages.length === 0 ? 'No turn-based stage yet' : 'It differs by stage', disabled: true }]), ...K.END_OPTIONS.map(o => ({ value: o.value, label: o.label }))]}
        onChange={v => { if (v !== 'mixed') run(update, d => K.setEndModeAll(d, v)) }} />
      <SelectField
        path="meta.confirm" label={'Ask \u201Care you sure?\u201D before'} value={confirm}
        hint={`${K.CONFIRM_OPTIONS.find(o => o.value === confirm)?.hint ?? ''} To ask before one particular action, open that action and tick \u201CAsk \u2018are you sure?\u2019 first\u201D.`.trim()}
        options={K.CONFIRM_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
        onChange={(v: ConfirmMode) => run(update, d => K.setConfirmMeta(d, v))} />
    </div>
  )
}

/** One stage: how its turns end, what ending early does, and whether it asks before a move that ends the turn.
 * `part="end"` shows only how a turn ends (the "Feel" of a move); the "are you sure?" of a stage stays with the stage. */
export function StageComfort({ def, index: i, update, readOnly, part }: { def: GameDefinition; index: number; update: Update; readOnly: boolean; part?: 'end' }) {
  const ph = def.phases[i]
  const p = `phases[${i}]`
  const upd = (n: PhaseDef): void => update(d => ({ ...d, phases: d.phases.map((x, j) => (j === i ? n : x)) }))
  if (ph.mode === 'simultaneous') return part === 'end' ? null : <p className="dz-hint">Simultaneous: no turn to end</p>
  const mode = K.endModeOf(ph)
  const cur = typeof ph.endTurn === 'object' ? ph.endTurn : undefined
  const ownQuestion = cur?.prompt
  const confirm: ConfirmMode | 'game' = ph.confirm ?? 'game'
  return (
    <>
      <SelectField path={`${p}.endTurn`} label="How a turn ends here" value={mode}
        hint={K.END_OPTIONS.find(o => o.value === mode)?.hint}
        options={K.END_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
        onChange={v => upd(K.withEndMode(ph, v))} />
      {ownQuestion && part !== 'end' && <p className="dz-hint">Own question: {'\u201C'}{ownQuestion}{'\u201D'}</p>}
      {mode === 'anytime' && (
        <ScriptCard path={`${p}.endTurn.do`} label="What ending the turn early does" env={baseEnv(def)} ro={readOnly}
          hint="Runs when a player ends their turn before the rules would have. Usually it passes the turn on."
          value={cur?.do ?? K.DEFAULT_ANYTIME_DO}
          onChange={v => upd({ ...ph, endTurn: { ...(cur ?? { mode: 'manual', anytime: true }), do: v ?? '' } })} />
      )}
      {part !== 'end' && <SelectField path={`${p}.confirm`} label={'Ask \u201Care you sure?\u201D before'} value={confirm}
        options={[{ value: 'game', label: 'As the game says' }, ...K.CONFIRM_OPTIONS.map(o => ({ value: o.value, label: o.label }))]}
        onChange={v => { const n = { ...ph }; if (v === 'game') delete n.confirm; else n.confirm = v; upd(n) }} />}
    </>
  )
}

/** One action: "are you sure?" (the standard question, or its own words), and whether it can be taken back. */
export function ActionComfort({ action: a, index: i, update, readOnly, params }: { def?: GameDefinition; action: ActionDef; index: number; update: Update; readOnly: boolean; params: string[] }) {
  const p = `actions[${i}]`
  const upd = (n: ActionDef): void => update(d => ({ ...d, actions: d.actions.map((x, j) => (j === i ? n : x)) }))
  const asks = a.confirm !== undefined && a.confirm !== false
  const own = asks && a.confirm !== true
  const words = own ? plainWords(a.confirm as string) : null
  return (
    <fieldset className="dz-card dz-comfort" aria-label="Before and after this action">
      <legend className="dz-card-label">Are you sure?</legend>
      <CheckField path={`${p}.confirm`} label={'Ask \u201Care you sure?\u201D first'} readOnly={readOnly} checked={asks}
        onChange={on => { const n = { ...a }; if (on) n.confirm = true; else delete n.confirm; upd(n) }} />
      {asks && (
        <>
          <SegField path={`${p}.confirmKind`} label="The question" readOnly={readOnly} value={own ? 'own' : 'standard'}
            options={[{ value: 'standard', label: 'Standard' }, { value: 'own', label: 'My own words' }]}
            onChange={v => upd({ ...a, confirm: v === 'own' ? textExpr('Are you sure?') : true })} />
          {own && (words !== null
            ? <TextField path={`${p}.confirm`} label="What to ask" value={words} hint="The player answers Yes or No. Nothing happens until they say Yes." onChange={v => upd({ ...a, confirm: textExpr(v) })} />
            : <ExprSlot path={`${p}.confirm`} label="What to ask (rule)" value={a.confirm as string} params={params}
              hint="This question is worked out from the game, so it is shown as a rule. Change it as text or blocks."
              onChange={v => upd({ ...a, confirm: v ?? textExpr('Are you sure?') })} />)}
        </>
      )}
      <CheckField path={`${p}.undo`} label="Can be taken back" readOnly={readOnly}
        checked={a.undo !== false} onChange={on => { const n = { ...a }; if (on) delete n.undo; else n.undo = false; upd(n) }} />
      {a.undo === false && <p className="dz-hint">Final once done</p>}
    </fieldset>
  )
}
