// Steps and conditions as sentences. A node this file cannot say in plain words is left exactly as it is and shown as a code line.
import { ReactNode, useContext, useMemo, useRef, useState } from 'react'
import type { Expr, Lambda, Stmt } from '../../../../engine/types'
import { Anchor, Picker } from '../Picker'
import { fromStarters } from '../pickerModel'
import { makeThing } from '../MakePrompt'
import { WorkshopContext } from '../ctx'
import {
  andJoin, andList, assign, bin, call, get, isBin, isCall, isGet, isLambda, isLit, isNot, isNothing, isRef, isSomething, keyOf, lambda, lit, not, orJoin, orList, readEmptiness, ref,
} from './ast'
import { Starter, conditionStarters, defaultCondition, freshName, stepStarters } from './objectMenu'
import * as C from '../commands'
import { Env, choicesFor, describe, inputKindsOf, playerish, userCall, valueNameOf, withNumber, withPiece, withPlayer, withRemembered } from './env'
import { plainWords } from './plainText'
import { FoldItem } from './fold'
import { FormulaSlot, ListSlot, formulaCondition, PatternSlot, PickSlot, ValueSlot, bindElem, classify, elemKindOf, isFormula, isList, rememberOf } from './Formula'
import { DraftInput, openNextValueMenu } from './Slots'
import { SlotType, firstValueFor, testOptions, typeOf } from './slotTypes'
import { MessageEditor, readMessage, writeMessage } from './LogMessage'
import { hasPhrase, sayCond, sayExpr, sayStep, spaced } from './words'
import { rolledBy } from './dice'
import { generalNoun, itemsOf, nounsAt, tokensIn } from './picks'
import { Deal, Draw, Track, readDealTo, readDraw, readFaceUp, readEachPainted, readPainted, readPattern, readTop, readTrack, writeDeal, writeDraw, writeTrack } from './patterns'

type Set<T> = (n: T) => void

/** How many times a name is used as a value inside a step. */
function mentions(v: unknown, name: string): number {
  if (Array.isArray(v)) return v.reduce<number>((n, x) => n + mentions(x, name), 0)
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return (o.op === 'ref' && o.name === name ? 1 : 0) + Object.values(o).reduce<number>((n, x) => n + mentions(x, name), 0)
  }
  return 0
}

/** A rule said in plain words only: read it here, change it in the rule text (More menu). */
function WordsLine({ text }: { text: string }) {
  return (
    <span className="dz-wordsline">
      <span className="dz-tag dz-wordstag">Read only</span>
      <span className="dz-words">{text}</span>
      <span className="sr-only"> This is read-only. Change it in the rule text (More menu).</span>
    </span>
  )
}

/** One part of a sentence that is shown in words and cannot be changed in place. */
export function Chip({ e, env }: { e: Expr; env: Env }) {
  const fold = useContext(FoldItem)
  if (fold && isRef(e, fold.name)) return <>{fold.each}</>
  return <span className="dz-chipwords">{sayExpr(e, env)}<span className="sr-only"> (read-only: change it in the rule text (More menu))</span></span>
}

// ── Add menus ────────────────────────────────────────────────────────────────

export function AddMenu<T>({ label, title, starters, onPick, onSpecial, ro, small, name, plain }: { label: string; /** The label alone, without the "+" before it ("or", "and"). */ plain?: boolean; title: string; starters: Starter<T>[]; onPick: (n: T) => void; /** An entry that is not a plain step (it opens a section, or needs a pick made first): true when handled. */ onSpecial?: (s: Starter<T>) => boolean; ro: boolean; small?: boolean; name?: string }) {
  const [at, setAt] = useState<Anchor | null>(null)
  const [start, setStart] = useState('')
  const nodes = useMemo(() => fromStarters(starters), [starters])
  if (ro) return null
  return (
    <>
      <button type="button" className={`btn btn-secondary btn-sm dz-tap dz-addstep${small ? ' dz-addstep-small' : ''}`} aria-haspopup="listbox" aria-expanded={at !== null} aria-label={name}
        onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setStart(''); setAt({ x: r.left, y: r.bottom + 4 }) }}>
        {!plain && <span aria-hidden="true">+ </span>}{label}
      </button>
      {at && (
        <Picker key={start} title={title} nodes={nodes} at={at} startQuery={start} onClose={() => setAt(null)}
          onPick={n => {
            const s = n.value
            // A verb the game lacks the thing for: the thing is added, and the list opens again on that verb.
            if (s.adds && onSpecial?.(s)) { setStart(s.label.split(' \u2014 ')[0]); return }
            setAt(null); if (onSpecial?.(s)) return
            if (s.opensValue) openNextValueMenu(); if (s.make) onPick(s.make()) }} />
      )}
    </>
  )
}

// ── Conditions ───────────────────────────────────────────────────────────────

const ARITH = [{ op: '+', label: 'plus' }, { op: '-', label: 'minus' }, { op: '*', label: 'times' }, { op: '/', label: 'divided by' }, { op: '%', label: 'remainder' }]
const COMPARE_OPS = ['==', '!=', '<', '<=', '>', '>=']
const COMPARE_LABEL: Record<string, string> = { '==': 'is', '!=': 'is not', '<': 'is less than', '<=': 'is at most', '>': 'is more than', '>=': 'is at least' }
const QUANT = [{ id: 'any', label: 'Any' }, { id: 'all', label: 'Every' }, { id: 'none', label: 'No' }]
const QUANT_OF = [{ id: 'any', label: 'One of' }, { id: 'all', label: 'All of' }, { id: 'none', label: 'None of' }]

