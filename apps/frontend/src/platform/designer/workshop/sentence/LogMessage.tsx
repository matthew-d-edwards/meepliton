// A log message made of pieces: words you type and values that fill in ("[your name] draws a card"). It is stored as the
// text joined with + (values wrapped in str() unless they are already words), which is what the rules language reads.
import type { Expr } from '../../../../engine/types'
import { bin, call, get, isBin, isCall, isGet, isLit, lit, ref } from './ast'
import { Choice, Env, choicesFor } from './env'
import { FormulaSlot } from './Formula'
import { DraftInput } from './Slots'

type Part = { kind: 'text'; value: string } | { kind: 'value'; node: Expr }

const isWords = (n: Expr): boolean => isGet(n) && n.prop === 'name'

function flatten(e: Expr, out: Part[]): void {
  if (isBin(e, '+')) { flatten(e.left, out); flatten(e.right, out); return }
  if (isLit(e)) { out.push({ kind: 'text', value: e.value }); return }
  if (isCall(e, 'str') && e.args.length === 1) { out.push({ kind: 'value', node: e.args[0] as Expr }); return }
  out.push({ kind: 'value', node: e })
}

/** The parts of a message, or null when it is not a plain join of words and values. */
export function readMessage(e: Expr): Part[] | null {
  if (isLit(e)) return [{ kind: 'text', value: e.value }]
  if (isCall(e, 'str') && e.args.length === 1) return [{ kind: 'value', node: e.args[0] as Expr }]
  if (!isBin(e, '+')) return null
  const parts: Part[] = []
  flatten(e, parts)
  if (!parts.some(p => p.kind === 'text')) return null
  return parts
}

/** Is this value already words (so it needs no str() around it)? */
function isTextNode(n: Expr): boolean {
  if (isLit(n) || isWords(n) || isCall(n, 'str') || isCall(n, 'join') || isCall(n, 'upper') || isCall(n, 'lower')) return true
  if (isBin(n, '+')) return isTextNode(n.left) || isTextNode(n.right)
  if (typeof n === 'object' && n !== null && n.op === 'cond') return isTextNode(n.then) || isTextNode(n.else)
  return false
}

function toNode(p: Part): Expr { return p.kind === 'text' ? lit(p.value) : isTextNode(p.node) ? p.node : call('str', p.node) }

export function writeMessage(parts: Part[]): Expr {
  const ps = parts.length === 0 ? [{ kind: 'text', value: '' } as Part] : parts
  // A value first would add numbers, not join words: start with an empty piece of text.
  const first = ps[0].kind === 'text' || isTextNode(ps[0].node) ? [] : [lit('')]
  const nodes = [...first, ...ps.map(toNode)]
  return nodes.slice(1).reduce<Expr>((acc, n) => bin('+', acc, n), nodes[0])
}

function valueChoices(env: Env): Choice[] {
  return [
    { node: get(ref('me'), 'name'), label: 'your name' },
    { node: get(ref('current'), 'name'), label: 'the current player\u2019s name' },
    ...env.playerVars.map(v => ({ node: get(ref(v), 'name'), label: `${v === 'player' ? 'the player' : v === 'previous' ? 'the last player' : 'that player'}\u2019s name` })),
    ...choicesFor(env, 'number'),
  ]
}

export function MessageEditor({ node, env, ro, onChange }: { node: Expr; env: Env; ro: boolean; onChange: (n: Expr) => void }) {
  const parts = readMessage(node) ?? [{ kind: 'text', value: '' } as Part]
  const set = (next: Part[]): void => onChange(writeMessage(next))
  const choices = valueChoices(env)
  return (
    <span className="dz-sl-group dz-message">
      {parts.map((p, i) => (
        <span key={i} className="dz-msg-part">
          {p.kind === 'text'
            ? <DraftInput label={`Words ${i + 1}`} value={p.value} disabled={ro} onCommit={v => set(parts.map((x, j) => (j === i ? { kind: 'text', value: v } : x)))} />
            : <FormulaSlot label={`Value ${i + 1}`} node={p.node} env={env} mode="any" ro={ro} depth={1} onChange={n => set(parts.map((x, j) => (j === i ? { kind: 'value', node: n } : x)))} />}
          {!ro && parts.length > 1 && <button type="button" className="dz-icon-btn" aria-label={`Remove part ${i + 1} of the message`} title={`Remove part ${i + 1} of the message`} onClick={() => set(parts.filter((_, j) => j !== i))}>{'\u2715'}</button>}
        </span>
      ))}
      {!ro && (
        <>
          <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => set([...parts, { kind: 'text', value: ' ' }])}>Add words</button>
          <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => set([...parts, { kind: 'value', node: choices[0].node }])}>Add a value</button>
          {parts[0]?.kind === 'text' && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => set([{ kind: 'value', node: get(ref('me'), 'name') }, ...parts])}>Add a name at the start</button>}
        </>
      )}
    </span>
  )
}
