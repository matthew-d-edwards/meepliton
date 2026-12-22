// One card for every move a player can make: Picks (what the player chooses, in order), Allowed if, Does, and Feel (confirm, drag/key/gesture,
// how the turn ends). The old forms with every field are behind the rule text.
import { useState } from 'react'
import type { ActionDef, ActionParamDef, Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { TextField, uniqueId } from '../../fields'
import { MAX_PARAMS, ParamEditor, isWalk, paramsOf, withParams } from '../../tabs/ParamEditor'
import { ActionFields } from '../../tabs/RulesTab'
import { useRuleText } from '../advanced'
import { ActionComfort } from '../ComfortCard'
import { InputMapping } from '../InputMapping'
import { useSaidExpr } from '../RuleCard'
import { CondCard, ScriptCard } from '../sentence/Cards'
import { conditionStarters } from '../sentence/objectMenu'
import { AddMenu } from '../sentence/Steps'
import { Env, envForAction } from '../sentence/env'
import { HAND, sayStep } from '../sentence/words'
import { FineScope, FineTune } from '../sentence/FineTune'
import './rules.css'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

const KIND_WORDS: Record<string, string> = { pick: 'one thing', pickMany: 'several things', order: 'things in an order', number: 'a number', amounts: 'amounts', text: 'some text' }
const kindWord = (k: string | undefined): string => KIND_WORDS[k ?? 'pick'] ?? 'one thing'

/** What a pick reads as when its list is known: "one of your pieces on Board that has jump landings". */
export function pickPhrase(kind: string | undefined, from: string | null): string {
  if (from === null || from === HAND) return kindWord(kind)
  switch (kind ?? 'pick') {
    case 'pick': return `one of ${from.replace(/^every (\w+)/, (_, w: string) => `the ${w}s`).replace(/^all /, 'the ').replace(/\bthat have\b/g, 'that has').replace(/\bthat are\b/g, 'that is')}`
    case 'pickMany': return `several of ${from}`
    case 'order': return `${from}, in an order`
    default: return kindWord(kind)
  }
}

function Pick({ path, pick: pr, index: k, earlier, env, readOnly, onChange, onRemove }: {
  path: string; pick: ActionParamDef; index: number; earlier: ActionParamDef[]; env: Env; readOnly: boolean
  onChange: (p: ActionParamDef) => void; onRemove: () => void
}) {
  const kind = pr.kind ?? 'pick'
  // A pick that still needs its first answer opens by itself once; after that it opens and closes only by hand.
  const [startOpen] = useState(() => (pr.from === undefined || pr.from === '') && (pr.start === undefined || pr.start === ''))
  const lists = kind === 'pick' || kind === 'pickMany' || (kind === 'order' && !isWalk(pr))
  const from = useSaidExpr(lists && pr.from !== undefined && pr.from !== '' ? pr.from : undefined, env)
  return (
    <li className="dz-ru-pick">
      <details open={startOpen}>
        <summary className="dz-ru-pick-sum">
          <span className="dz-ru-n" aria-hidden="true">{k + 1}</span>
          <span className="dz-ru-pick-text">
            <span className="dz-ru-pick-name">{pr.label || 'Choice'}</span><span className="dz-ru-kind">: {pickPhrase(pr.kind, from)}</span>
          </span>
        </summary>
        <div className="dz-ru-pick-body">
          <ParamEditor path={path} param={pr} earlier={earlier} onChange={onChange} />
          {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={onRemove}>Remove<span className="sr-only"> pick {pr.label || pr.name}</span></button>}
        </div>
      </details>
    </li>
  )
}

/** A move still called "New action" takes its name from its first step: "Move Piece to Pile". */
function nameFromStep(step: Stmt, env: Env): string {
  const words = sayStep(step, env).replace(/[.:]+$/, '').split(/\s+/).filter(Boolean).slice(0, 5).join(' ')
  return words === '' ? 'New action' : words.charAt(0).toUpperCase() + words.slice(1)
}

type Req = { when: Expr; message: string }

/** "Only if": the tests that must hold before a move can be made, and the one menu that adds another. A move made by a tile and a move written by hand show the same list. */
export function OnlyIf({ path, env, readOnly, reqs, onChange }: { path: string; env: Env; readOnly: boolean; reqs: Req[]; onChange: (f: (cur: Req[]) => Req[]) => void }) {
  return (
    <>
      {reqs.map((r, k) => (
        <div key={k} className="dz-ru-req">
          <CondCard path={`${path}[${k}].when`} label={k === 0 ? 'Only if' : 'And only if'} env={env} ro={readOnly} value={r.when}
            onChange={v => onChange(cur => cur.map((x, j) => (j === k ? { ...x, when: v ?? '' } : x)))} />
          <div className="dz-ru-reqfoot">
            <TextField path={`${path}[${k}].message`} label="If not, say" value={r.message} onChange={v => onChange(cur => cur.map((x, j) => (j === k ? { ...x, message: v } : x)))} />
            {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onChange(cur => cur.filter((_, j) => j !== k))}>Remove<span className="sr-only"> condition {k + 1}</span></button>}
          </div>
        </div>
      ))}
      {!readOnly && (
        <div className="dz-ru-addrow">
          <AddMenu plain label={reqs.length === 0 ? 'Add \u201Conly if\u201D' : 'Add another'} name={reqs.length === 0 ? undefined : 'Add another condition'} title="Only if" starters={conditionStarters(env)} ro={readOnly}
            onPick={when => onChange(cur => [...cur, { when, message: 'You cannot do that now.' }])} />
        </div>
      )}
    </>
  )
}

