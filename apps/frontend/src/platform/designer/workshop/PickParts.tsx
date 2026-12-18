// The pickers a move's picks need beyond "Choices come from" (PickFrom.tsx): the kinds of an amounts pick, and where a walk starts.
// Each reads and writes the same rule text the engine stores, so what is chosen here reads the same in Fine-tune.
import { useId, useState } from 'react'
import type { ActionParamDef, Expr, GameDefinition } from '../../../engine/types'
import { previewGenerator } from '../boardGen'
import { ExprSlot } from '../slots/RuleSlot'
import { ChipInput } from '../ui'
import { readList, writeList } from './PickFrom'
import { baseEnv, isPiecePick, paramsFor } from './sentence/env'
import { itemsOf, pickClass } from './sentence/picks'

const LIST = '__list__'
const WRITE = '__write__'
const asText = (v: Expr | undefined): string | null => (typeof v === 'string' ? v.trim() : v === undefined ? '' : null)

// ── Kinds of an amounts pick ─────────────────────────────────────────────────

/** The columns a piece type's kinds can come from: those written on its sets, such as a good's "kind". */
function kindColumns(def: GameDefinition): { id: string; type: string; col: string }[] {
  const out: { id: string; type: string; col: string }[] = []
  for (const c of def.components) for (const col of new Set([...Object.keys(c.product ?? {}), ...Object.keys(c.props ?? {})])) out.push({ id: `${c.id}|${col}`, type: c.id, col })
  return out
}

const kindsOfText = (type: string, col: string): string => `kindsOf("${type}", "${col}")`

function kindsMode(def: GameDefinition, value: Expr | undefined): string {
  const t = asText(value)
  if (t === null) return WRITE
  if (t === '') return ''
  const ko = /^kindsOf\(\s*"([^"]*)"\s*,\s*"([^"]*)"\s*\)$/.exec(t)
  if (ko && kindColumns(def).some(k => k.id === `${ko[1]}|${ko[2]}`)) return `${ko[1]}|${ko[2]}`
  const list = readList(t)
  if (list && list.length > 0 && def.components.length > 0 && writeList(def.components.map(c => c.id)) === writeList(list)) return 'types'
  return list !== null ? LIST : WRITE
}

/** What the kinds of an amounts pick are: every piece type, the values of a column, a list typed in, or a rule. */
export function KindsFrom({ path, def, value, readOnly, onChange }: { path: string; def: GameDefinition; value: Expr | undefined; readOnly: boolean; onChange: (v: Expr) => void }) {
  const id = useId()
  const [writing, setWriting] = useState(false)
  const mode = writing ? WRITE : kindsMode(def, value)
  const cols = kindColumns(def)
  return (
    <div className="dz-field">
      <label className="dz-label" htmlFor={id}>Kinds</label>
      <select id={id} value={mode} disabled={readOnly}
        onChange={e => {
          const v = e.target.value
          setWriting(v === WRITE)
          if (v === LIST) onChange(writeList(readList(asText(value) ?? '') ?? []))
          else if (v === WRITE) onChange(asText(value) ?? '')
          else if (v === 'types') onChange(writeList(def.components.map(c => c.id)))
          else { const k = cols.find(x => x.id === v); if (k) onChange(kindsOfText(k.type, k.col)) }
        }}>
        <option value="" disabled>Choose the kinds</option>
        {def.components.length > 0 && <option value="types">Each kind of piece</option>}
        {cols.map(k => <option key={k.id} value={k.id}>{`${k.type}: each ${k.col}`}</option>)}
        <option value={LIST}>A short list I type in</option>
        <option value={WRITE}>Something else, written as a rule</option>
      </select>
      {mode === LIST && <ChipInput id={`${id}-list`} label="The kinds" values={readList(asText(value) ?? '') ?? []} readOnly={readOnly} placeholder="Type a kind and press Enter" onChange={vs => onChange(writeList(vs))} />}
      {mode === WRITE && <ExprSlot path={path} label="Kinds" value={value} hint={'A list of kinds, such as ["wood", "clay"].'} onChange={v => onChange(v ?? '')} />}
    </div>
  )
}

// ── Where a walk starts ──────────────────────────────────────────────────────

const FIXED = '__fixed__'

