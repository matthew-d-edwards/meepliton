// A rule slot shown as a sentence card. The saved value stays what the format says (text, or AST if it already was AST).
// Anything this card cannot say in words is kept untouched and shown as code, with a way into the block and text editors.
import { ReactNode, useEffect, useRef, useState } from 'react'
import type { Expr, Script, Stmt } from '../../../../engine/types'
import { fieldId, useDesigner, useFieldDiagnostics } from '../../context'
import { ExprSlot, ScriptSlot } from '../../slots/RuleSlot'
import { DiagnosticList } from '../../ui'
import { formatNode, hasComment, parseText, primeParse } from './ast'
import { formatKeepingNotes, hasNotes, parseScriptKeepingComments } from './comments'
import type { Env } from './env'
import { FormulaSlot, ListSlot, classify, defaultListNode, isFormula, isListValue } from './Formula'
import { defaultCondition } from './defaults'
import { Chip } from './Steps'
import { CondLines, StepList } from './Steps'

type Source =
  | { state: 'loading' }
  | { state: 'ready'; node: Expr | Stmt[] }
  | { state: 'locked'; reason: string; text: string }

type SlotValue = Expr | Script | undefined

const isEmptyValue = (v: SlotValue, kind: 'expr' | 'script'): boolean => v === undefined || v === '' || (kind === 'script' && Array.isArray(v) && v.length === 0)
const keyOfValue = (v: SlotValue): string => (typeof v === 'string' ? `t:${v}` : `j:${JSON.stringify(v ?? null)}`)

