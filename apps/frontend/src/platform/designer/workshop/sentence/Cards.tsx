// A rule slot shown as a sentence card. The saved value stays what the format says (text, or AST if it already was AST).
// Anything this card cannot say in words is kept untouched and shown as code, with a way into the block and text editors.
import { ReactNode, useEffect, useRef, useState } from 'react'
import { FineTune, useFineScope } from './FineTune'
import type { Expr, Script, Stmt } from '../../../../engine/types'
import { fieldId, useFieldDiagnostics } from '../../context'
import { ExprSlot, ScriptSlot } from '../../slots/RuleSlot'
import { DiagnosticList, InfoButton } from '../../ui'
import { formatNode, hasComment, isLambda, lambda, parseText, primeParse } from './ast'
import { formatKeepingNotes, hasNotes, parseScriptKeepingComments } from './comments'
import { Env, subjectCols, subjectOf } from './env'
import { FormulaSlot, ListSlot, classify, defaultListNode, isFormula, isListValue } from './Formula'
import { defaultCondition } from './objectMenu'
import type { SlotItem } from './slotTypes'
import { Chip } from './Steps'
import { CondLines, StepList } from './Steps'

type Source =
  | { state: 'loading' }
  | { state: 'ready'; node: Expr | Stmt[] }
  | { state: 'locked'; reason: string; text: string }

type SlotValue = Expr | Script | undefined

const isBlank = (v: unknown): boolean => v === undefined || v === '' || (Array.isArray(v) && v.length === 0)

const isEmptyValue = (v: SlotValue, kind: 'expr' | 'script'): boolean => v === undefined || v === '' || (kind === 'script' && Array.isArray(v) && v.length === 0)
const keyOfValue = (v: SlotValue): string => (typeof v === 'string' ? `t:${v}` : `j:${JSON.stringify(v ?? null)}`)

