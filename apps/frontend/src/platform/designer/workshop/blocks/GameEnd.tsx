// Game end, in Rules: one list of the rules that end the game (a "+" adds one from the object table), and "Winner" as a row of its own.
import { InfoButton } from '../../ui'
import type { BuilderBlock } from '../../../../engine/types'
import { useWorkshop } from '../ctx'
import '../problems.css'
import { BlockCard, TileNote } from './BlockCard'
import { commitBlock } from './commitBlock'
import { blocksOf, changeSettings, detachBlock, ownerOf, removeBlock, removalRisk, resetBlock, statusOf, winnerUnset, type ModelResult } from './blockModel'
import { handMadeTiles } from './handMade'
import { kindOf } from './registry'
import { winAnswers } from './mech/winner'
import { chooseWinner } from './tileFix'
import type { Settings } from './types'
import './blocks.css'

const HELP = 'Pick who wins when the game ends. Each choice writes ordinary rules, and changing a choice writes them again. '
  + 'If you edit one of those rules yourself, it shows Edited by hand: Keep my edits turns it into plain rules, and Reset writes it again from the choices.'

/** The card of a block that says how the game ends or who wins: its settings, and Remove. */
function GameBlockCard({ block: b }: { block: BuilderBlock | undefined }) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const k = b ? kindOf(b.kind) : undefined
  if (!b || !k) return null
  const title = k.line?.(def, b.set) ?? k.title
  const run = (label: string, fn: (d: typeof def) => ModelResult, coalesce?: string): void => { commitBlock(ws, label, fn, coalesce) }
  return (
    <BlockCard block={b} kind={{ ...k, title }} status={statusOf(def, b)} risk={removalRisk(def, b)} questions={k.controls(def, b.set)} readOnly={readOnly}
      onChange={(set, typing) => run(`Change ${k.title}`, d => changeSettings(d, b.id, set), typing ? `block:${b.id}` : undefined)}
      onRemove={() => run(`Remove ${k.title}`, d => removeBlock(d, b.id))}
      onDetach={() => run('Edits kept as plain rules', d => detachBlock(d, b.id))}
      onReset={() => run(`Reset ${k.title}`, d => resetBlock(d, b.id))} />
  )
}

export function EndBlockCard({ ruleId }: { ruleId: string }) {
  return <GameBlockCard block={ownerOf(useWorkshop().def, 'rules', ruleId)} />
}

/** Who wins: the same answers the question gives, as buttons; the chosen one has its settings under them. */
export function WinnerBlocks() {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const winner = blocksOf(def).find(b => kindOf(b.kind)?.group === 'winner')
  // A score written by hand already says who wins; one tap clears it (the toast has Undo).
  const made = winner ? undefined : handMadeTiles(def)[0]
  // An end rule that names its winner means "Whoever ends it"; one that cannot leaves every answer unpressed until one is picked.
  const unset = winnerUnset(def)
  const chosen = winner?.set
  const same = (a: Settings): boolean => (chosen ? chosen.who === a.who && (a.who !== 'best' || (chosen.of === a.of && chosen.best === a.best)) : a.who === 'ender' && !unset && !made)
  return (
    <section className="dz-bk-wrap" aria-label="Who wins">
      {!readOnly && (
        <div className="dz-bk-tiles" role="group" aria-label="Who wins">
          {winAnswers(def).map(a => (
            <button key={a.label} type="button" className="dz-bk-tile" aria-pressed={same(a.set)} onClick={() => { commitBlock(ws, `Winner: ${a.label}`, d => chooseWinner(d, a.set)) }}>{a.label}</button>
          ))}
        </div>
      )}
      {made && <TileNote id="dz-pb-note-win" lead="Hand-made" text={made.note} action={{ label: made.thing.kind === 'rule' ? 'Open the rule' : 'Open it', run: () => ws.select(made.thing) }} />}
      {made && !readOnly && <button type="button" className="dz-quiet" onClick={() => ws.commit('Clear the final score', d => ({ def: { ...d, result: { ...(d.result ?? {}), score: undefined } }, message: 'Cleared the final score.' }))}>Clear the final score</button>}
      {winner && (kindOf(winner.kind)?.controls(def, winner.set).length ?? 0) > 0 && <ul className="dz-bk-list" aria-label="Who wins"><GameBlockCard block={winner} /></ul>}
      <InfoButton text={HELP} label="About who wins" />
    </section>
  )
}
