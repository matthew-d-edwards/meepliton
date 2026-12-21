// A verb block (Draw, Play, Move, Promote) opened in place: its questions, and for Move the painted squares.
import type { ReactNode } from 'react'
import type { BuilderBlock, GameDefinition } from '../../../../engine/types'
import { useWorkshop } from '../ctx'
import { BlockCard } from './BlockCard'
import { commitBlock } from './commitBlock'
import { changeSettings, detachBlock, removeBlock, removalRisk, resetBlock, statusOf, type ModelResult } from './blockModel'
import { MovePainter } from './MovePainter'
import { boardKindOf, boardOfSet, readMove, type Offset } from './mech/verbs'
import { kindOf } from './registry'
import type { Settings } from './types'
import './blocks.css'

/** Changing the board or piece of a Move makes the painted squares fit the new board. */
function resetFor(def: GameDefinition, b: BuilderBlock, set: Settings): Settings {
  if (b.kind !== 'verb.move') return set
  const was = boardOfSet(def, String(b.set.board ?? ''))
  const now = boardOfSet(def, String(set.board ?? ''))
  if (was !== now && now) return { ...set, offs: now === 'hex' ? ['nw', 'ne'] : [[-1, 0]], flagOffs: [] }
  return set
}

export function VerbBlock({ block: b }: { block: BuilderBlock }) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const k = kindOf(b.kind)
  if (!k) return null
  const status = statusOf(def, b)
  const run = (label: string, fn: (d: GameDefinition) => ModelResult): void => { commitBlock(ws, label, fn) }
  let extra: ReactNode = null
  if (b.kind === 'verb.move') {
    const m = readMove(b.set)
    const board = (def.boards ?? []).find(x => x.id === m.board)
    const bk = board ? boardKindOf(board) : null
    if (bk) {
      extra = <MovePainter kind={bk} offs={m.offs} flag={m.flag} flagOffs={m.flagOffs} slide={m.slide} range={m.range} disabled={readOnly || status !== 'ok'}
        onChange={(which, next: Offset[]) => run('Paint movement', d => changeSettings(d, b.id, { ...b.set, [which]: next as unknown as Settings[string] }))}
        onRange={r => run('Change range', d => changeSettings(d, b.id, { ...b.set, mode: r.mode, range: r.range }))} />
    }
  }
  return (
    <ul className="dz-bk-list">
      <BlockCard block={b} kind={k} status={status} risk={removalRisk(def, b)} questions={k.controls(def, b.set)} readOnly={readOnly} extra={extra}
        onChange={set => run(`Change ${k.title}`, d => changeSettings(d, b.id, resetFor(d, b, set)))}
        onRemove={() => run(`Remove ${k.title}`, d => removeBlock(d, b.id))}
        onDetach={() => run('Keep my edits', d => detachBlock(d, b.id))}
        onReset={() => run(`Reset ${k.title}`, d => resetBlock(d, b.id))} />
    </ul>
  )
}

/** A verb block in one line: "Draw · from Draw pile · into Hand" (its title, then the first choices it was given). */
export function verbLine(def: GameDefinition, b: BuilderBlock): string {
  const k = kindOf(b.kind)
  if (!k) return b.kind
  const said = k.controls(def, b.set).flatMap(q => {
    if (q.kind !== 'choice') return []
    const label = q.options.find(o => o.value === String(b.set[q.id] ?? q.default))?.label
    return label ? [`${q.label.toLowerCase()} ${label}`] : []
  }).slice(0, 3)
  return [k.title, ...said].join(' \u00B7 ')
}