export function useSource(value: SlotValue, kind: 'expr' | 'script', onChange: (v: SlotValue) => void, optional: boolean) {
  const [src, setSrc] = useState<Source>({ state: 'loading' })
  const nodeRef = useRef<Expr | Stmt[] | null>(null)
  const written = useRef<string | null>(null)
  const seq = useRef(0)
  const wasAst = useRef(false)
  const key = keyOfValue(value)

  useEffect(() => {
    if (written.current === key) { written.current = null; return }
    written.current = null
    const my = ++seq.current
    if (isEmptyValue(value, kind)) { const n: Expr | Stmt[] = kind === 'script' ? [] : ''; nodeRef.current = n; wasAst.current = false; setSrc({ state: 'ready', node: n }); return }
    if (typeof value === 'string') {
      wasAst.current = false
      if (hasComment(value)) {
        const locked = (): void => setSrc({ state: 'locked', reason: 'It has a comment sentences cannot keep.', text: value })
        if (kind !== 'script') { locked(); return }
        // The comments stay on the steps they sit above, and are written back there.
        void parseScriptKeepingComments(value).then(steps => {
          if (my !== seq.current) return
          if (steps === null) locked(); else { nodeRef.current = steps; setSrc({ state: 'ready', node: steps }) }
        })
        return
      }
      parseText(value, kind).then(r => {
        if (my !== seq.current) return
        if (r.node === null) setSrc({ state: 'locked', reason: r.error ?? 'It could not be read.', text: value })
        else { nodeRef.current = r.node; setSrc({ state: 'ready', node: r.node }) }
      })
      return
    }
    if (typeof value === 'number' || typeof value === 'boolean') { wasAst.current = false; nodeRef.current = value; setSrc({ state: 'ready', node: value }); return }
    if (typeof value === 'object' && value !== null) { wasAst.current = true; nodeRef.current = value as Expr | Stmt[]; setSrc({ state: 'ready', node: value as Expr | Stmt[] }); return }
    setSrc({ state: 'locked', reason: 'Not written as a rule.', text: String(value) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, kind])

  function edit(next: Expr | Stmt[]): void {
    nodeRef.current = next
    setSrc({ state: 'ready', node: next })
    const my = ++seq.current
    const empty = kind === 'script' ? Array.isArray(next) && next.length === 0 : next === undefined || next === ''
    if (empty) { const v: SlotValue = optional ? undefined : kind === 'script' ? [] : ''; wasAst.current = false; written.current = keyOfValue(v); onChange(v); return }
    if (wasAst.current) { written.current = keyOfValue(next as SlotValue); onChange(next as SlotValue); return }
    const printed = kind === 'script' && Array.isArray(next) && hasNotes(next as Stmt[]) ? formatKeepingNotes(next as Stmt[]) : formatNode(next, kind)
    void printed.then(text => {
      if (my !== seq.current) return
      primeParse(text, kind, next)
      written.current = keyOfValue(text)
      onChange(text)
    }).catch(() => { /* leave the old value: nothing was lost */ })
  }
  return { src, edit }
}

interface CardProps {
  path: string
  label: string
  hint?: string
  env: Env
  optional?: boolean
  ro: boolean
  /** Names for the text and block editors. */
  names?: string[]
}

/** A card on its own (not inside a rule, move or step that has one rule-text fold): its text, behind one rule-text fold. */
function CardShell({ path, label, hint, children, fine, empty }: { path: string; label: string; hint?: string; children: ReactNode; fine: ReactNode | null; empty: boolean }) {
  // An empty rule is not an error to read out: the card says what is missing, not the parser's words.
  const all = useFieldDiagnostics(path)
  const diags = empty ? [] : all
  const scoped = useFineScope()
  return (
    <section className={`dz-card${diags.some(d => d.severity === 'error') ? ' dz-card-bad' : ''}`} aria-label={label} id={fieldId(path)} tabIndex={-1}>
      {hint
        ? <div className="dz-card-label-row"><h4 className="dz-card-label">{label}</h4><InfoButton label={`About ${label}`} text={hint} /></div>
        : <h4 className="dz-card-label">{label}</h4>}
      {children}
      {fine !== null && !scoped && <FineTune focusPath={path}>{fine}</FineTune>}
      <DiagnosticList items={diags} />
    </section>
  )
}

function Locked({ src }: { src: Extract<Source, { state: 'locked' }> }) {
  return (
    <div className="dz-locked">
      <pre className="dz-lockedcode"><code>{src.text || '(empty)'}</code></pre>
      <p className="dz-hint"><span aria-hidden="true">{'\u25B3'} </span>Shown as code. {src.reason}</p>
    </div>
  )
}

export function ScriptCard({ value, onChange, lift, ...p }: CardProps & { value: Script | undefined; onChange: (v: Script | undefined) => void; /** Takes a change that belongs elsewhere (the steps as picked, before they are written); true when it did. */ lift?: (steps: Stmt[]) => boolean }) {
  const { src, edit } = useSource(value, 'script', v => onChange(v as Script | undefined), !!p.optional)
  return (
    <CardShell empty={isBlank(value)} path={p.path} label={p.label} hint={p.hint} fine={p.ro ? null : <ScriptSlot path={p.path} label={p.label} optional={p.optional} value={value} params={p.names} onChange={onChange} />}>
      {src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading{'\u2026'}</p>
        : src.state === 'locked' ? <Locked src={src} />
        : <StepList steps={src.node as Stmt[]} env={p.env} ro={p.ro} onChange={n => { if (!lift?.(n)) edit(n) }} />}
    </CardShell>
  )
}

/**
 * A test over one link or one space of a walk ("Links allowed", "Stops at", "May end at"): the ordinary condition lines, about "the link" or "the space".
 * Empty means any. It is saved as a rule over one name (`l => l.built`).
 */
export function LambdaCond({ path, label, value, onChange, env, over, ro }: {
  path: string; label: string; value: Expr | undefined; onChange: (v: Expr | undefined) => void; env: Env; over: 'link' | 'space'; ro: boolean
}) {
  const { src, edit } = useSource(value, 'expr', v => onChange(v as Expr | undefined), true)
  const diags = useFieldDiagnostics(path)
  const node = src.state === 'ready' ? (src.node as Expr) : null
  const lam = node !== null && isLambda(node) ? node : null
  const param = lam?.param ?? (over === 'link' ? 'l' : 's')
  const inner: Env = { ...env, subjects: { ...env.subjects, [param]: { ...subjectOf(over), cols: subjectCols(env.def, over) } } }
  return (
    <div className="dz-field" id={fieldId(path)} tabIndex={-1}>
      <span className="dz-label">{label}</span>
      {src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading{'\u2026'}</p>
        : src.state === 'locked' ? <Locked src={src} />
        : node !== null && node !== '' && !lam ? <Locked src={{ state: 'locked', reason: 'It is not a test over one ' + over + '.', text: JSON.stringify(node) }} />
        : <CondLines expr={lam ? lam.body : ''} env={inner} ro={ro} optional none="Any" onChange={e => edit(e === undefined || e === '' ? '' : lambda(param, e) as unknown as Expr)} />}
      <DiagnosticList items={diags} />
    </div>
  )
}

/**
 * One number of a pick (the fewest, the most, the most of each kind): a number or a value of the game, picked from menus.
 * Unset it says "Any" quietly; "Set" gives it a first number.
 */
export function NumberLine({ path, label, value, onChange, env, ro, optional, first = 1 }: {
  path: string; label: string; value: Expr | undefined; onChange: (v: Expr | undefined) => void; env: Env; ro: boolean; optional?: boolean; first?: number
}) {
  const { src, edit } = useSource(value, 'expr', v => onChange(v as Expr | undefined), !!optional)
  const diags = useFieldDiagnostics(path)
  const node = src.state === 'ready' ? (src.node as Expr) : null
  const empty = node === '' || node === undefined
  return (
    <div className="dz-field" id={fieldId(path)} tabIndex={-1}>
      <span className="dz-label">{label}</span>
      {src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading{'\u2026'}</p>
        : src.state === 'locked' ? <Locked src={src} />
        : empty ? (
          <span className="dz-sl-group">
            <span className="dz-hint">{optional ? 'Any' : 'Not set'}</span>
            {!ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => edit(first)}>Set<span className="sr-only"> {label}</span></button>}
          </span>
        ) : (
          <span className="dz-sl-group">
            {node !== null && isFormula(node, env, 'any') ? <FormulaSlot label={label} node={node} env={env} ro={ro} mode="any" want="number" onChange={n => edit(n)} /> : node !== null ? <Chip e={node} env={env} /> : null}
            {!ro && optional && <button type="button" className="dz-x dz-tap" aria-label={`Clear ${label}`} title={`Clear ${label}`} onClick={() => edit('')}><span aria-hidden="true">{'\u2715'}</span></button>}
          </span>
        )}
      <DiagnosticList items={diags} />
    </div>
  )
}

export function CondCard({ value, onChange, ...p }: CardProps & { value: Expr | undefined; onChange: (v: Expr | undefined) => void }) {
  const { src, edit } = useSource(value, 'expr', v => onChange(v as Expr | undefined), !!p.optional)
  return (
    <CardShell empty={isBlank(value)} path={p.path} label={p.label} hint={p.hint} fine={p.ro ? null : <ExprSlot path={p.path} label={p.label} optional={p.optional} value={value} params={p.names} onChange={onChange} />}>
      {src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading{'\u2026'}</p>
        : src.state === 'locked' ? <Locked src={src} />
        : <CondLines expr={src.node as Expr} env={p.env} ro={p.ro} optional={!!p.optional} onChange={e => edit(e ?? '')} />}
    </CardShell>
  )
}

/** A number worked out from other things, as a sentence you build with menus; anything this cannot say is shown in words and kept as it is. */
export function NumberCard({ value, onChange, ...p }: CardProps & { value: Expr | undefined; onChange: (v: Expr | undefined) => void }) {
  const { src, edit } = useSource(value, 'expr', v => onChange(v as Expr | undefined), false)
  const read = src.state === 'ready' ? (src.node as Expr) : null
  const node = read === '' ? 0 : read
  return (
    <CardShell empty={isBlank(value)} path={p.path} label={p.label} hint={p.hint} fine={p.ro ? null : <ExprSlot path={p.path} label={p.label} value={value} params={p.names} onChange={onChange} />}>
      {src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading{'\u2026'}</p>
        : src.state === 'locked' ? <Locked src={src} />
        : node !== null && isFormula(node, p.env, 'any')
          ? <FormulaSlot label={p.label} node={node} env={p.env} ro={p.ro} mode="any" onChange={n => edit(n)} />
          : <div className="dz-locked"><p className="dz-hint">{node === null ? 'Nothing here.' : <Chip e={node} env={p.env} />}</p><p className="dz-hint">No sentence for this yet. Use the rule text (More menu).</p></div>}
    </CardShell>
  )
}

type ResultKind = 'value' | 'yesno' | 'list'
const RESULT_KINDS: { id: ResultKind; label: string }[] = [
  { id: 'value', label: 'a number, word, piece, place or player' },
  { id: 'yesno', label: 'yes or no' },
  { id: 'list', label: 'a list' },
]

/** What a calculation gives back: a yes-or-no answer, a list, or a number, word, piece, place or player, each worked out with menus. */
export function ResultCard({ value, onChange, ...p }: CardProps & { value: Expr | undefined; onChange: (v: Expr | undefined) => void }) {
  const { src, edit } = useSource(value, 'expr', v => onChange(v as Expr | undefined), false)
  const read = src.state === 'ready' ? (src.node as Expr) : null
  const node = read === '' ? null : read
  const kind: ResultKind | null = read === '' ? 'yesno' : node === null ? null
    : classify(node, p.env, 'any') === 'test' || typeof node === 'boolean' ? 'yesno'
      : isListValue(node, p.env) ? 'list'
        : isFormula(node, p.env, 'any') ? 'value' : null
  const pick = (k: ResultKind): void => edit(k === 'yesno' ? defaultCondition(p.env) : k === 'list' ? defaultListNode(p.env) : 0)
  return (
    <CardShell empty={isBlank(value)} path={p.path} label={p.label} hint={p.hint} fine={p.ro ? null : <ExprSlot path={p.path} label={p.label} value={value} params={p.names} onChange={onChange} />}>
      {src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading{'\u2026'}</p>
        : src.state === 'locked' ? <Locked src={src} />
        : kind === null
          ? <div className="dz-locked"><p className="dz-hint">{node === null ? 'Nothing here.' : <Chip e={node} env={p.env} />}</p><p className="dz-hint">No sentence for this yet. Use the rule text (More menu).</p></div>
          : (
            <div className="dz-resultcard">
              <label className="dz-resultkind">Gives back{' '}
                <select className="dz-sl" aria-label="What it gives back" value={kind} disabled={p.ro} onChange={e => pick(e.target.value as ResultKind)}>
                  {RESULT_KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
                </select>
              </label>
              {kind === 'yesno' ? <CondLines expr={node === null ? '' : node} env={p.env} ro={p.ro} optional={false} onChange={e => edit(e ?? '')} />
                : kind === 'list' ? <ListSlot label="The list" node={node as Expr} env={p.env} ro={p.ro} onChange={n => edit(n)} />
                  : <FormulaSlot label={p.label} node={node as Expr} env={p.env} ro={p.ro} mode="any" onChange={n => edit(n)} />}
            </div>
          )}
    </CardShell>
  )
}

/** A list (for example the order players are taken in): a sentence built with menus; empty means the game's usual way. */
export function ListCard({ value, onChange, emptyHint, ...p }: CardProps & { value: Expr | undefined; onChange: (v: Expr | undefined) => void; emptyHint: string }) {
  const { src, edit } = useSource(value, 'expr', v => onChange(v as Expr | undefined), true)
  const read = src.state === 'ready' ? (src.node as Expr) : null
  return (
    <CardShell empty={isBlank(value)} path={p.path} label={p.label} hint={p.hint} fine={p.ro ? null : <ExprSlot path={p.path} label={p.label} optional value={value} params={p.names} onChange={onChange} />}>
      {src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading{'\u2026'}</p>
        : src.state === 'locked' ? <Locked src={src} />
        : read === '' || read === null
          ? (
            <div className="dz-resultcard">
              <p className="dz-hint">{emptyHint}</p>
              {!p.ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => edit(defaultListNode(p.env))}>Choose a list</button>}
            </div>
          )
          : isListValue(read, p.env)
            ? (
              <div className="dz-resultcard">
                <ListSlot label={p.label} node={read} env={p.env} ro={p.ro} onChange={n => edit(n)} />
                {!p.ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => edit('')}>Use the usual way</button>}
              </div>
            )
            : <div className="dz-locked"><p className="dz-hint"><Chip e={read} env={p.env} /></p><p className="dz-hint">No sentence for this yet. Use the rule text (More menu).</p></div>}
    </CardShell>
  )
}

