// "Game end" in Rules: how the game ends and who wins, as tiles. Each tile is a block that writes the rules.
import { useMemo } from 'react'
import { InfoButton } from '../../ui'
import { useWorkshop } from '../ctx'
import { BlockCard } from './BlockCard'
import { addBlock, blocksOf, changeSettings, detachBlock, removeBlock, resetBlock, setWinner, statusOf, type ModelResult } from './blockModel'
import { kindOf, kindsIn } from './registry'
import './blocks.css'

const HELP = 'Pick how the game ends and who wins. Each choice writes ordinary rules, and changing a choice writes them again. '
  + 'If you edit one of those rules yourself, it shows Edited by hand: Keep my edits turns it into plain rules, and Reset writes it again from the choices.'

export function GameEndBlocks() {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const blocks = blocksOf(def)
  const ends = blocks.filter(b => kindOf(b.kind)?.group === 'end')
  const winner = blocks.find(b => kindOf(b.kind)?.group === 'winner')
  const startable = useMemo(() => Object.fromEntries([...kindsIn('end'), ...kindsIn('winner')].map(k => [k.kind, k.start(def)])), [def])

  const run = (label: string, fn: (d: typeof def) => ModelResult): void => {
    ws.commit(label, d => { const r = fn(d); return 'error' in r ? null : { def: r.def, message: r.message } })
  }
  const card = (b: (typeof blocks)[number]) => {
    const k = kindOf(b.kind)
    if (!k) return null
    return (
      <BlockCard key={b.id} block={b} kind={k} status={statusOf(def, b)} questions={k.controls(def, b.set)} readOnly={readOnly}
        onChange={set => run(`Change ${k.title}`, d => changeSettings(d, b.id, set))}
        onRemove={() => run(`Remove ${k.title}`, d => removeBlock(d, b.id))}
        onDetach={() => run('Keep my edits', d => detachBlock(d, b.id))}
        onReset={() => run(`Reset ${k.title}`, d => resetBlock(d, b.id))} />
    )
  }

  return (
    <section className="dz-bk-wrap" aria-label="How the game ends and who wins">
      <div className="dz-bk-group">
        <h4 className="dz-ri-sub">Ends when <InfoButton text={HELP} label="About Game end" /></h4>
        {ends.length > 0 && <ul className="dz-bk-list" aria-label="Ways the game ends">{ends.map(card)}</ul>}
        {!readOnly && (
          <div className="dz-bk-tiles" role="group" aria-label="Add a way the game ends">
            {kindsIn('end').map(k => {
              const s = startable[k.kind]
              const reason = 'reason' in s ? s.reason : null
              return (
                <button key={k.kind} type="button" className="dz-bk-tile" disabled={reason !== null} title={reason ?? k.tip}
                  onClick={() => run(`Add ${k.title}`, d => addBlock(d, k.kind))}>
                  <span aria-hidden="true" className="dz-bk-icon">{k.icon}</span>{k.title}
                </button>
              )
            })}
          </div>
        )}
      </div>
      <div className="dz-bk-group">
        <h4 className="dz-ri-sub">Winner</h4>
        {!readOnly && (
          <div className="dz-bk-tiles" role="group" aria-label="Who wins">
            {kindsIn('winner').map(k => {
              const s = startable[k.kind]
              const reason = 'reason' in s ? s.reason : null
              const on = winner?.kind === k.kind
              return (
                <button key={k.kind} type="button" className="dz-bk-tile" aria-pressed={on} disabled={reason !== null && !on} title={reason ?? k.tip}
                  onClick={() => { if (!on) run(`Winner: ${k.title}`, d => setWinner(d, k.kind)) }}>
                  <span aria-hidden="true" className="dz-bk-icon">{k.icon}</span>{k.title}
                </button>
              )
            })}
            <button type="button" className="dz-bk-tile" aria-pressed={!winner} title="Whoever meets the ending wins; no winner when nobody does"
              onClick={() => { if (winner) run('Winner: whoever ends it', d => setWinner(d, null)) }}>
              <span aria-hidden="true" className="dz-bk-icon">{'\u2460'}</span>Whoever ends it
            </button>
          </div>
        )}
        {winner && <ul className="dz-bk-list" aria-label="Who wins">{card(winner)}</ul>}
      </div>
    </section>
  )
}
