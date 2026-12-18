import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Diagnostic, Expr, Script, Stmt } from '../../../engine/types'
import { designerApi } from '../api'
import { fieldId, useDesigner, useFieldDiagnostics } from '../context'
import { DiagnosticList, InfoButton, useMediaQuery } from '../ui'
import { InsertMenu } from './InsertMenu'

const BlocklyEditor = lazy(() => import('../blocks/BlocklyEditor'))

type SlotValue = Expr | Script | undefined
type Mode = 'blocks' | 'text'

const MODE_KEY = 'meepliton.designer.mode'

function readModePref(): Mode {
  try { return localStorage.getItem(MODE_KEY) === 'text' ? 'text' : 'blocks' } catch { return 'blocks' }
}
function writeModePref(m: Mode): void {
  try { localStorage.setItem(MODE_KEY, m) } catch { /* private mode */ }
}

const formatCache = new Map<string, string>()

async function formatNode(node: Expr | Stmt[], kind: 'expr' | 'script'): Promise<string> {
  const key = `${kind}:${JSON.stringify(node)}`
  const hit = formatCache.get(key)
  if (hit !== undefined) return hit
  const { text } = await designerApi.format(node, kind)
  if (formatCache.size > 500) formatCache.clear()
  formatCache.set(key, text)
  return text
}

function isUnset(v: SlotValue, kind: 'expr' | 'script'): boolean {
  if (v === undefined || v === '') return true
  return kind === 'script' && Array.isArray(v) && v.length === 0
}

