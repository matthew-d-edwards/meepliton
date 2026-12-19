// One card for every move a player can make: Picks (what the player chooses, in order), Allowed if, Does, and Feel (confirm, drag/key/gesture,
// how the turn ends). The old forms with every field are behind Fine-tune.
import { useEffect, useState } from 'react'
import type { ActionDef, ActionParamDef, Expr, GameDefinition } from '../../../../engine/types'
import { TextField, uniqueId } from '../../fields'
import { MAX_PARAMS, ParamEditor, isWalk, paramsOf, withParams } from '../../tabs/ParamEditor'
import { ActionFields } from '../../tabs/RulesTab'
import { ActionComfort, StageComfort } from '../ComfortCard'
import { InputMapping } from '../InputMapping'
import { PickFrom, boardLists, readList } from '../PickFrom'
import { parseText } from '../sentence/ast'
import { CondCard, ScriptCard } from '../sentence/Cards'
import { Env, envForAction } from '../sentence/env'
import { nounOfFrom } from '../sentence/picks'
import { HAND, sayExpr } from '../sentence/words'
import { FineScope, FineTune } from '../sentence/FineTune'
import './rules.css'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

const KIND_WORDS: Record<string, string> = { pick: 'one thing', pickMany: 'several things', order: 'things in an order', number: 'a number', amounts: 'amounts', text: 'some text' }
const kindWord = (k: string | undefined): string => KIND_WORDS[k ?? 'pick'] ?? 'one thing'

/** A list that is just a place ("Hand") or one of your own places ("me.hand"), or a typed short list: the picker already says it. */
function isPlain(def: GameDefinition, from: Expr | undefined): boolean {
  if (from === undefined || from === '') return true
  if (typeof from !== 'string') return false
  const t = from.trim()
  if (def.zones.some(z => z.id === t && z.scope === 'shared')) return true
  if (boardLists(def).some(b => b.value === t) || (def.boards ?? []).some(b => b.id === t)) return true
  const own = /^me\.(\w+)$/.exec(t)
  if (own && def.zones.some(z => z.id === own[1] && z.scope === 'player')) return true
  return /^\[.*\]$/s.test(t)
}