function useSource(value: SlotValue, kind: 'expr' | 'script', onChange: (v: SlotValue) => void, optional: boolean) {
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
        const locked = (): void => setSrc({ state: 'locked', reason: 'It has a comment in a place sentences cannot keep. It is left as it is.', text: value })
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
    setSrc({ state: 'locked', reason: 'It is not written as a rule.', text: String(value) })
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

function CardShell({ path, label, hint, children, raw, setRaw, canRaw }: { path: string; label: string; hint?: string; children: ReactNode; raw: boolean; setRaw: (b: boolean) => void; canRaw: boolean }) {
  const diags = useFieldDiagnostics(path)
  const { setExpanded } = useDesigner()
  return (
    <section className={`dz-card${diags.some(d => d.severity === 'error') ? ' dz-card-bad' : ''}`} aria-label={label} id={fieldId(path)} tabIndex={-1}>
      <h4 className="dz-card-label">{label}</h4>
      {hint && <p className="dz-hint">{hint}</p>}
      {children}
      {canRaw && (
        <button type="button" className="btn btn-secondary btn-sm dz-tap dz-rawbtn" aria-expanded={raw}
          onClick={() => { if (raw) setExpanded(null); else setExpanded(path); setRaw(!raw) }}>
          {raw ? 'Back to sentences' : 'Edit as blocks or text'}
        </button>
      )}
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

export function ScriptCard({ value, onChange, ...p }: CardProps & { value: Script | undefined; onChange: (v: Script | undefined) => void }) {
  const [raw, setRaw] = useState(false)
  const { src, edit } = useSource(value, 'script', v => onChange(v as Script | undefined), !!p.optional)
  return (
    <CardShell path={p.path} label={p.label} hint={p.hint} raw={raw} setRaw={setRaw} canRaw={!p.ro}>
      {raw ? <ScriptSlot path={p.path} label={p.label} optional={p.optional} value={value} params={p.names} onChange={onChange} />
        : src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading the steps{'\u2026'}</p>
        : src.state === 'locked' ? <Locked src={src} />
        : <StepList steps={src.node as Stmt[]} env={p.env} ro={p.ro} onChange={edit} />}
    </CardShell>
  )
}

export function CondCard({ value, onChange, ...p }: CardProps & { value: Expr | undefined; onChange: (v: Expr | undefined) => void }) {
  const [raw, setRaw] = useState(false)
  const { src, edit } = useSource(value, 'expr', v => onChange(v as Expr | undefined), !!p.optional)
  return (
    <CardShell path={p.path} label={p.label} hint={p.hint} raw={raw} setRaw={setRaw} canRaw={!p.ro}>
      {raw ? <ExprSlot path={p.path} label={p.label} optional={p.optional} value={value} params={p.names} onChange={onChange} />
        : src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading the condition{'\u2026'}</p>
        : src.state === 'locked' ? <Locked src={src} />
        : <CondLines expr={src.node as Expr} env={p.env} ro={p.ro} optional={!!p.optional} onChange={e => edit(e ?? '')} />}
    </CardShell>
  )
}

/** A number worked out from other things, as a sentence you build with menus; anything this cannot say is shown in words and kept as it is. */
export function NumberCard({ value, onChange, ...p }: CardProps & { value: Expr | undefined; onChange: (v: Expr | undefined) => void }) {
  const [raw, setRaw] = useState(false)
  const { src, edit } = useSource(value, 'expr', v => onChange(v as Expr | undefined), false)
  const read = src.state === 'ready' ? (src.node as Expr) : null
  const node = read === '' ? 0 : read
  return (
    <CardShell path={p.path} label={p.label} hint={p.hint} raw={raw} setRaw={setRaw} canRaw={!p.ro}>
      {raw ? <ExprSlot path={p.path} label={p.label} value={value} params={p.names} onChange={onChange} />
        : src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading the calculation{'\u2026'}</p>
        : src.state === 'locked' ? <Locked src={src} />
        : node !== null && isFormula(node, p.env, 'any')
          ? <FormulaSlot label={p.label} node={node} env={p.env} ro={p.ro} mode="any" onChange={n => edit(n)} />
          : <div className="dz-locked"><p className="dz-hint">{node === null ? 'Nothing here.' : <Chip e={node} env={p.env} />}</p><p className="dz-hint">This calculation has no sentence yet. Use Edit as blocks or text to change it.</p></div>}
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
  const [raw, setRaw] = useState(false)
  const { src, edit } = useSource(value, 'expr', v => onChange(v as Expr | undefined), false)
  const read = src.state === 'ready' ? (src.node as Expr) : null
  const node = read === '' ? null : read
  const kind: ResultKind | null = read === '' ? 'yesno' : node === null ? null
    : classify(node, p.env, 'any') === 'test' || typeof node === 'boolean' ? 'yesno'
      : isListValue(node, p.env) ? 'list'
        : isFormula(node, p.env, 'any') ? 'value' : null
  const pick = (k: ResultKind): void => edit(k === 'yesno' ? defaultCondition(p.env) : k === 'list' ? defaultListNode(p.env) : 0)
  return (
    <CardShell path={p.path} label={p.label} hint={p.hint} raw={raw} setRaw={setRaw} canRaw={!p.ro}>
      {raw ? <ExprSlot path={p.path} label={p.label} value={value} params={p.names} onChange={onChange} />
        : src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading the result{'\u2026'}</p>
        : src.state === 'locked' ? <Locked src={src} />
        : kind === null
          ? <div className="dz-locked"><p className="dz-hint">{node === null ? 'Nothing here.' : <Chip e={node} env={p.env} />}</p><p className="dz-hint">This result has no sentence yet. Use Edit as blocks or text to change it.</p></div>
          : (
            <div className="dz-resultcard">
              <label className="dz-resultkind">It gives back{' '}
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
  const [raw, setRaw] = useState(false)
  const { src, edit } = useSource(value, 'expr', v => onChange(v as Expr | undefined), true)
  const read = src.state === 'ready' ? (src.node as Expr) : null
  return (
    <CardShell path={p.path} label={p.label} hint={p.hint} raw={raw} setRaw={setRaw} canRaw={!p.ro}>
      {raw ? <ExprSlot path={p.path} label={p.label} optional value={value} params={p.names} onChange={onChange} />
        : src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading the list{'\u2026'}</p>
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
                {!p.ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => edit('')}>Go back to the usual way</button>}
              </div>
            )
            : <div className="dz-locked"><p className="dz-hint"><Chip e={read} env={p.env} /></p><p className="dz-hint">This list has no sentence yet. Use Edit as blocks or text to change it.</p></div>}
    </CardShell>
  )
}

/** An optional value shown in the game (text on a piece, a colour, a status line): empty, or a formula built with menus. */
export function FormulaCard({ value, onChange, emptyHint, setLabel, starter, ...p }: CardProps & { value: Expr | undefined; onChange: (v: Expr | undefined) => void; emptyHint: string; setLabel: string; starter: Expr }) {
  const [raw, setRaw] = useState(false)
  const { src, edit } = useSource(value, 'expr', v => onChange(v as Expr | undefined), true)
  const read = src.state === 'ready' ? (src.node as Expr) : null
  return (
    <CardShell path={p.path} label={p.label} hint={p.hint} raw={raw} setRaw={setRaw} canRaw={!p.ro}>
      {raw ? <ExprSlot path={p.path} label={p.label} optional value={value} params={p.names} onChange={onChange} />
        : src.state === 'loading' ? <p className="dz-hint" aria-busy="true">Reading{'\u2026'}</p>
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
                {!p.ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => edit('')}>Clear this</button>}
              </div>
            )
            : <div className="dz-locked"><p className="dz-hint"><Chip e={read} env={p.env} /></p><p className="dz-hint">This has no sentence yet. Use Edit as blocks or text to change it.</p></div>}
    </CardShell>
  )
}