/** Preview text for a collapsed slot (source text, or the formatted AST). */
function usePreview(value: SlotValue, kind: 'expr' | 'script'): string | null {
  const [text, setText] = useState<string | null>(typeof value === 'string' ? value : null)
  const key = typeof value === 'string' ? value : JSON.stringify(value ?? null)
  useEffect(() => {
    if (typeof value === 'string') { setText(value); return }
    if (isUnset(value, kind)) { setText(''); return }
    let cancelled = false
    formatNode(value as Expr | Stmt[], kind)
      .then(t => { if (!cancelled) setText(t) })
      .catch(() => { if (!cancelled) setText(JSON.stringify(value)) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, kind])
  return text
}

export interface RuleSlotProps {
  path: string
  kind: 'expr' | 'script'
  label: string
  value: SlotValue
  onChange: (v: SlotValue) => void
  /** Names provided by the surrounding action, function or card. */
  params?: string[]
  /** Optional slots clear to `undefined` when emptied. */
  optional?: boolean
  hint?: string
}

export function RuleSlot(props: RuleSlotProps) {
  const { path, kind, label, value, params = [], optional, hint } = props
  const { expanded, setExpanded, readOnly } = useDesigner()
  const diags = useFieldDiagnostics(path)
  const isOpen = expanded === path
  const preview = usePreview(value, kind)
  const id = fieldId(path)
  const unset = isUnset(value, kind)
  const hasErr = diags.some(d => d.severity === 'error')

  return (
    <div className={`dz-field dz-slot${hasErr ? ' dz-field-invalid' : diags.length > 0 ? ' dz-field-warn' : ''}`}>
      <span className="dz-label-row"><span className="dz-label" id={`${id}-label`}>{label}</span>{hint && <InfoButton text={hint} label={`About ${label}`} />}</span>
      {params.length > 0 && (
        <p className="dz-names">
          Names:{' '}
          {params.map(n => <code key={n} className="dz-name-chip">{n}</code>)}
        </p>
      )}
      {isOpen ? (
        <SlotEditor {...props} params={params} optional={optional} readOnly={readOnly} onClose={() => setExpanded(null)} />
      ) : (
        <button
          type="button"
          id={id}
          className="dz-slot-preview"
          aria-expanded="false"
          aria-label={`Edit ${label}`}
          aria-invalid={hasErr || undefined}
          onClick={() => setExpanded(path)}
        >
          <pre className={unset ? 'dz-slot-empty' : undefined}>{unset ? (optional ? 'Any' : readOnly ? 'Not set' : 'Not set. Edit') : (preview ?? '\u2026')}</pre>
        </button>
      )}
      {!isOpen && <DiagnosticList items={diags} />}
    </div>
  )
}

interface SlotEditorProps extends RuleSlotProps {
  readOnly: boolean
  onClose: () => void
}

function SlotEditor({ path, kind, label, value, onChange, params = [], optional, readOnly, onClose }: SlotEditorProps) {
  const { catalog, definition } = useDesigner()
  const diags = useFieldDiagnostics(path)
  const blocksAllowed = useMediaQuery('(min-width: 700px) and (min-height: 420px)')
  const narrow = useMediaQuery('(max-width: 699px)')
  const [mode, setMode] = useState<Mode>(() => (!blocksAllowed ? 'text' : readModePref()))
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Diagnostic[]>([])
  const [text, setText] = useState<string | null>(typeof value === 'string' ? value : null)
  const [blocksInitial, setBlocksInitial] = useState<{ ast: Expr | Stmt[] | undefined } | null>(null)
  const [announce, setAnnounce] = useState('')
  const [parseDiags, setParseDiags] = useState<Diagnostic[]>([])
  const taRef = useRef<HTMLTextAreaElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const radioName = useId()
  const parseTimer = useRef<number | undefined>(undefined)
  const parseSeq = useRef(0)
  const valueRef = useRef(value)
  valueRef.current = value

  // Narrow screens always use text, regardless of preference.
  const effectiveMode: Mode = blocksAllowed ? mode : 'text'

  const toText = useCallback(async (): Promise<void> => {
    const v = valueRef.current
    if (typeof v === 'string') { setText(v); return }
    if (isUnset(v, kind)) { setText(''); return }
    setBusy(true)
    try { setText(await formatNode(v as Expr | Stmt[], kind)); setNotice([]) }
    catch (e) { setNotice([{ severity: 'error', path, message: e instanceof Error ? e.message : 'Could not show this as text.' }]) }
    finally { setBusy(false) }
  }, [kind, path])

  const toBlocks = useCallback(async (): Promise<boolean> => {
    const v = valueRef.current
    if (isUnset(v, kind)) { setBlocksInitial({ ast: undefined }); return true }
    if (typeof v !== 'string') { setBlocksInitial({ ast: v as Expr | Stmt[] }); return true }
    setBusy(true)
    try {
      const res = await designerApi.parse(v, kind)
      if (res.diagnostics.some(d => d.severity === 'error') || res.node === null) {
        setNotice(res.diagnostics.length > 0 ? res.diagnostics : [{ severity: 'error', path, message: 'That text cannot be shown as blocks yet. Fix it in the text editor first.' }])
        return false
      }
      setNotice([])
      setBlocksInitial({ ast: res.node })
      return true
    } catch (e) {
      setNotice([{ severity: 'error', path, message: e instanceof Error ? e.message : 'Could not read the text.' }])
      return false
    } finally { setBusy(false) }
  }, [kind, path])

  // Load whichever editor is active when the slot opens.
  useEffect(() => {
    if (effectiveMode === 'text') void toText()
    else void toBlocks().then(ok => { if (!ok) setMode('text') })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => () => window.clearTimeout(parseTimer.current), [])

  async function choose(next: Mode): Promise<void> {
    if (next === effectiveMode) return
    if (next === 'blocks') {
      const ok = await toBlocks()
      if (ok) { setMode('blocks'); writeModePref('blocks'); setAnnounce('Switched to block editor') }
    } else {
      setMode('text'); writeModePref('text')
      setBlocksInitial(null)
      await toText()
      setAnnounce('Switched to text editor')
    }
  }

  function onTextChange(next: string): void {
    setText(next)
    const stored: SlotValue = next.trim() === ''
      ? (optional ? undefined : kind === 'script' ? [] : '')
      : next
    onChange(stored)
    window.clearTimeout(parseTimer.current)
    const seq = ++parseSeq.current
    if (next.trim() === '') { setParseDiags([]); return }
    parseTimer.current = window.setTimeout(() => {
      designerApi.parse(next, kind)
        .then(r => { if (seq === parseSeq.current) setParseDiags(r.diagnostics) })
        .catch(() => { /* server unreachable: leave previous diagnostics */ })
    }, 500)
  }

  function insertAtCursor(snippet: string): void {
    const ta = taRef.current
    if (!ta || text === null) return
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const next = text.slice(0, start) + snippet + text.slice(end)
    onTextChange(next)
    requestAnimationFrame(() => {
      ta.focus()
      const pos = start + snippet.length
      ta.setSelectionRange(pos, pos)
    })
  }

  function close(): void {
    onClose()
    requestAnimationFrame(() => document.getElementById(fieldId(path))?.focus())
  }

  const allowRandom = kind === 'script'
  const shownDiags = useMemo(() => [...diags, ...parseDiags.filter(d => !diags.some(x => x.message === d.message))], [diags, parseDiags])

  return (
    <div className="dz-slot-editor" ref={headRef}>
      <div className="dz-slot-bar">
        <div className="dz-seg" role="radiogroup" aria-label={`Editor for ${label}`}>
          <label className={`dz-seg-opt${effectiveMode === 'blocks' ? ' on' : ''}${!blocksAllowed ? ' off' : ''}`}>
            <input type="radio" name={radioName} checked={effectiveMode === 'blocks'} disabled={!blocksAllowed || busy} onChange={() => void choose('blocks')} />
            Blocks
          </label>
          <label className={`dz-seg-opt${effectiveMode === 'text' ? ' on' : ''}`}>
            <input type="radio" name={radioName} checked={effectiveMode === 'text'} disabled={busy} onChange={() => void choose('text')} />
            Text
          </label>
        </div>
        <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={close}>Close</button>
      </div>
      {(!blocksAllowed || narrow) && (
        <p className="dz-hint">Blocks need a wider screen. Rotate your phone or use a tablet or computer.</p>
      )}
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>

      {effectiveMode === 'text' ? (
        text === null ? (
          <p className="dz-hint" aria-busy="true">Loading{'\u2026'}</p>
        ) : (
          <>
            <InsertMenu catalog={catalog} definition={definition} params={params} kind={kind} disabled={readOnly} allowRandom={allowRandom} onInsert={insertAtCursor} />
            <textarea
              ref={taRef}
              id={fieldId(path)}
              className="dz-textarea dz-code"
              value={text}
              readOnly={readOnly}
              spellCheck={false}
              rows={Math.min(14, Math.max(3, text.split('\n').length + 1))}
              aria-label={`${label} (text)`}
              aria-invalid={shownDiags.some(d => d.severity === 'error') || undefined}
              onChange={e => onTextChange(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); close() } }}
            />
          </>
        )
      ) : blocksInitial && catalog ? (
        <Suspense fallback={<p className="dz-hint" aria-busy="true">Loading block editor{'\u2026'}</p>}>
          <BlocklyEditor
            kind={kind}
            initial={blocksInitial.ast}
            catalog={catalog}
            definition={definition}
            params={params}
            allowRandom={allowRandom}
            readOnly={readOnly}
            label={label}
            onChange={ast => onChange(ast as SlotValue)}
            onSwitchToText={() => void choose('text')}
            onEscape={close}
          />
        </Suspense>
      ) : (
        <p className="dz-hint" aria-busy="true">Loading{'\u2026'}</p>
      )}
      <DiagnosticList items={[...notice, ...shownDiags]} />
    </div>
  )
}

type Common = Omit<RuleSlotProps, 'kind' | 'value' | 'onChange'>

/** A slot that holds one expression (AST or source text). */
export function ExprSlot(props: Common & { value: Expr | undefined; onChange: (v: Expr | undefined) => void }) {
  return <RuleSlot {...props} kind="expr" onChange={v => props.onChange(v as Expr | undefined)} />
}

/** A slot that holds a script (AST list or source text). */
export function ScriptSlot(props: Common & { value: Script | undefined; onChange: (v: Script | undefined) => void }) {
  return <RuleSlot {...props} kind="script" onChange={v => props.onChange(v as Script | undefined)} />
}