export function MoveCard({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const a = def.actions[i]
  const p = `actions[${i}]`
  const upd = (n: ActionDef): void => update(d => ({ ...d, actions: d.actions.map((x, j) => (j === i ? n : x)) }))
  // A change made from inside a sentence goes onto the move as it is when it lands: a new pick made from a menu must not be lost.
  const patch = (f: (cur: ActionDef) => ActionDef): void => update(d => ({ ...d, actions: d.actions.map((x, j) => (j === i ? f(x) : x)) }))
  const env = envForAction(def, a as { params?: { name: string; label?: string; kind?: string }[] })
  const ruleText = useRuleText()
  const picks = paramsOf(a)
  const names = picks.map(x => x.name).filter(Boolean)
  const reqs = a.require ?? []
  const stageIdx = def.phases.map((ph, k) => ({ ph, k })).filter(x => x.ph.actions?.includes(a.id))
  return (
    <FineScope><div className="dz-ru">
      <TextField path={`${p}.label`} label="Name" value={a.label} onChange={v => upd({ ...a, label: v })} />
      {stageIdx.length === 0 && <p className="dz-ru-note">In no stage yet</p>}

      <section className="dz-card dz-ru-picks" aria-label="Player chooses">
        <h4 className="dz-card-label">Player chooses</h4>
        {picks.length === 0 && <p className="dz-ru-none">Nothing: just a button</p>}
        {picks.length > 0 && (
          <ol className="dz-ru-picklist">
            {picks.map((pr, k) => (
              <Pick key={k} path={`${p}.params[${k}]`} pick={pr} index={k} earlier={picks.slice(0, k)} env={env} readOnly={readOnly}
                onChange={n => upd(withParams(a, picks.map((x, j) => (j === k ? n : x))))}
                onRemove={() => upd(withParams(a, picks.filter((_, j) => j !== k)))} />
            ))}
          </ol>
        )}
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm dz-tap dz-ru-add" disabled={picks.length >= MAX_PARAMS}
            onClick={() => upd(withParams(a, [...picks, { name: uniqueId('choice', names), label: '', from: '' }]))}>Add a choice</button>
        )}
      </section>

      <OnlyIf path={`${p}.require`} env={env} readOnly={readOnly} reqs={reqs} onChange={f => patch(cur => ({ ...cur, require: f(cur.require ?? []) }))} />

      <ScriptCard path={`${p}.effect`} label="Does" env={env} ro={readOnly} value={a.effect} onChange={v => patch(cur => ({ ...cur, effect: v ?? [], ...(cur.label === 'New action' && Array.isArray(v) && v.length > 0 ? { label: nameFromStep(v[0], env) } : {}) }))} />

      {ruleText && (
        <details className="dz-ru-feel">
          <summary>Ask first, keys</summary>
          <div className="dz-ru-feel-body">
            <ActionComfort def={def} action={a} index={i} update={update} readOnly={readOnly} params={env.params.map(x => x.name)} />
            <InputMapping def={def} action={a} index={i} update={update} readOnly={readOnly} />
          </div>
        </details>
      )}

      <FineTune focusPath={`${p}.effect`}><ActionFields def={def} index={i} update={update} picks={false} /></FineTune>
    </div></FineScope>
  )
}