/** One condition as a sentence, or null when it has no sentence yet. */
export function renderCond(e: Expr, env: Env, set: Set<Expr>, ro: boolean, key: string): ReactNode | null {
  if (typeof e === 'number') return <FormulaSlot label="Number" node={e} env={env} ro={ro} onChange={n => set(n)} />
  if (typeof e !== 'object' || e === null) return null
  // A named shape (patterns.ts) is one line of words with its blanks, never split into its parts.
  const pat = readPattern(e)
  if (pat && !pat.pattern.menu) return <PatternSlot label={key} pattern={pat.pattern} blanks={pat.blanks} env={env} ro={ro} onChange={set} />
  const cmp = isBin(e) ? e : null

  // A or B or C
  if (isBin(e, '||')) {
    const parts = orList(e)
    const nodes = parts.map((p, i) => renderCond(p, env, n => set(orJoin(parts.map((x, j) => (j === i ? n : x)))), ro, `${key}.${i}`) ?? <Chip e={p} env={env} />)
    return (
      <span className="dz-or">
        {nodes.map((n, i) => (
          <span key={i} className="dz-or-item">
            {i > 0 && <span className="dz-joiner">or</span>}
            {n}
            {!ro && parts.length > 1 && <button type="button" className="dz-x" aria-label={`Remove \u201Cor\u201D part ${i + 1} of ${parts.length}`} title={`Remove \u201Cor\u201D part ${i + 1} of ${parts.length}`} onClick={() => set(orJoin(parts.filter((_, j) => j !== i)))}><span aria-hidden="true">{'\u2715'}</span></button>}
          </span>
        ))}
      </span>
    )
  }
  // A and B inside a larger line
  if (isBin(e, '&&')) {
    const parts = andList(e)
    const nodes = parts.map((p, i) => renderCond(p, env, n => set(andJoin(parts.map((x, j) => (j === i ? n : x)))), ro, `${key}.${i}`) ?? <Chip e={p} env={env} />)
    return <span className="dz-and">{nodes.map((n, i) => <span key={i}>{i > 0 && <span className="dz-joiner">and</span>}{n}</span>)}</span>
  }

  // count(place) == 0 and count(place) > 0: the place, then "is empty" / "is not empty"
  const neg = isNot(e)
  const core = neg ? e.operand : e
  const emptiness = readEmptiness(e)
  if (emptiness) {
    const p = emptiness.place
    const none = !emptiness.empty
    const named = describe(p, env) !== null && !isCall(p)
    const build = (place: Expr, isNo: boolean): Expr => (isNo ? isSomething(place) : isNothing(place))
    // A calculation of one thing: "Piece has jump landings", not "Jump landings for piece Piece is not empty".
    const uc = isCall(p) ? userCall(p, env) : null
    if (uc && uc.params.length === 1 && isCall(p) && p.args.length === 1) {
      const want = inputKindsOf(env.def, uc.fn)[uc.params[0]] ?? 'any'
      return (
        <span className="dz-sl-group">
          <FormulaSlot label="What to ask about" node={p.args[0] as Expr} env={env} mode="any" want={want as SlotType} ro={ro} onChange={n => set(build(call(uc.fn, n), none))} />
          <select className="dz-sl" aria-label="Test" value={none ? 'has' : 'hasNo'} disabled={ro} onChange={ev => set(build(p, ev.target.value === 'has'))}>
            <option value="has">{hasPhrase(uc.fn, true)}</option><option value="hasNo">{hasPhrase(uc.fn, false)}</option>
          </select>
        </span>
      )
    }
    if (named || isFormula(p, env, 'any')) {
      return (
        <span className="dz-sl-group">
          {named
            ? <PickSlot label="Place" node={p} env={env} expect="place" ro={ro} onChange={n => set(build(n, none))} />
            : <FormulaSlot label="Place or list" node={p} env={env} mode="any" want={isCall(p) ? 'list' : 'place'} ro={ro} onChange={n => set(build(n, none))} />}
          <select className="dz-sl" aria-label="Test" value={none ? 'notEmpty' : 'empty'} disabled={ro} onChange={ev => set(build(p, ev.target.value === 'notEmpty'))}>
            <option value="empty">is empty</option><option value="notEmpty">{isRef(p) && (env.placeVars?.includes(p.name) || env.params.some(x => x.name === p.name && itemsOf(x.from, env.def) === 'space')) ? `has a ${generalNoun(env.def)}` : 'is not empty'}</option>
          </select>
        </span>
      )
    }
  }

  // any / every / no  player (or piece) in a list where ...
  const q = isNot(e) && isCall(e.operand, 'any') ? 'none' : isCall(e, 'any') ? 'any' : isCall(e, 'all') ? 'all' : null
  const qc = q === 'none' ? (e as { operand: Expr }).operand : e
  if (q && isCall(qc) && qc.args.length === 2 && isLambda(qc.args[1])) {
    const list = qc.args[0] as Expr
    const lam = qc.args[1] as Lambda
    const players = isRef(list, 'players') || (isCall(list, 'opponents') && describe(list, env) !== null)
    const known = describe(list, env) !== null && !isCall(list)
    const placeLike = !players && known
    // A list that already names what it holds ("your pieces on Board") reads "None of your pieces on Board where …".
    const ofList = !players && !placeLike && readPattern(list)?.pattern.gives.startsWith('list:') === true
    const ek = players || placeLike ? 'unknown' : elemKindOf(list, env)
    const bodyEnv = players ? withPlayer(env, lam.param) : placeLike ? withPiece(env, lam.param) : ek === 'unknown' ? withPiece(withPlayer(env, lam.param), lam.param) : bindElem(env, lam.param, ek)
    const inner = renderCond(lam.body, bodyEnv, b => set(rebuild(q, list, lam.param, b)), ro, `${key}.where`) ?? <Chip e={lam.body} env={bodyEnv} />
    return (
      <span className="dz-quant">
        <select className="dz-sl" aria-label="How many" value={q} disabled={ro} onChange={ev => set(rebuild(ev.target.value as 'any' | 'all' | 'none', list, lam.param, lam.body))}>
          {(ofList ? QUANT_OF : QUANT).map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        {!ofList && <span>{players ? 'player in' : placeLike ? `${generalNoun(env.def)} in` : ek === 'place' ? 'space in' : ek === 'player' ? 'player in' : ek === 'piece' ? `${generalNoun(env.def)} in` : `${lam.param} in`}</span>}
        {players || placeLike
          ? <PickSlot label="Which group" node={list} env={env} expect={players ? 'players' : 'place'} ro={ro} onChange={n => set(rebuild(q, n, lam.param, lam.body))} />
          : isList(list, env) ? <ListSlot label="Which group" node={list} env={env} want="list" ro={ro} onChange={n => { const k2 = elemKindOf(n, env); set(rebuild(q, n, lam.param, k2 !== 'unknown' && k2 !== ek ? formulaCondition(bindElem(env, lam.param, k2)) : lam.body)) }} /> : <Chip e={list} env={env} />}
        <span>where</span>
        {inner}
      </span>
    )
  }

  // The pieces a "moved" rule hears about: where they arrive, where they leave, which kind they are
  if (cmp && cmp.operator === '==' && isGet(cmp.left) && isLit(cmp.right) && cmp.left.prop === 'id' && (isRef(cmp.left.target, 'to') || isRef(cmp.left.target, 'from'))) {
    const arrives = isRef(cmp.left.target, 'to')
    const val = cmp.right.value
    const zones = env.def.zones
    return (
      <span className="dz-sl-group">
        <span>the piece {arrives ? 'arrives in' : 'leaves'}</span>
        <select className="dz-sl" aria-label={arrives ? 'Place it arrives in' : 'Place it leaves'} value={val} disabled={ro} onChange={ev => set({ ...cmp, right: lit(ev.target.value) })}>
          {!zones.some(z => z.id === val) && <option value={val}>{val.includes('@') ? val.replace('@', ' / ') : val || '(choose a place)'}</option>}
          {zones.map(z => <option key={z.id} value={z.id}>{z.label || z.id}</option>)}
        </select>
      </span>
    )
  }
  if (cmp && cmp.operator === '!=' && (isRef(cmp.left, 'to') || isRef(cmp.left, 'from')) && cmp.right === null)
    return <span>{isRef(cmp.left, 'to') ? `the ${generalNoun(env.def)} ends up in a place` : `the ${generalNoun(env.def)} was in a place before`}</span>
  if (cmp && cmp.operator === '==' && isGet(cmp.left) && isRef(cmp.left.target, 'piece') && cmp.left.prop === 'kind' && isLit(cmp.right)) {
    const val = cmp.right.value
    return (
      <span className="dz-sl-group">
        <span>the {generalNoun(env.def)} is of kind</span>
        <select className="dz-sl" aria-label={`Kind of ${generalNoun(env.def)}`} value={val} disabled={ro} onChange={ev => set({ ...cmp, right: lit(ev.target.value) })}>
          {!env.def.components.some(c => c.id === val) && <option value={val}>{val || `(choose a ${generalNoun(env.def)})`}</option>}
          {env.def.components.map(c => <option key={c.id} value={c.id}>{c.id}</option>)}
        </select>
      </span>
    )
  }

  // A value that holds a piece (or nothing): "Jumper is nothing" / "Jumper is something"
  if (cmp && (cmp.operator === '==' || cmp.operator === '!=') && cmp.right === null && isFormula(cmp.left, env, 'any')) {
    return (
      <span className="dz-sl-group">
        <FormulaSlot label="Value" node={cmp.left} env={env} mode="any" want="any" ro={ro} onChange={n => set({ ...cmp, left: n })} />
        <select className="dz-sl" aria-label="Nothing or something" value={cmp.operator} disabled={ro} onChange={ev => set({ ...cmp, operator: ev.target.value as '==' | '!=' })}>
          {(() => { const be = /^(they|you)$/i.test(describe(cmp.left, env) ?? '') ? 'are' : 'is'; return <><option value="==">{be} nothing</option><option value="!=">{be} something</option></> })()}
        </select>
      </span>
    )
  }

  // Subject, test, value: "the chosen card's rank" is "2". The subject says which tests there are and which values.
  if (cmp && COMPARE_OPS.includes(cmp.operator)) {
    const lk = isFormula(cmp.left, env, 'any')
    const rc = classify(cmp.right, env, 'any')
    const subject = typeOf(cmp.left, env)
    const tests = testOptions(subject)
    const options = tests.some(t => t.id === cmp.operator) ? tests : [...tests, { id: cmp.operator, label: COMPARE_LABEL[cmp.operator] ?? cmp.operator }]
    const changeSubject = (n: Expr): void => {
      const same = valueNameOf(n) === valueNameOf(cmp.left) && typeOf(n, env) === subject
      const ok = testOptions(typeOf(n, env)).some(t => t.id === cmp.operator)
      // A list takes the test a list is asked most: is it not empty.
      const nt = typeOf(n, env)
      if (!same && (nt === 'list' || nt.startsWith('list:')) && !(subject === 'list' || subject.startsWith('list:'))) { set(isSomething(n)); return }
      set({ ...cmp, left: n, operator: ok ? cmp.operator : '==', right: same ? cmp.right : firstValueFor(env, n) })
    }
    return (
      <span className="dz-sl-group">
        {lk ? <FormulaSlot label="First thing to compare" node={cmp.left} env={env} mode="any" want="any" ro={ro} onChange={changeSubject} /> : <Chip e={cmp.left} env={env} />}
        <select className="dz-sl" aria-label="How they compare" value={cmp.operator} disabled={ro}
          onChange={ev => { const v = ev.target.value; if (v === 'empty' || v === 'notEmpty') set(v === 'empty' ? isNothing(cmp.left) : isSomething(cmp.left)); else set({ ...cmp, operator: v }) }}>
          {options.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        {rc !== 'chip' ? <ValueSlot label="Second thing to compare" node={cmp.right} env={env} left={cmp.left} ro={ro} onChange={n => set({ ...cmp, right: n })} />
          : <Chip e={cmp.right} env={env} />}
      </span>
    )
  }

  // A sum, a difference, a product or a share: a formula
  if (cmp && ARITH.some(c => c.op === cmp.operator) && isFormula(cmp, env, 'number')) {
    return <FormulaSlot label="Calculation" node={cmp} env={env} ro={ro} onChange={n => set(n)} />
  }

  // A list includes something
  if (isCall(e, 'contains') && e.args.length === 2) {
    const a = e.args
    return (
      <span className="dz-sl-group">
        <ListSlot label="List" node={a[0] as Expr} env={env} ro={ro} onChange={n => set({ ...e, args: [n, a[1]] })} />
        <span>includes</span>
        <FormulaSlot label="Thing to find" node={a[1] as Expr} env={env} mode="any" ro={ro} onChange={n => set({ ...e, args: [a[0], n] })} />
      </span>
    )
  }

  // A place holds the amounts a player chose
  if (isCall(e, 'hasAmounts') && (e.args.length === 2 || e.args.length === 3)) {
    const a = e.args
    return (
      <span className="dz-sl-group">
        <FormulaSlot label="Place" node={a[0] as Expr} env={env} mode="any" want="place" ro={ro} onChange={n => set({ ...e, args: [n, ...a.slice(1)] })} />
        <span>holds</span>
        <FormulaSlot label="Amounts" node={a[1] as Expr} env={env} mode="any" want="amounts" ro={ro} onChange={n => set({ ...e, args: [a[0], n, ...a.slice(2)] })} />
      </span>
    )
  }

  // Something that is simply true or not: a yes/no value, or a calculation that answers yes or no
  if (!isBin(core) && !isLambda(core)) {
    return (
      <span className="dz-sl-group">
        {classify(core, env, 'any') === 'call' || classify(core, env, 'any') === 'leaf' || classify(core, env, 'any') === 'prop'
          ? <FormulaSlot label="Yes or no value" node={core} env={env} mode="any" ro={ro} onChange={n => set(neg ? not(n) : n)} /> : <Chip e={core} env={env} />}
        <select className="dz-sl" aria-label="True or not" value={neg ? 'no' : 'yes'} disabled={ro} onChange={ev => set(ev.target.value === 'no' ? not(core) : core)}>
          <option value="yes">is true</option><option value="no">is not true</option>
        </select>
      </span>
    )
  }
  return null
}

function rebuild(q: 'any' | 'all' | 'none', list: Expr, param: string, body: Expr): Expr {
  const c = call(q === 'all' ? 'all' : 'any', list, lambda(param, body))
  return q === 'none' ? not(c) : c
}

/** The lines of a condition: top-level "and" parts, each a sentence or a code line. */
export function CondLines({ expr, env, onChange, ro, optional, none, inline }: { expr: Expr | undefined; env: Env; onChange: (e: Expr | undefined) => void; ro: boolean; optional: boolean; /** What an empty condition says. */ none?: string; /** Inside a value ("only those that"): taking the last line away leaves a test that is always true, never an empty one. */ inline?: boolean }) {
  const empty = expr === undefined || expr === '' || expr === null
  const lines = empty ? [] : andList(expr)
  const starters = conditionStarters(env)
  const ws = useContext(WorkshopContext)
  const box = useRef<HTMLDivElement>(null)
  const write = (list: Expr[]): void => onChange(list.length === 0 ? (inline ? true : optional ? undefined : '') : andJoin(list))
  return (
    <div className={inline ? 'dz-cond dz-cond-in' : 'dz-cond'} ref={box}>
      {empty && !inline && <p className="dz-hint">{none ?? (optional ? 'No condition: always.' : 'No condition yet.')}</p>}
      <ol className="dz-lines">
        {lines.map((l, i) => {
          const sent = renderCond(l, env, n => write(lines.map((x, j) => (j === i ? n : x))), ro, `line ${i + 1}`)
          return (
            <li key={i} className="dz-line">
              <span className="dz-line-body">
                {i > 0 && <span className="dz-joiner">and</span>}
                {sent ?? <WordsLine text={sayCond(l, env)} />}
              </span>
              {!ro && (
                <span className="dz-line-actions">
                  {sent && <AddMenu small plain label="or" name={`or: another way for condition ${i + 1}`} title="Or another condition" starters={starters} ro={ro} onPick={n => write(lines.map((x, j) => (j === i ? bin('||', x, n) : x)))} />}
                  <button type="button" className="dz-x dz-tap" aria-label={`Remove condition ${i + 1}`} title={`Remove condition ${i + 1}`}
                    onClick={e => { const root = e.currentTarget.closest('.dz-cond'); write(lines.filter((_, j) => j !== i)); window.setTimeout(() => root?.querySelector<HTMLElement>(':scope > .dz-addstep')?.focus(), 0) }}><span aria-hidden="true">{'\u2715'}</span></button>
                </span>
              )}
            </li>
          )
        })}
      </ol>
      <AddMenu label={lines.length > 0 ? 'and' : 'Add condition'} plain={lines.length > 0} name={lines.length > 0 ? 'and: another condition that must also hold' : undefined} title="Add a condition" starters={starters} ro={ro} onPick={n => {
        // A condition that is already there is selected, not added again.
        const at = lines.findIndex(l => keyOf(l) === keyOf(n))
        if (at >= 0) { box.current?.querySelectorAll<HTMLElement>('.dz-line')[at]?.querySelector<HTMLElement>('button, select, input')?.focus(); ws?.announce(`Already there: condition ${at + 1}.`); return }
        write([...lines, n])
      }} />
    </div>
  )
}

// ── Steps ────────────────────────────────────────────────────────────────────

const WINNERS = [
  { id: 'everyone', label: 'everyone shares the win' },
  { id: 'player', label: 'one player wins' },
  { id: 'where', label: 'the players who match win' },
  { id: 'draw', label: 'nobody wins (a draw)' },
]
const OTHER = 'other'

function winnerMode(w: Expr, env: Env): 'everyone' | 'player' | 'where' | 'draw' | 'line' | 'other' {
  if (readPattern(w)?.pattern.id === 'lineWinners') return 'line'
  if (isRef(w, 'players')) return 'everyone'
  if (typeof w === 'object' && w !== null && w.op === 'list') return w.items.length === 0 ? 'draw' : w.items.length === 1 && playerish(w.items[0], env) ? 'player' : 'other'
  if (isCall(w, 'filter') && w.args.length === 2 && isRef(w.args[0], 'players') && isLambda(w.args[1])) return 'where'
  return 'other'
}

function winnerEditor(w: Expr, env: Env, set: Set<Expr>, ro: boolean): ReactNode | null {
  const mode = winnerMode(w, env)
  const pick = (m: string): Expr => {
    if (m === 'everyone') return ref('players')
    if (m === 'draw') return { op: 'list', items: [] }
    if (m === 'player') return { op: 'list', items: [ref('me')] }
    const nm = freshName(env, 'p')
    const z = env.def.zones.find(x => x.scope === 'player')
    return call('filter', ref('players'), lambda(nm, z ? isNothing({ op: 'get', target: ref(nm), prop: z.id }) : bin('==', 1, 1)))
  }
  let extra: ReactNode = null
  if (mode === 'player' && typeof w === 'object' && w !== null && w.op === 'list') extra = <PickSlot label="Who wins" node={w.items[0]} env={env} expect="player" ro={ro} onChange={n => set({ op: 'list', items: [n] })} />
  if (mode === 'where' && isCall(w, 'filter')) {
    const lam = w.args[1] as Lambda
    const inner = renderCond(lam.body, withPlayer(env, lam.param), b => set(call('filter', ref('players'), lambda(lam.param, b))), ro, 'winners') ?? <Chip e={lam.body} env={withPlayer(env, lam.param)} />
    extra = <span className="dz-quant"><span>players where</span>{inner}</span>
  }
  if (mode === 'other') extra = isList(w, env) ? <ListSlot label="Who wins" node={w} env={env} want="list:player" ro={ro} onChange={set} /> : <Chip e={w} env={env} />
  return (
    <>
      <select className="dz-sl" aria-label="Who wins" value={mode} disabled={ro} onChange={e => set(pick(e.target.value))}>
        {mode === OTHER && <option value={OTHER} disabled>the players in the list below</option>}
        {mode === 'line' && <option value="line" disabled>whoever has the line</option>}
        {WINNERS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      {extra}
    </>
  )
}

/** The values handed to a question, one slot for each thing it is told about. */
function questionValues(q: { params?: string[] } | undefined, vals: Expr[], env: Env, setVal: (i: number, n: Expr) => void, ro: boolean): ReactNode {
  return (q?.params ?? []).map((nm, i) => (
    <span key={nm}> {nm}: <FormulaSlot label={`Value of ${nm}`} node={vals[i]} env={env} mode="any" want="any" ro={ro} onChange={n => setVal(i, n)} /></span>
  ))
}

function questionPicker(env: Env, id: string, ro: boolean, onPick: (id: string) => void): ReactNode {
  const list = env.def.prompts ?? []
  return (
    <select className="dz-sl" aria-label="Question to ask" value={id} disabled={ro} onChange={e => onPick(e.target.value)}>
      {!list.some(p => p.id === id) && <option value={id}>{id || '(choose a question)'}</option>}
      {list.map(p => <option key={p.id} value={p.id}>{plainWords(p.text) ?? p.id}</option>)}
    </select>
  )
}

/** `prompt(who, "question", values...)`: ask a player a question. */
function askStep(a: Extract<Stmt, { op: 'do' }>, env: Env, set: Set<Stmt>, ro: boolean): ReactNode | null {
  if (a.args.length < 2) return null
  const [who, qid, ...vals] = a.args
  if (!isLit(qid)) return null
  const q = (env.def.prompts ?? []).find(p => p.id === qid.value)
  if (q && vals.length !== (q.params ?? []).length) return null
  const whoChoices = [...choicesFor(env, 'player'), ...choicesFor(env, 'players')]
  const known = whoChoices.some(c => keyOf(c.node) === keyOf(who))
  const setWho = (n: Expr): void => set({ ...a, args: [n, qid, ...vals] })
  return (
    <>
      Ask {known
        ? <select className="dz-sl" aria-label="Who is asked" value={whoChoices.findIndex(c => keyOf(c.node) === keyOf(who))} disabled={ro} onChange={e => setWho(whoChoices[Number(e.target.value)].node)}>
          {whoChoices.map((c, i) => <option key={`${i}${keyOf(c.node)}`} value={i}>{c.label}</option>)}
        </select>
        : <Chip e={who} env={env} />} the question {questionPicker(env, qid.value, ro, id => set({ ...a, args: [who, lit(id), ...(env.def.prompts ?? []).find(p => p.id === id)?.params?.map(() => 0 as Expr) ?? []] }))}
      {questionValues(q, vals, env, (i, n) => set({ ...a, args: [who, qid, ...vals.map((x, j) => (j === i ? n : x))] }), ro)}
    </>
  )
}

/** `hold("question", values...)`: the first step of an action; the move waits for the answer. */
function holdStep(a: Extract<Stmt, { op: 'do' }>, env: Env, set: Set<Stmt>, ro: boolean): ReactNode | null {
  if (a.args.length < 1) return null
  const [qid, ...vals] = a.args
  if (!isLit(qid)) return null
  const q = (env.def.prompts ?? []).find(p => p.id === qid.value)
  if (q && vals.length !== (q.params ?? []).length) return null
  return (
    <>
      Ask the player {questionPicker(env, qid.value, ro, id => set({ ...a, args: [lit(id), ...(env.def.prompts ?? []).find(p => p.id === id)?.params?.map(() => 0 as Expr) ?? []] }))}
      {questionValues(q, vals, env, (i, n) => set({ ...a, args: [qid, ...vals.map((x, j) => (j === i ? n : x))] }), ro)}
      {' '}first; carry on only if the answer says so
    </>
  )
}

/** "Deal 2 from Draw pile to [each player's Hand | Dealer], face [up | down]": one sentence for every place, whoever it belongs to. */
function dealSentence(deal: Deal, env: Env, set: Set<Stmt>, ro: boolean): ReactNode {
  const again = (d: Deal): void => set(writeDeal(d))
  const slot = (node: Expr, label: string, want: 'number' | 'place', put: (n: Expr) => void): ReactNode => (isFormula(node, env, 'any')
    ? <FormulaSlot label={label} node={node} env={env} mode="any" want={want} ro={ro} onChange={put} /> : <Chip e={node} env={env} />)
  // A pile is not dealt onto itself.
  const places = env.def.zones.filter(z => z.id && !isRef(deal.pile, z.id))
  const face = (
    <>{' '}face{' '}
      <select className="dz-sl" aria-label="Face up or down" value={deal.down ? 'down' : 'up'} disabled={ro} onChange={e => again({ ...deal, down: e.target.value === 'down' })}>
        <option value="up">up</option><option value="down">down</option>
      </select></>
  )
  const where = (
    <select className="dz-sl" aria-label="Which place" value={deal.hand} disabled={ro}
      onChange={e => again({ ...deal, hand: e.target.value, shared: env.def.zones.find(z => z.id === e.target.value)?.scope !== 'player' })}>
      {places.map(z => <option key={z.id} value={z.id}>{z.scope === 'player' ? `each player\u2019s ${z.label || z.id}` : z.label || z.id}</option>)}
    </select>
  )
  return <>Deal {slot(deal.n, 'How many', 'number', n => again({ ...deal, n }))} from {slot(deal.pile, 'Place to take from', 'place', n => again({ ...deal, pile: n }))} to {where}{face}</>
}

const ucfirst = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1)

/** One step as a sentence, or null when it has none yet. */
export function renderStep(s: Stmt, env: Env, set: Set<Stmt>, ro: boolean, nested: (steps: Stmt[], env: Env, onChange: Set<Stmt[]>, /** Where its add button adds. */ label?: string) => ReactNode, /** The board the sentence's "each of" already names ("your pieces on Board"). */ saidBoard?: Expr): ReactNode | null {
  if (s.op === 'do') {
    const a = s
    const arg = (i: number): Expr => a.args[i]
    const setArg = (i: number, n: Expr): void => set({ ...a, args: a.args.map((x, j) => (j === i ? n : x)) })
    const Noun = ucfirst(generalNoun(env.def))
    const placeSlot = (node: Expr, label: string, want: 'number' | 'place', put: (n: Expr) => void): ReactNode => (isFormula(node, env, 'any')
      ? <FormulaSlot label={label} node={node} env={env} mode="any" want={want} ro={ro} onChange={put} /> : <Chip e={node} env={env} />)
    const P = (i: number, expect: 'place' | 'piece', label: string): ReactNode => (isFormula(arg(i), env, 'any')
      ? <FormulaSlot label={label} node={arg(i)} env={env} mode="any" want={expect} ro={ro} onChange={n => setArg(i, n)} /> : <Chip e={arg(i)} env={env} />)
    const N = (i: number, label: string): ReactNode => (isFormula(arg(i), env, 'number')
      ? <FormulaSlot label={label} node={arg(i)} env={env} want="number" ro={ro} onChange={n => setArg(i, n)} /> : <Chip e={arg(i)} env={env} />)
    switch (a.fn) {
      case 'move': {
        const end = a.args[2]
        if (a.args.length === 3 && isLit(end) && end.value === 'bottom') return <>Move {P(0, 'piece', `${Noun} to move`)} to the bottom of {P(1, 'place', 'Place')}</>
        if (a.args.length !== 2) return null
        const draw = readDraw(a.args, env.def)
        if (draw) {
          const again = (d: Draw): void => set(writeDraw(d))
          const homes = env.def.zones.filter(z => z.scope === 'player')
          return <><PickSlot label={tokensIn(env.def, draw.pile) ? 'Who takes' : 'Who draws'} node={draw.who} env={env} expect="player" ro={ro} onChange={n => again({ ...draw, who: n })} /> {tokensIn(env.def, draw.pile) ? (isRef(draw.who, 'me') ? 'take' : 'takes') : isRef(draw.who, 'me') ? 'draw' : 'draws'} {placeSlot(draw.n, 'How many', 'number', n => again({ ...draw, n }))} from {placeSlot(draw.pile, 'Place to take from', 'place', n => again({ ...draw, pile: n }))}
            {homes.length === 1 && <> into {homes[0].label || homes[0].id}</>}
            {homes.length > 1 && <> to <select className="dz-sl" aria-label="Which of their places" value={draw.hand} disabled={ro} onChange={e => again({ ...draw, hand: e.target.value })}>{homes.map(z => <option key={z.id} value={z.id}>{z.label || z.id}</option>)}</select></>}</>
        }
        const track = readTrack(a.args)
        if (track) {
          const again = (t: Track): void => set(writeTrack(t))
          const num = isFormula(track.n, env, 'number')
            ? <FormulaSlot label="Number of spaces" node={track.n} env={env} want="number" ro={ro} onChange={n => again({ ...track, n })} /> : <Chip e={track.n} env={env} />
          const who = isFormula(track.piece, env, 'any')
            ? <FormulaSlot label={`${Noun} to move`} node={track.piece} env={env} mode="any" want="piece" ro={ro} onChange={n => again({ ...track, piece: n })} /> : <Chip e={track.piece} env={env} />
          return <>Move {who} forward{typeof track.n === 'number' ? '' : ' by'} {num}{typeof track.n === 'number' ? ` space${track.n === 1 ? '' : 's'}` : ''} {saidBoard !== undefined && keyOf(saidBoard) === keyOf(track.board) ? null : <> on <Chip e={track.board} env={env} /></>}</>
        }
        const dealt = env.atStart ? readDealTo(s, env.def, true) : null
        if (dealt) return dealSentence(dealt, env, set, ro)
        const top = readTop(a.args[0])
        if (top) {
          const again = (t: { from: Expr; n: Expr }): void => setArg(0, call('take', call('reverse', t.from), t.n))
          const nn = nounsAt(env.def, top.from)
          const zoneTo = isRef(a.args[1]) ? env.def.zones.find(z => z.id === (a.args[1] as { name: string }).name) : undefined
          const face = zoneTo ? <>{' '}face{' '}<select className="dz-sl" aria-label="Face up or down" value="up" disabled={ro} onChange={e => { if (e.target.value === 'down') set(writeDeal({ v: 'p', pile: top.from, hand: zoneTo.id, n: top.n, shared: true, down: true })) }}><option value="up">up</option><option value="down">down</option></select></> : null
          return <>Move the top {placeSlot(top.n, `How many ${nn.many}`, 'number', n => again({ ...top, n }))} {top.n === 1 ? nn.one : nn.many} of {placeSlot(top.from, 'Place to take from', 'place', n => again({ ...top, from: n }))} to {P(1, 'place', 'Place to move them to')}{face}</>
        }
        return <>Move {P(0, 'piece', `${Noun} or place to move`)} to {P(1, 'place', 'Place to move it to')}</>
      }
      case 'reveal': return a.args.length === 2 && (a.args[1] === 'nobody' || a.args[1] === 'place') ? <>{a.args[1] === 'nobody' ? 'Hide' : 'Show'} {P(0, 'piece', Noun)} {a.args[1] === 'nobody' ? 'from everyone' : 'as its place does again'}</> : null
      case 'moveAmounts': {
        if (a.args.length < 3 || a.args.length > 4) return null
        const amounts = isFormula(arg(2), env, 'any')
          ? <FormulaSlot label="Amounts to move" node={arg(2)} env={env} mode="any" want="amounts" ro={ro} onChange={n => setArg(2, n)} /> : <Chip e={arg(2)} env={env} />
        return <>Move {amounts} from {P(0, 'place', 'Place to take from')} to {P(1, 'place', 'Place to move them to')}</>
      }
      case 'shuffle': return a.args.length === 1 ? <>Shuffle {P(0, 'place', 'Place to shuffle')}</> : null
      case 'destroy': return a.args.length === 1 ? <>Take {P(0, 'piece', `${Noun} to remove`)} out of the game</> : null
      case 'create': return a.args.length >= 2 ? <>Make {a.args.length > 2 ? N(2, 'How many') : 'one'} new <Chip e={arg(0)} env={env} /> in {P(1, 'place', 'Place to put them in')}</> : null
      case 'leave': return a.args.length === 0 ? <>End this stage and go back to the one before</> : null
      case 'enter':
      case 'goto': {
        const t = a.args[0]
        if (a.args.length !== 1) return null
        if (!isLit(t)) return <>{a.fn === 'enter' ? 'Start the stage' : 'Go to stage'} {isFormula(t, env, 'any') ? <FormulaSlot label="Stage to go to" node={t} env={env} mode="any" ro={ro} onChange={n => set({ ...a, args: [n] })} /> : <Chip e={t} env={env} />}</>
        const stages = env.def.phases
        return (
          <>{a.fn === 'enter' ? 'Start the stage' : 'Go to stage'}{' '}
            <select className="dz-sl" aria-label="Stage to go to" value={t.value} disabled={ro} onChange={e => set({ ...a, args: [lit(e.target.value)] })}>
              {!stages.some(p => p.id === t.value) && <option value={t.value}>{t.value || '(choose a stage)'}</option>}
              {stages.map(p => <option key={p.id} value={p.id}>{p.label || p.id}</option>)}
            </select>
            {a.fn === 'enter' && ' on top of this one'}
          </>
        )
      }
      case 'log': {
        const t = a.args[0]
        if (a.args.length !== 1) return null
        if (isLit(t)) {
          return (
            <>Write <DraftInput label="Message" value={t.value} disabled={ro} onCommit={v => set({ ...a, args: [lit(v)] })} />
              {!ro && <> <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => set({ ...a, args: [writeMessage([{ kind: 'text', value: t.value }, { kind: 'value', node: choicesFor(env, 'number')[0]?.node ?? 1 }])] })}>Add a value<span className="sr-only"> to the message</span></button></>}
              {' '}in the game log</>
          )
        }
        return readMessage(t) ? <>Write the message <MessageEditor node={t} env={env} ro={ro} onChange={n => set({ ...a, args: [n] })} /> in the game log</> : <>Write the message <Chip e={t} env={env} /> in the game log</>
      }
      case 'endGame': {
        if (a.args.length !== 1) return null
        return <>End the game: {winnerEditor(a.args[0], env, n => set({ ...a, args: [n] }), ro)}</>
      }
      case 'prompt': return askStep(a, env, set, ro)
      case 'hold': return holdStep(a, env, set, ro)
      case 'resume': return a.args.length === 0 ? <>Go ahead with the move</> : null
      case 'cancel': return a.args.length === 0 ? <>Cancel the move</> : null
      default: {
        const proc = env.procedures.find(p => p.id === a.fn)
        if (!proc || a.args.length !== proc.params.length) return null
        return <>Run the routine <strong>{proc.id}</strong>{proc.params.map((nm, i) => <span key={nm}> {nm}: {isFormula(arg(i), env, 'any') ? <FormulaSlot label={`Input ${nm}`} node={arg(i)} env={env} mode="any" ro={ro} onChange={n => setArg(i, n)} /> : <Chip e={arg(i)} env={env} />}</span>)}</>
      }
    }
  }
  if (s.op === 'assign') {
    const t = s.target
    // A roll is one step in words: its sides are the die's own.
    const die = rolledBy(env.def, s)
    if (die) return <>Roll the <strong>{spaced(die.id)}</strong></>
    const V = (x: Expr, onC: (n: Expr) => void, label = 'New value', want?: SlotType, left?: Expr): ReactNode => (isFormula(x, env, 'any') ? <FormulaSlot label={label} node={x} env={env} ro={ro} mode="any" left={left} want={want ?? (typeOf(t, env) === 'any' ? undefined : typeOf(t, env))} onChange={onC} /> : <Chip e={x} env={env} />)
    // A player's own "done" marks them done for the round (the game's rule then takes them out of the turn order); the order itself is read plainly.
    if (isGet(t) && t.prop === 'done' && s.value === true && playerish(t.target, env))
      return <><PickSlot label="Who is done" node={t.target} env={env} expect="player" ro={ro} onChange={n => set({ ...s, target: get(n, 'done') })} /> {isRef(t.target, 'me') ? 'are' : 'is'} finished for this round</>
    if (isRef(t, 'order') && isCall(s.value, 'without') && s.value.args.length === 2 && isRef(s.value.args[0], 'order'))
      return <><PickSlot label="Who leaves" node={s.value.args[1] as Expr} env={env} expect="player" ro={ro} onChange={n => set({ ...s, value: call('without', ref('order'), n) })} /> {isRef(s.value.args[1], 'me') ? 'leave' : 'leaves'} the turn order</>
    if (isRef(t, 'order') && isRef(s.value, 'players')) return <>Everyone is back in the turn order</>
    if (isRef(t, 'current')) {
      return describe(s.value, env) !== null && playerish(s.value, env)
        ? <>{isCall(s.value, 'next') ? 'End their turn \u00B7 next: ' : 'Pass the turn to '}<PickSlot label="Who plays next" node={s.value} env={env} expect="player" ro={ro} onChange={n => set({ ...s, value: n })} /></>
        : isFormula(s.value, env, 'any') ? <>{isCall(s.value, 'next') ? 'End their turn \u00B7 next: ' : 'Pass the turn to '}<FormulaSlot label="Who plays next" node={s.value} env={env} mode="any" ro={ro} onChange={n => set({ ...s, value: n })} /></>
          : <>Pass the turn to <Chip e={s.value} env={env} /></>
    }
    const T = (x: Expr, onC: (n: Expr) => void): ReactNode => (describe(x, env) !== null
      ? <PickSlot label="Value to change" node={x} env={env} expect="target" ro={ro} onChange={onC} /> : <Chip e={x} env={env} />)
    const same = (x: unknown): boolean => keyOf(x) === keyOf(t)
    const val = s.value
    if (isBin(val, '+') && same(val.left))
      return <>Add {V(val.right, n => set({ ...s, value: bin('+', val.left, n) }), 'Amount to add', 'number')} to {T(t, n => set({ ...s, target: n, value: bin('+', n, val.right) }))}</>
    if (isBin(val, '-') && same(val.left))
      return <>Take {V(val.right, n => set({ ...s, value: bin('-', val.left, n) }), 'Amount to take away', 'number')} away from {T(t, n => set({ ...s, target: n, value: bin('-', n, val.right) }))}</>
    if (val === null) return <>Clear {T(t, n => set({ ...s, target: n }))}</>
    return <>Set {T(t, n => set({ ...s, target: n }))} to {V(s.value, n => set({ ...s, value: n }), 'New value', undefined, t)}</>
  }
  if (s.op === 'var') {
    const v = s.value
    if (isCall(v, 'random') && v.args.length === 2 && v.args[0] === 1) {
      return <>Roll a <FormulaSlot label="Sides on the die" node={v.args[1] as Expr} env={env} want="number" ro={ro} onChange={n => set({ ...s, value: call('random', 1, n) })} />-sided die</>
    }
    return (
      <>Remember{' '}
        <DraftInput label="Name to remember it by" value={s.name} disabled={ro} className="dz-sl-name" onCommit={x => { const nm = x.trim().replace(/[^A-Za-z0-9_]/g, ''); if (/^[A-Za-z_]/.test(nm) && nm !== s.name) set({ ...s, name: nm }) }} />{' '}as{' '}
        {isFormula(v, env, 'any') ? <FormulaSlot label={`Value of ${s.name}`} node={v} env={env} ro={ro} mode="any" onChange={n => set({ ...s, value: n })} /> : <Chip e={v} env={env} />}
      </>
    )
  }
  if (s.op === 'foreach') {
    if (readPainted(s) || readEachPainted(s)) return null
    if (readFaceUp(s)) return <>Turn every {generalNoun(env.def)} in <ListSlot label="Which place" node={s.in} env={env} ro={ro} onChange={n => set({ ...s, in: n })} /> face up</>
    const deal = readDealTo(s, env.def, env.atStart)
    if (deal) return dealSentence(deal, env, set, ro)
    const inList = s.in
    const ek = elemKindOf(inList, env)
    const env2 = bindElem(env, s.var, ek)
    // One step that names the loop's item once, as a whole argument: the loop is that step, with "each of" and the list in the item's place.
    const only = s.do.length === 1 ? s.do[0] : null
    // A move along a track says its piece twice in the tree but once in the sentence.
    const track = only && only.op === 'do' && only.fn === 'move' ? readTrack(only.args) : null
    const uses = only === null ? 0 : track ? 1 + mentions(track.n, s.var) + mentions(track.board, s.var) : mentions(only, s.var)
    if (only && only.op === 'do' && only.args.some(a => isRef(a, s.var)) && uses === 1) {
      const each = ek === 'player' && isRef(inList, 'players')
        ? <>each player</>
        : <>each of {isList(inList, env) ? <ListSlot label="Which list" node={inList} env={env} ro={ro} onChange={n => set({ ...s, in: n })} /> : <Chip e={inList} env={env} />}</>
      const onBoard = readPattern(inList)?.pattern.id === 'piecesOn' ? (readPattern(inList)?.blanks.board as Expr) : undefined
      const body = renderStep(only, env2, n => set({ ...s, do: [n] }), ro, nested, onBoard)
      if (body !== null) return <FoldItem.Provider value={{ name: s.var, each }}>{body}</FoldItem.Provider>
    }
    const noun = ek === 'player' ? 'player' : ek === 'place' ? 'space' : ek === 'piece' ? generalNoun(env.def) : 'item'
    return (
      <>
        For each {noun} in{' '}
        {isList(inList, env) ? <ListSlot label="Which list" node={inList} env={env} ro={ro} onChange={n => set({ ...s, in: n })} /> : <Chip e={inList} env={env} />}:
        {nested(s.do, env2, steps => set({ ...s, do: steps }))}
      </>
    )
  }
  if (s.op === 'if') {
    return (
      <>
        <span className="dz-if">Only if</span>
        <CondLines expr={s.cond} env={env} ro={ro} optional={false} onChange={c => set({ ...s, cond: c ?? '' })} />
        <span className="dz-if">then:</span>
        {nested(s.then, env, steps => set({ ...s, then: steps }), 'Step if so')}
        {s.else !== undefined ? (
          <>
            <span className="dz-if">Otherwise:</span>
            {nested(s.else, env, steps => { const n: Stmt = { ...s, else: steps }; if (steps.length === 0) delete (n as { else?: Stmt[] }).else; set(n) }, 'Step otherwise')}
          </>
        ) : !ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => set({ ...s, else: [] })}>Add {'\u201C'}otherwise{'\u201D'}</button>}
      </>
    )
  }
  return null
}