/** An expression in plain words, once the server has read it; "worked out by hand" when words do not exist, null while reading. */
function useSaid(expr: Expr | undefined, env: Env): string | null {
  const [text, setText] = useState<string | null>(null)
  const key = typeof expr === 'string' ? `t:${expr}` : `j:${JSON.stringify(expr ?? null)}`
  useEffect(() => {
    let live = true
    const done = (node: Expr | null): void => { if (live) setText(node === null ? HAND : sayExpr(node, env)) }
    if (expr === undefined || expr === '') setText(null)
    else if (typeof expr === 'string') void parseText(expr, 'expr').then(r => done(r.node as Expr | null))
    else done(expr)
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return text
}

/** Where a pick's choices come from, in words. */
function fromWords(def: GameDefinition, from: Expr | undefined, said: string | null): string | null {
  if (from === undefined || from === '') return null
  if (typeof from === 'string') {
    const t = from.trim()
    const z = def.zones.find(x => x.id === t && x.scope === 'shared')
    if (z) return z.label || z.id
    const bl = boardLists(def).find(b => b.value === t)
    if (bl) return bl.label.toLowerCase()
    const own = /^me\.(\w+)$/.exec(t)
    const oz = own ? def.zones.find(x => x.id === own[1] && x.scope === 'player') : undefined
    if (oz) return `your ${(oz.label || oz.id).toLowerCase()}`
    const list = readList(t)
    if (list) return list.join(', ')
  }
  return said ?? '\u2026'
}

function Pick({ def, path, pick: pr, index: k, earlier, env, readOnly, onChange, onRemove }: {
  def: GameDefinition; path: string; pick: ActionParamDef; index: number; earlier: ActionParamDef[]; env: Env; readOnly: boolean
  onChange: (p: ActionParamDef) => void; onRemove: () => void
}) {
  const kind = pr.kind ?? 'pick'
  // A pick that still needs its first answer opens by itself once; after that it opens and closes only by hand.
  const [startOpen] = useState(() => (pr.from === undefined || pr.from === '') && (pr.start === undefined || pr.start === ''))
  const lists = kind === 'pick' || kind === 'pickMany' || (kind === 'order' && !isWalk(pr))
  const said = useSaid(lists && !isPlain(def, pr.from) ? pr.from : undefined, env)
  const from = lists ? fromWords(def, pr.from, said) : null
  return (
    <li className="dz-ru-pick">
      <details open={startOpen}>
        <summary className="dz-ru-pick-sum">
          <span className="dz-ru-n" aria-hidden="true">{k + 1}</span>
          <span className="dz-ru-pick-text">
            <span className="dz-ru-pick-name">{pr.label || 'Choice'}<span className="dz-ru-kind"> {kindWord(pr.kind)}</span></span>
            {from !== null && <span className="dz-ru-pick-from">{from === HAND ? 'Choices are worked out by hand' : `from ${from}`}</span>}
          </span>
        </summary>
        <div className="dz-ru-pick-body">
          <ParamEditor path={path} param={pr} earlier={earlier} onChange={onChange}
            fromSlot={put => {
              // An unnamed pick is named from what it picks from ("Card"), in the same change.
              const set = (v: Expr | undefined): void => { const n = pr.label ? null : nounOfFrom(v, def); if (n) onChange({ ...pr, from: v ?? '', label: n }); else put(v) }
              return isPlain(def, pr.from)
              ? <PickFrom path={`${path}.from`} def={def} value={pr.from} params={earlier.map(x => x.name)} readOnly={readOnly} onChange={set} />
              : (
                <div className="dz-field">
                  <span className="dz-label">Choices come from</span>
                  <p className="dz-ru-said">{said ?? '\u2026'}</p>
                  <FineTune><PickFrom path={`${path}.from`} def={def} value={pr.from} params={earlier.map(x => x.name)} readOnly={readOnly} onChange={set} /></FineTune>
                </div>
              )
            }} />
          {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={onRemove}>Remove<span className="sr-only"> pick {pr.label || pr.name}</span></button>}
        </div>
      </details>
    </li>
  )
}

export function MoveCard({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const a = def.actions[i]
  const p = `actions[${i}]`
  const upd = (n: ActionDef): void => update(d => ({ ...d, actions: d.actions.map((x, j) => (j === i ? n : x)) }))
  const env = envForAction(def, a as { params?: { name: string; label?: string; kind?: string }[] })
  const picks = paramsOf(a)
  const names = picks.map(x => x.name).filter(Boolean)
  const reqs = a.require ?? []
  const stageIdx = def.phases.map((ph, k) => ({ ph, k })).filter(x => x.ph.actions?.includes(a.id))
  return (
    <FineScope><div className="dz-ru">
      <TextField path={`${p}.label`} label="Button text" value={a.label} onChange={v => upd({ ...a, label: v })} />
      {stageIdx.length === 0 && <p className="dz-ru-note">In no stage yet</p>}

      <section className="dz-card dz-ru-picks" aria-label="Picks">
        <h4 className="dz-card-label">Picks</h4>
        {picks.length === 0 && <p className="dz-ru-none">None: just a button</p>}
        {picks.length > 0 && (
          <ol className="dz-ru-picklist">
            {picks.map((pr, k) => (
              <Pick key={k} def={def} path={`${p}.params[${k}]`} pick={pr} index={k} earlier={picks.slice(0, k)} env={env} readOnly={readOnly}
                onChange={n => upd(withParams(a, picks.map((x, j) => (j === k ? n : x))))}
                onRemove={() => upd(withParams(a, picks.filter((_, j) => j !== k)))} />
            ))}
          </ol>
        )}
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm dz-tap dz-ru-add" disabled={picks.length >= MAX_PARAMS}
            onClick={() => upd(withParams(a, [...picks, { name: uniqueId('choice', names), label: '', from: '' }]))}>Add a pick</button>
        )}
      </section>

      {reqs.map((r, k) => (
        <div key={k} className="dz-ru-req">
          <CondCard path={`${p}.require[${k}].when`} label={k === 0 ? 'Allowed if' : 'And if'} env={env} ro={readOnly} value={r.when}
            onChange={v => upd({ ...a, require: reqs.map((x, j) => (j === k ? { ...x, when: v ?? '' } : x)) })} />
          <div className="dz-ru-reqfoot">
            <TextField path={`${p}.require[${k}].message`} label="If not, say" value={r.message} onChange={v => upd({ ...a, require: reqs.map((x, j) => (j === k ? { ...x, message: v } : x)) })} />
            {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => upd({ ...a, require: reqs.filter((_, j) => j !== k) })}>Remove<span className="sr-only"> condition {k + 1}</span></button>}
          </div>
        </div>
      ))}
      {!readOnly && (
        <div className="dz-ru-addrow">
          <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => upd({ ...a, require: [...reqs, { when: '', message: 'You cannot do that now.' }] })}>
            {reqs.length === 0 ? 'Add \u201Callowed if\u201D' : <>Add another<span className="sr-only"> condition</span></>}
          </button>
        </div>
      )}

      <ScriptCard path={`${p}.effect`} label="Does" env={env} ro={readOnly} value={a.effect} onChange={v => upd({ ...a, effect: v ?? [] })} />

      <details className="dz-ru-feel">
        <summary>Feel</summary>
        <div className="dz-ru-feel-body">
          <ActionComfort def={def} action={a} index={i} update={update} readOnly={readOnly} params={env.params.map(x => x.name)} />
          <InputMapping def={def} action={a} index={i} update={update} readOnly={readOnly} />
          {stageIdx.map(x => <StageComfort key={x.k} part="end" def={def} index={x.k} update={update} readOnly={readOnly} />)}
        </div>
      </details>

      <FineTune focusPath={`${p}.effect`}><ActionFields def={def} index={i} update={update} picks={false} /></FineTune>
    </div></FineScope>
  )
}