/** An optional value shown in the game (text on a piece, a colour, a status line): empty, or a formula built with menus. */
export function FormulaCard({ value, onChange, emptyHint, setLabel, starter, ...p }: CardProps & { value: Expr | undefined; onChange: (v: Expr | undefined) => void; emptyHint: string; setLabel: string; starter: Expr }) {
  const { src, edit } = useSource(value, 'expr', v => onChange(v as Expr | undefined), true)
  const read = src.state === 'ready' ? (src.node as Expr) : null
  return (
    <CardShell empty={isBlank(value)} path={p.path} label={p.label} hint={p.hint} fine={p.ro ? null : <ExprSlot path={p.path} label={p.label} optional value={value} params={p.names} onChange={onChange} />}>
      {src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading{'\u2026'}</p>
        : src.state === 'locked' ? <Locked src={src} />
        : read === '' || read === null
          ? (
            <div className="dz-resultcard">
              <p className="dz-hint">{emptyHint}</p>
              {!p.ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => edit(starter)}>{setLabel}</button>}
            </div>
          )
          : isFormula(read, p.env, 'any')
            ? (
              <div className="dz-resultcard">
                <FormulaSlot label={p.label} node={read} env={p.env} ro={p.ro} mode="any" onChange={n => edit(n)} />
                {!p.ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => edit('')}>Clear</button>}
              </div>
            )
            : <div className="dz-locked"><p className="dz-hint"><Chip e={read} env={p.env} /></p><p className="dz-hint">No sentence for this yet. Use the rule text (More menu).</p></div>}
    </CardShell>
  )
}