/**
 * A step button was pressed and the list is about to be redrawn: put keyboard focus back on the same kind of button
 * at the step's new place (or on the Add button when nothing is left), so it is not lost.
 */
function keepFocus(button: HTMLElement, index: number, which: 'up' | 'down' | 'remove'): void {
  const list = button.closest('ol')
  const root = button.closest('.dz-steps')
  window.setTimeout(() => {
    const rows = list && list.isConnected ? Array.from(list.children) : []
    const li = rows[Math.max(0, Math.min(index, rows.length - 1))]
    const mine = (sel: string): HTMLElement | null => li?.querySelector<HTMLElement>(`:scope > .dz-step-actions ${sel}`) ?? null
    const wanted = mine(`[data-move="${which}"]:not(:disabled)`) ?? mine('[data-move]:not(:disabled)')
    if (wanted) wanted.focus()
    else (root?.querySelector<HTMLElement>(':scope > .dz-addstep') ?? root?.querySelector<HTMLElement>('.dz-addstep'))?.focus()
  }, 0)
}

/** A step with no editable sentence: its words, and for a loop the steps inside it, which can still be edited. */
function WordsStep({ s, env, set, ro }: { s: Stmt; env: Env; set: Set<Stmt>; ro: boolean }) {
  if (s.op === 'foreach' && (readPainted(s) || readEachPainted(s) || rolledBy(env.def, s))) return <WordsLine text={sayStep(s, env)} />
  if (s.op === 'foreach') {
    const inner = withPiece(withPlayer(env, s.var), s.var)
    return (
      <>
        <WordsLine text={sayStep(s, env)} />:
        <StepList steps={s.do} env={inner} ro={ro} onChange={steps => set({ ...s, do: steps })} addLabel="Step for each" />
      </>
    )
  }
  return <WordsLine text={sayStep(s, env)} />
}

