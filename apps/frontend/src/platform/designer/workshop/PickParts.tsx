// The pickers a move's picks need beyond "From": the kinds of an amounts pick, and where a walk starts.
// Each is the same short menu every slot has (the game's own things by name, then ways to make one); what is chosen is saved as the same rule text.
import { useState } from 'react'
import type { ActionParamDef, Expr, GameDefinition } from '../../../engine/types'
import { previewGenerator } from '../boardGen'
import { ExprSlot } from '../slots/RuleSlot'
import { FineTune } from './sentence/FineTune'
import { PickFromSlot } from './sentence/Cards'
import { TypedMenu } from './sentence/Slots'
import { H, SlotItem, VALUE_CAP, leafId } from './sentence/slotTypes'
import { baseEnv, describe, isPiecePick, paramsFor } from './sentence/env'
import { itemsOf, pickClass } from './sentence/picks'
import { call, lit, ref } from './sentence/ast'

const asText = (v: Expr | undefined): string | null => (typeof v === 'string' ? v.trim() : v === undefined ? '' : null)

// ── Kinds of an amounts pick ─────────────────────────────────────────────────

/** The columns a piece type's kinds can come from: those written on its sets, such as a good's "kind". */
function kindColumns(def: GameDefinition): { type: string; col: string }[] {
  const out: { type: string; col: string }[] = []
  for (const c of def.components) for (const col of new Set([...Object.keys(c.product ?? {}), ...Object.keys(c.props ?? {})])) out.push({ type: c.id, col })
  return out
}

/** The ways to say what the kinds are, by name: each kind of piece, or each value of a column. */
function kindItems(def: GameDefinition): SlotItem[] {
  const mk = (label: string, node: Expr, rank: number): SlotItem => ({ id: leafId(node), label, group: H.work, node, rank })
  return [
    ...(def.components.length > 0 ? [mk('each kind of piece', { op: 'list', items: def.components.map(c => lit(c.id)) }, 40)] : []),
    ...kindColumns(def).map((k, i) => mk(`each ${k.col} of ${k.type}`, call('kindsOf', lit(k.type), lit(k.col)), 41 + i)),
  ]
}

/** What the kinds of an amounts pick are: every piece type, the values of a column, or a list written out. */
export function KindsFrom({ path, def, value, readOnly, onChange }: { path: string; def: GameDefinition; value: Expr | undefined; readOnly: boolean; onChange: (v: Expr) => void }) {
  return <PickFromSlot path={path} label="Kinds" value={value} env={baseEnv(def)} ro={readOnly} extra={kindItems(def)} onChange={onChange} />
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
  if (t === null) return { mode: 'other' }
  if (t === '') return { mode: '' }
  const so = /^spaceOf\(\s*(\w+)\s*\)$/.exec(t)
  if (so) return { mode: `piece:${so[1]}` }
  const sp = /^space\(\s*(\w+)\s*,\s*"([^"]*)"\s*\)$/.exec(t)
  if (sp && (def.boards ?? []).some(b => b.id === sp[1])) return { mode: FIXED, board: sp[1], space: sp[2] }
  if (/^\w+$/.test(t)) return { mode: `pick:${t}` }
  return { mode: 'other' }
}

/** "Start at" of a walk: where a piece chosen earlier is, a space chosen earlier, or a particular space. */
export function SpaceFrom({ path, def, value, earlier, readOnly, onChange }: {
  path: string; def: GameDefinition; value: Expr | undefined; earlier: ActionParamDef[]; readOnly: boolean; onChange: (v: Expr) => void
}) {
  const [fixedPicked, setFixedPicked] = useState(false)
  const env = baseEnv(def, { params: paramsFor(def, earlier) })
  const pieces = env.params.filter(p => isPiecePick(p, env))
  const spaces = env.params.filter(p => pickClass(p) === 'one' && !p.numeric && itemsOf(p.from, def) === 'space')
  const boards = (def.boards ?? []).filter(b => b.id)
  const cur = fixedPicked && readStart(def, value).mode !== FIXED ? { mode: FIXED } as Start : readStart(def, value)
  const fixed = (board: string, space: string): string => `space(${board}, "${space}")`
  const items: SlotItem[] = [
    ...spaces.map((p, i) => ({ id: `pick:${p.name}`, label: describe(ref(p.name), env) ?? p.label, group: H.picks, rank: i })),
    ...pieces.map((p, i) => ({ id: `piece:${p.name}`, label: `where ${describe(ref(p.name), env) ?? p.label} is`, group: H.work, rank: 10 + i })),
    ...(boards.length > 0 ? [{ id: FIXED, label: 'a particular space', group: H.work, rank: 20 }] : []),
  ]
  const known = items.find(i => i.id === cur.mode)
  const options = cur.board ? spacesOf(def, cur.board) : []
  const pick = (it: SlotItem): void => {
    if (it.id === FIXED) { setFixedPicked(true); const b = boards[0]; onChange(b ? fixed(b.id, spacesOf(def, b.id)[0]?.id ?? '0') : ''); return }
    setFixedPicked(false)
    if (it.id.startsWith('piece:')) onChange(`spaceOf(${it.id.slice(6)})`)
    else if (it.id.startsWith('pick:')) onChange(it.id.slice(5))
  }
  const other = cur.mode === 'other' || (cur.mode !== '' && !known)
  return (
    <div className="dz-field">
      <span className="dz-label">Start at</span>
      {other
        ? <FineTune><ExprSlot path={path} label="Start at" value={value} hint="Where the walk begins, such as spaceOf(piece)." onChange={v => onChange(v ?? '')} /></FineTune>
        : <TypedMenu label="Start at" text={known?.label ?? (cur.mode === '' ? 'Choose' : 'a particular space')} items={items} currentId={known?.id ?? null} ro={readOnly} onPick={pick} />}
      {cur.mode === FIXED && cur.board && (
        <span className="dz-fbox">
          <TypedMenu label="Board" text={boards.find(b => b.id === cur.board)?.label || cur.board} items={boards.map((b, i) => ({ id: b.id, label: b.label || b.id, group: H.spaces, rank: i }))} currentId={cur.board} ro={readOnly}
            onPick={it => onChange(fixed(it.id, spacesOf(def, it.id)[0]?.id ?? '0'))} />
          <TypedMenu label="Space" text={options.find(o => o.id === cur.space)?.label ?? cur.space ?? ''} cap={VALUE_CAP} items={options.map((o, i) => ({ id: o.id, label: o.label, group: H.spaces, rank: i }))} currentId={cur.space ?? null} ro={readOnly}
            onPick={it => onChange(fixed(cur.board ?? '', it.id))} />
        </span>
      )}
    </div>
  )
}
