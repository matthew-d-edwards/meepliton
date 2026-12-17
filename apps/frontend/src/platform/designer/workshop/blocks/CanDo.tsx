// "Can do": what players can do with a selected piece type or place. Each tile makes a verb block; its settings sit under the tiles.
import { ReactNode, useMemo } from 'react'
import type { BuilderBlock, GameDefinition } from '../../../../engine/types'
import { useWorkshop } from '../ctx'
import { WhenRow } from '../drawer/WhenRow'
import { BlockCard } from './BlockCard'
import { addBlock, blocksOf, changeSettings, detachBlock, removeBlock, resetBlock, statusOf, type ModelResult } from './blockModel'
import { MovePainter } from './MovePainter'
import { boardKindOf, boardOfSet, playFnFor, propsOf, readMove, togglesOf, type Offset } from './mech/verbs'
import { kindOf, kindsIn } from './registry'
import type { Settings } from './types'
import './blocks.css'

export type Subject = { kind: 'piece' | 'place'; id: string }

/** Starting settings for a tile, aimed at the selected thing. A string is why it cannot be used. */
function seed(def: GameDefinition, kind: string, who: Subject): Settings | string {
  const k = kindOf(kind)
  if (!k) return 'Unknown'
  const start = k.start(def)
  if ('reason' in start) return start.reason
  const set: Settings = { ...start.set }
  if (who.kind === 'piece') {
    const comp = (def.components ?? []).find(c => c.id === who.id)
    if (!comp) return 'Removed'
    if (kind === 'verb.move' || kind === 'verb.promote') {
      if (kind === 'verb.promote' && (comp.perPlayer !== true || togglesOf(comp).length === 0)) return 'Give the piece a yes/no value first'
      set.piece = comp.id
      if (kind === 'verb.move') {
        set.mirror = comp.perPlayer === true
        if (comp.perPlayer !== true) { set.onto = 'empty'; set.capture = 'none' }
      } else set.flag = togglesOf(comp)[0]
    } else if (kind === 'verb.play') {
      set.piece = comp.id
      set.match = propsOf(comp).slice(0, 2)
      const pile = (def.zones ?? []).find(z => z.scope === 'shared' && z.id !== comp.zone && z.id !== 'table') ?? (def.zones ?? []).find(z => z.scope === 'shared' && z.id !== comp.zone)
      if (pile) set.onto = pile.id
    } else if (kind === 'verb.draw') {
      if ((def.zones ?? []).some(z => z.id === comp.zone && z.scope === 'shared')) set.from = comp.zone
    }
  } else {
    const zone = (def.zones ?? []).find(z => z.id === who.id)
    if (!zone) return 'Removed'
    if (kind === 'verb.move' || kind === 'verb.promote') return 'Pieces move, places do not'
    if (kind === 'verb.draw') { if (zone.scope === 'shared') set.from = zone.id; else { set.to = zone.id; set.onlyStuck = playFnFor(def, zone.id) !== null } }
    if (kind === 'verb.play') { if (zone.scope === 'shared') set.onto = zone.id; else set.from = zone.id }
  }
  return set
}

function relevant(def: GameDefinition, b: BuilderBlock, who: Subject): boolean {
  if (who.kind === 'piece') {
    if (b.set.piece === who.id) return true
    const comp = (def.components ?? []).find(c => c.id === who.id)
    return b.kind === 'verb.draw' && !!comp && b.set.from === comp.zone
  }
  return b.set.from === who.id || b.set.onto === who.id || b.set.to === who.id
}

export function CanDo({ subject }: { subject: Subject }) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const blocks = blocksOf(def).filter(b => kindOf(b.kind)?.group === 'verb' && relevant(def, b, subject))
  const tiles = useMemo(() => kindsIn('verb').filter(k => typeof seed(def, k.kind, subject) !== 'string'), [def, subject])

  const run = (label: string, fn: (d: GameDefinition) => ModelResult): void => {
    ws.commit(label, d => { const r = fn(d); if ('error' in r) { ws.announce(r.error); return null } return { def: r.def, message: r.message } })
  }
  return (
    <div className="dz-cd">
      {!readOnly && (
        <div className="dz-cd-tiles" role="group" aria-label="Add something it can do">
          {tiles.map(k => (
            <button key={k.kind} type="button" className="dz-bk-tile" title={k.tip}
              onClick={() => run(`Add ${k.title}`, d => { const s = seed(d, k.kind, subject); return typeof s === 'string' ? { error: s } : addBlock(d, k.kind, { ...s, ...(ws.stageHint ? { stage: ws.stageHint } : {}) }) })}>
              <span aria-hidden="true" className="dz-bk-icon">{k.icon}</span>{k.title}
            </button>
          ))}
        </div>
      )}
      <WhenRow thing={subject} withChanges />
      {blocks.length > 0 && (
        <ul className="dz-bk-list" aria-label="What it can do">
          {blocks.map(b => {
            const k = kindOf(b.kind)
            if (!k) return null
            const status = statusOf(def, b)
            let extra: ReactNode = null
            if (b.kind === 'verb.move') {
              const m = readMove(b.set)
              const board = (def.boards ?? []).find(x => x.id === m.board)
              const bk = board ? boardKindOf(board) : null
              if (bk) {
                extra = <MovePainter kind={bk} offs={m.offs} flag={m.flag} flagOffs={m.flagOffs} slide={m.slide} disabled={readOnly || status !== 'ok'}
                  onChange={(which, next: Offset[]) => run('Paint movement', d => changeSettings(d, b.id, { ...b.set, [which]: next as unknown as Settings[string] }))} />
              }
            }
            return (
              <BlockCard key={b.id} block={b} kind={k} status={status} questions={k.controls(def, b.set)} readOnly={readOnly} extra={extra}
                onChange={set => run(`Change ${k.title}`, d => changeSettings(d, b.id, resetFor(d, b, set)))}
                onRemove={() => run(`Remove ${k.title}`, d => removeBlock(d, b.id))}
                onDetach={() => run('Keep my edits', d => detachBlock(d, b.id))}
                onReset={() => run(`Reset ${k.title}`, d => resetBlock(d, b.id))} />
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Changing the board or piece of a Move makes the painted squares fit the new board. */
function resetFor(def: GameDefinition, b: BuilderBlock, set: Settings): Settings {
  if (b.kind !== 'verb.move') return set
  const was = boardOfSet(def, String(b.set.board ?? ''))
  const now = boardOfSet(def, String(set.board ?? ''))
  if (was !== now && now) return { ...set, offs: now === 'hex' ? ['nw', 'ne'] : [[-1, 0]], flagOffs: [] }
  return set
}
