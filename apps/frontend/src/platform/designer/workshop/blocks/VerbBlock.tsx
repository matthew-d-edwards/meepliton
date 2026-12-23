// A verb block (Draw, Play, Move, Promote) opened in place: its questions, and for Move the painted squares.
import type { ReactNode } from 'react'
import type { BuilderBlock, Expr, GameDefinition } from '../../../../engine/types'
import { TextField } from '../../fields'
import { useWorkshop } from '../ctx'
import { BlockCard } from './BlockCard'
import { commitBlock } from './commitBlock'
import { changeSettings, detachBlock, removeBlock, removalRisk, resetBlock, statusOf, type ModelResult } from './blockModel'
import { MovePainter } from './MovePainter'
import { ensureDone } from './turn'
import { OnlyIf } from '../rules/MoveCard'
import { envForAction } from '../sentence/env'
import { MOVE, boardKindOf, readMove, type Offset } from './mech/move'
import { kindOf } from './registry'
import type { Settings } from './types'
import './blocks.css'

const kindOn = (def: GameDefinition, id: unknown) => { const b = (def.boards ?? []).find(x => x.id === id); return b ? boardKindOf(b) : null }

/** Changing the board of a Move makes the painted squares fit the new one. */
function resetFor(def: GameDefinition, b: BuilderBlock, set: Settings): Settings {
  const now = b.kind === MOVE ? kindOn(def, set.to) : null
  return now && now !== kindOn(def, b.set.to) ? { ...set, offs: now === 'hex' ? ['nw', 'ne'] : [[-1, 0]], flagOffs: [] } : set
}

/** The "Only if" tests the designer added to a move a tile made. */
const onlyOf = (set: Settings): { when: Expr; message: string }[] => (Array.isArray(set.only) ? (set.only as unknown as { when: Expr; message: string }[]) : [])

export function VerbBlock({ block: b }: { block: BuilderBlock }) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const k = kindOf(b.kind)
  if (!k) return null
  const status = statusOf(def, b)
  const run = (label: string, fn: (d: GameDefinition) => ModelResult, coalesce?: string): void => { commitBlock(ws, label, fn, coalesce) }
  let extra: ReactNode = null
  if (b.kind === MOVE) {
    const m = readMove(def, b.set)
    const bk = kindOn(def, m.to)
    if (bk) {
      extra = <MovePainter kind={bk} offs={m.offs} flag={m.flag} flagOffs={m.flagOffs} slide={m.slide} range={m.range} disabled={readOnly || status !== 'ok'}
        onChange={(which, next: Offset[]) => run('Paint movement', d => changeSettings(d, b.id, { ...b.set, [which]: next as unknown as Settings[string] }))}
        onRange={r => run('Change range', d => changeSettings(d, b.id, { ...b.set, mode: r.mode, range: r.range }))} />
    }
  }
  const own = (b.owns.actions ?? []).flatMap(id => def.actions.filter(x => x.id === id))
  const i = def.actions.findIndex(x => x.id === (own.find(a => a.input) ?? own[0])?.id)
  return (
    <>
      {i >= 0 && <TextField path={`actions[${i}].label`} label="Name" value={def.actions[i].label} onChange={v => run('Rename', d => changeSettings(d, b.id, { ...b.set, name: v }), `block:${b.id}:name`)} />}
      <ul className="dz-bk-list">
        <BlockCard block={b} kind={k} status={status} risk={removalRisk(def, b)} questions={k.controls(def, b.set)} readOnly={readOnly} extra={extra}
          onChange={(set, typing) => run(`Change ${k.title}`, d => changeSettings(set.turn === 'done' ? ensureDone(d) : d, b.id, resetFor(d, b, set)), typing ? `block:${b.id}` : undefined)}
          onRemove={() => run(`Remove ${k.title}`, d => removeBlock(d, b.id))}
          onDetach={() => run('Edits kept as plain rules', d => detachBlock(d, b.id))}
          onReset={() => run(`Reset ${k.title}`, d => resetBlock(d, b.id))} />
      </ul>
      {i >= 0 && <OnlyIf path={`block:${b.id}.only`} env={envForAction(def, def.actions[i])} readOnly={readOnly || status !== 'ok'} reqs={onlyOf(b.set)}
        onChange={f => run('Change only if', d => changeSettings(d, b.id, { ...b.set, only: f(onlyOf(b.set)) as unknown as Settings[string] }))} />}
    </>
  )
}
