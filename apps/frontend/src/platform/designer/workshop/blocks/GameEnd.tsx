// Game end, in Rules: one list of the rules that end the game (a "+" adds one from the object table), and "Winner" as a row of its own.
import { InfoButton } from '../../ui'
import { useWorkshop } from '../ctx'
import '../problems.css'
import { BlockCard, TileNote } from './BlockCard'
import { commitBlock } from './commitBlock'
import { blocksOf, changeSettings, detachBlock, ownerOf, removeBlock, removalRisk, resetBlock, setWinner, statusOf, winnerUnset, type ModelResult } from './blockModel'
import { handMadeTiles } from './handMade'
import { kindOf, kindsIn } from './registry'
import { applyNeed, needOf } from './tileFix'
import './blocks.css'

const HELP = 'Pick who wins when the game ends. Each choice writes ordinary rules, and changing a choice writes them again. '
  + 'If you edit one of those rules yourself, it shows Edited by hand: Keep my edits turns it into plain rules, and Reset writes it again from the choices.'

interface TileProps { id: string; icon: string; title: string; tip: string; lit?: boolean; pressed: boolean; disabled?: boolean; describedBy?: string; onClick: () => void }
/** One tile button: the same markup for every winner. */
function Tile({ id, icon, title, tip, lit, pressed, disabled, describedBy, onClick }: TileProps) {
  return (
    <button type="button" id={id} className={`dz-bk-tile${lit ? ' dz-pb-lit' : ''}`} disabled={disabled} aria-describedby={describedBy} title={tip} aria-label={`${title}: ${tip}`} aria-pressed={pressed} onClick={onClick}>
      <span aria-hidden="true" className="dz-bk-icon">{icon}</span>{title}
    </button>
  )
}

/** The card of a block that made an ending (a pile that runs out, a score that reaches a number): its settings, and Remove. */
export function EndBlockCard({ ruleId }: { ruleId: string }) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const b = ownerOf(def, 'rules', ruleId)
  const k = b ? kindOf(b.kind) : undefined
  if (!b || !k) return null
  const run = (label: string, fn: (d: typeof def) => ModelResult, coalesce?: string): void => { commitBlock(ws, label, fn, coalesce) }
  return (
    <BlockCard block={b} kind={k} status={statusOf(def, b)} risk={removalRisk(def, b)} questions={k.controls(def, b.set)} readOnly={readOnly}
      onChange={(set, typing) => run(`Change ${k.title}`, d => changeSettings(d, b.id, set), typing ? `block:${b.id}` : undefined)}
      onRemove={() => run(`Remove ${k.title}`, d => removeBlock(d, b.id))}
      onDetach={() => run('Edits kept as plain rules', d => detachBlock(d, b.id))}
      onReset={() => run(`Reset ${k.title}`, d => resetBlock(d, b.id))} />
  )
}

/** Who wins: a tile for each way. A tile whose value is missing adds it when picked, so no tile is ever greyed. */
export function WinnerBlocks() {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const blocks = blocksOf(def)
  const winner = blocks.find(b => kindOf(b.kind)?.group === 'winner')
  const made = handMadeTiles(def)
  const madeFor = (kind: string) => (blocks.some(b => b.kind === kind) ? undefined : made.find(h => h.tile === kind))
  // An end rule that names its winner (a hand that empties, a score reached) already means "Whoever ends it"; one that cannot (a pile runs out) leaves every tile unpressed until one is picked.
  const unset = winnerUnset(def)
  const madeWinner = !winner && ['win.most', 'win.points'].some(k => madeFor(k))
  // A ticked tile unticks, whoever wrote it: a hand-made score is cleared (the toast has Undo).
  const untickMade = (): void => { ws.commit('Clear the final score', d => ({ def: { ...d, result: { ...(d.result ?? {}), score: undefined } }, message: 'Cleared the final score.' })) }
  const pick = (kind: string, title: string): void => {
    // What the winner needs and the game lacks (a score, a hand) is added first, in the same step, so one Undo takes both back.
    commitBlock(ws, `Winner: ${title}`, d => {
      let cur = d
      const added: string[] = []
      for (let i = 0; i < 3; i++) {
        const s = kindOf(kind)?.start(cur)
        if (!s || !('reason' in s)) break
        const need = needOf(s.reason)
        const fixed = need.fix ? applyNeed(cur, need.fix.kind) : null
        if (!fixed) return { error: s.reason }
        cur = fixed.def
        added.push(fixed.message)
      }
      const r = setWinner(cur, kind)
      return 'error' in r ? r : { def: r.def, message: [...added, r.message].join(' ') }
    })
  }
  const hasFix = (kind: string): boolean => { const s = kindOf(kind)?.start(def); return !!s && 'reason' in s && needOf(s.reason).fix !== null }
  const stuck = (kind: string): string | null => { const s = kindOf(kind)?.start(def); return s && 'reason' in s && needOf(s.reason).fix === null ? s.reason : null }
  const winnerFixKind = (d: typeof def): boolean => { const s = kindOf('win.beats')?.start(d); return !!s && !('reason' in s) }
  const k0 = winner ? kindOf(winner.kind) : undefined
  return (
    <section className="dz-bk-wrap" aria-label="Who wins">
      {!readOnly && (
        <div className="dz-bk-tiles" role="group" aria-label="Who wins">
          {[...kindsIn('winner')].sort((a, b) => Number(b.kind === 'win.beats' && unset && !!winnerFixKind(def)) - Number(a.kind === 'win.beats' && unset && !!winnerFixKind(def))).map(k => {
            const on = winner?.kind === k.kind || (k.kind === 'win.ender' && !winner && !unset && !madeWinner)
            const h = winner ? undefined : madeFor(k.kind)
            const why = !on && !h ? stuck(k.kind) : null
            const noteId = `dz-pb-note-${k.kind}`
            return (
              <div key={k.kind} className="dz-pb-slot">
                <Tile id={noteId + '-tile'} icon={k.icon} title={k.title} lit={!!h} pressed={on || !!h} disabled={why !== null} describedBy={h ? noteId : undefined}
                  tip={h ? h.note : why ?? (hasFix(k.kind) && !on ? 'Adds what it needs' : k.tip)}
                  onClick={() => { if (h) untickMade(); else if (on && !winner) return; else if (on) commitBlock(ws, 'Winner: whoever ends it', d => setWinner(d, null)); else pick(k.kind, k.title) }} />
                {h && <TileNote id={noteId} lead="Hand-made" text={h.note} action={{ label: h.thing.kind === 'rule' ? 'Open the rule' : 'Open it', run: () => ws.select(h.thing) }} />}
              </div>
            )
          })}
        </div>
      )}
      {winner && k0 && k0.controls(def, winner.set).length > 0 && (
        <ul className="dz-bk-list" aria-label="Who wins">
          <BlockCard block={winner} kind={k0} status={statusOf(def, winner)} risk={removalRisk(def, winner)} questions={k0.controls(def, winner.set)} readOnly={readOnly}
            onChange={(set, typing) => commitBlock(ws, `Change ${k0.title}`, d => changeSettings(d, winner.id, set), typing ? `block:${winner.id}` : undefined)}
            onRemove={() => commitBlock(ws, `Remove ${k0.title}`, d => removeBlock(d, winner.id))}
            onDetach={() => commitBlock(ws, 'Edits kept as plain rules', d => detachBlock(d, winner.id))}
            onReset={() => commitBlock(ws, `Reset ${k0.title}`, d => resetBlock(d, winner.id))} />
        </ul>
      )}
      <InfoButton text={HELP} label="About who wins" />
    </section>
  )
}