export function StepList({ steps, env, onChange, ro, addLabel, add = true }: { steps: Stmt[]; env: Env; onChange: Set<Stmt[]>; ro: boolean; addLabel?: string; /** False: no way to add a step after these (a list of one line of a thing's panel). */ add?: boolean }) {
  const ws = useContext(WorkshopContext)
  const items: ReactNode[] = []
  let cur = env
  steps.forEach((s, i) => {
    const here = cur
    const set = (n: Stmt): void => {
      const next = steps.map((x, j) => (j === i ? n : x))
      // Renaming something remembered renames it in the steps after it too.
      if (s.op === 'var' && n.op === 'var' && n.name !== s.name) onChange(next.map((x, j) => (j > i ? renameInStmt(x, s.name, n.name) : x)))
      else onChange(next)
    }
    const body = renderStep(s, here, set, ro, (inner, e2, oc, label) => <StepList steps={inner} env={{ ...e2, canHold: false }} onChange={oc} ro={ro} addLabel={label ?? 'Step for each'} />)
    if (s.op === 'var') cur = isCall(s.value, 'random') ? withNumber(cur, s.name) : withRemembered(cur, rememberOf(s.name, s.value, here))
    items.push(
      <li key={i} className="dz-step">
        <div className="dz-step-body">
          <span className="dz-step-word" aria-hidden="true">{i === 0 ? 'Do' : 'Then'}</span>
          <div className="dz-step-text">{body ?? <WordsStep s={s} env={here} set={set} ro={ro} />}</div>
        </div>
        {!ro && (
          <div className="dz-step-actions" role="group" aria-label={`Step ${i + 1}`}>
            <button type="button" className="dz-x dz-tap" data-move="up" aria-label={`Move step ${i + 1} up`} title={i === 0 ? 'First step' : undefined} disabled={i === 0}
              onClick={e => { const n = steps.slice(); [n[i - 1], n[i]] = [n[i], n[i - 1]]; onChange(n); keepFocus(e.currentTarget, i - 1, 'up'); ws?.announce(`Step moved up. It is now step ${i} of ${steps.length}.`) }}><span aria-hidden="true">{'\u2191'}</span></button>
            <button type="button" className="dz-x dz-tap" data-move="down" aria-label={`Move step ${i + 1} down`} title={i === steps.length - 1 ? 'Last step' : undefined} disabled={i === steps.length - 1}
              onClick={e => { const n = steps.slice(); [n[i + 1], n[i]] = [n[i], n[i + 1]]; onChange(n); keepFocus(e.currentTarget, i + 1, 'down'); ws?.announce(`Step moved down. It is now step ${i + 2} of ${steps.length}.`) }}><span aria-hidden="true">{'\u2193'}</span></button>
            <button type="button" className="dz-x dz-tap" data-move="remove" aria-label={`Remove step ${i + 1}`} title={`Remove step ${i + 1}`}
              onClick={e => { onChange(steps.filter((_, j) => j !== i)); keepFocus(e.currentTarget, i, 'remove'); ws?.announce(`Step ${i + 1} removed.`) }}><span aria-hidden="true">{'\u2715'}</span></button>
          </div>
        )}
      </li>,
    )
  })
  // An entry that adds what it needs (a greyed verb), or that puts a piece on a space the move has no pick of yet: the pick is made first.
  const special = (st: Starter<Stmt>): boolean => {
    if (st.adds) { if (ws) makeThing(ws, st.adds, { keep: true }); return true }
    if (st.run && ws) { const run = st.run; ws.commit(st.label, d => run(d)); return true }
    if (st.ensure && st.make && ws) { const ens = st.ensure; ws.commit('Done for this round', d => ({ def: ens(d), message: 'Added what it needs.' })); onChange([...steps, st.make(), ...(st.follow ?? [])]); return true }
    if (st.follow && st.make) { onChange([...steps, st.make(), ...st.follow]); return true }
    if (!st.newPick || !st.makeWith || !ws) return false
    const made = C.makeHere(ws.def, { kind: 'pick', actionId: cur.actionId, start: st.newPick.start, from: st.newPick.from }, st.newPick.start)
    if (!made) return false
    ws.commit(`New ${st.newPick.start.toLowerCase()}`, made.cmd)
    onChange([...steps, st.makeWith(made.node)])
    return true
  }
  return (
    <div className="dz-steps">
      {steps.length === 0 && <p className="dz-hint">No steps.</p>}
      {steps.length > 0 && <ol className="dz-steplist">{items}</ol>}
      {add && <AddMenu label={addLabel ?? (steps.some(s => s.op === 'if' || s.op === 'foreach') ? 'Step after' : 'Step')} name={`Add a ${(addLabel ?? 'step').toLowerCase()}`} title="Add a step" starters={stepStarters(cur)} ro={ro} onSpecial={special} onPick={n => onChange(n.op === 'do' && n.fn === 'hold' ? [n, ...steps] : [...steps, n])} />}
    </div>
  )
}

/** Every mention of the name `from` as a value becomes `to` (a step that remembered something was renamed). */
export function renameInStmt<T extends Stmt>(st: T, from: string, to: string): T {
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      if (o.op === 'ref' && o.name === from) return { ...o, name: to }
      return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, walk(x)]))
    }
    return v
  }
  return walk(st) as T
}

export { assign, defaultCondition, isGet }