/** The ids and labels of a board's spaces, as the board will make them. */
function spacesOf(def: GameDefinition, boardId: string): { id: string; label: string }[] {
  const b = (def.boards ?? []).find(x => x.id === boardId)
  if (!b) return []
  const out = new Map<string, string>()
  for (const s of previewGenerator(b.generate).spaces) out.set(s.id, s.label || s.id)
  for (const s of b.spaces ?? []) { if ('off' in s) out.delete(s.id); else out.set(s.id, s.label || s.id) }
  return [...out].map(([id, label]) => ({ id, label }))
}

interface Start { mode: string; board?: string; space?: string }

function readStart(def: GameDefinition, value: Expr | undefined): Start {
  const t = asText(value)
  if (t === null) return { mode: WRITE }
  if (t === '') return { mode: '' }
  const so = /^spaceOf\(\s*(\w+)\s*\)$/.exec(t)
  if (so) return { mode: `piece:${so[1]}` }
  const sp = /^space\(\s*(\w+)\s*,\s*"([^"]*)"\s*\)$/.exec(t)
  if (sp && (def.boards ?? []).some(b => b.id === sp[1])) return { mode: FIXED, board: sp[1], space: sp[2] }
  if (/^\w+$/.test(t)) return { mode: `pick:${t}` }
  return { mode: WRITE }
}

/** "Start at" of a walk: a fixed space, where a piece chosen earlier is, or a space chosen earlier. */
export function SpaceFrom({ path, def, value, earlier, readOnly, onChange }: {
  path: string; def: GameDefinition; value: Expr | undefined; earlier: ActionParamDef[]; readOnly: boolean; onChange: (v: Expr) => void
}) {
  const id = useId()
  const [writing, setWriting] = useState(false)
  const env = baseEnv(def, { params: paramsFor(def, earlier) })
  const pieces = env.params.filter(p => isPiecePick(p, env))
  const spaces = env.params.filter(p => pickClass(p) === 'one' && !p.numeric && itemsOf(p.from, def) === 'space')
  const boards = (def.boards ?? []).filter(b => b.id)
  const cur = writing ? { mode: WRITE } : readStart(def, value)
  const options = cur.board ? spacesOf(def, cur.board) : []
  const known = cur.mode === '' || cur.mode === WRITE || cur.mode === FIXED || pieces.some(p => `piece:${p.name}` === cur.mode) || spaces.some(p => `pick:${p.name}` === cur.mode)
  const fixed = (board: string, space: string): string => `space(${board}, "${space}")`
  return (
    <div className="dz-field">
      <label className="dz-label" htmlFor={id}>Start at</label>
      <select id={id} value={known ? cur.mode : WRITE} disabled={readOnly}
        onChange={e => {
          const v = e.target.value
          setWriting(v === WRITE)
          if (v === WRITE) onChange(asText(value) ?? '')
          else if (v === FIXED) { const b = boards[0]; onChange(b ? fixed(b.id, spacesOf(def, b.id)[0]?.id ?? '0') : '') }
          else if (v.startsWith('piece:')) onChange(`spaceOf(${v.slice(6)})`)
          else if (v.startsWith('pick:')) onChange(v.slice(5))
        }}>
        <option value="" disabled>Choose where it starts</option>
        {pieces.map(p => <option key={p.name} value={`piece:${p.name}`}>{`Where ${p.label.toLowerCase()} is`}</option>)}
        {spaces.map(p => <option key={p.name} value={`pick:${p.name}`}>{`${p.label}, chosen earlier`}</option>)}
        {boards.length > 0 && <option value={FIXED}>A fixed space</option>}
        <option value={WRITE}>Something else, written as a rule</option>
      </select>
      {cur.mode === FIXED && cur.board && (
        <div className="dz-grid-2">
          <select aria-label="Board" value={cur.board} disabled={readOnly} onChange={e => onChange(fixed(e.target.value, spacesOf(def, e.target.value)[0]?.id ?? '0'))}>
            {boards.map(b => <option key={b.id} value={b.id}>{b.label || b.id}</option>)}
          </select>
          <select aria-label="Space" value={cur.space} disabled={readOnly} onChange={e => onChange(fixed(cur.board ?? '', e.target.value))}>
            {!options.some(o => o.id === cur.space) && <option value={cur.space}>{cur.space}</option>}
            {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </div>
      )}
      {(!known || cur.mode === WRITE) && <ExprSlot path={path} label="Start at" value={value} hint="Where the walk begins, such as spaceOf(piece)." onChange={v => onChange(v ?? '')} />}
    </div>
  )
}