/**
 * Where a pick's choices come from: the one menu every list slot has (the game's own places by name, then ways to make a list).
 * The saved value stays what it was (rule text, or a rule tree); text that cannot be read in words is kept and shown as code.
 */
export function PickFromSlot({ path, label = 'From', value, onChange, env, ro, extra }: {
  path: string; label?: string; value: Expr | undefined; onChange: (v: Expr) => void; env: Env; ro: boolean; extra?: SlotItem[]
}) {
  const { src, edit } = useSource(value, 'expr', v => onChange((v ?? '') as Expr), false)
  const diags = useFieldDiagnostics(path)
  // An empty source is not an error to read: the slot says it needs a choice instead of showing the parser's words.
  const empty = value === undefined || value === ''
  return (
    <div className="dz-field" id={fieldId(path)} tabIndex={-1}>
      <span className="dz-label">{label}</span>
      {src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading{'\u2026'}</p>
        : src.state === 'locked' ? (
          <>
            <Locked src={src} />
            {!ro && <FineTune focusPath={path}><ExprSlot path={path} label={label} value={value} onChange={v => onChange(v ?? '')} /></FineTune>}
          </>
        )
        : <ListSlot label={label} node={src.node as Expr} env={env} ro={ro} extra={extra} onChange={n => edit(n)} />}
      {empty ? <p className="dz-hint dz-needs">Needs a choice</p> : <DiagnosticList items={diags} />}
    </div>
  )
}
