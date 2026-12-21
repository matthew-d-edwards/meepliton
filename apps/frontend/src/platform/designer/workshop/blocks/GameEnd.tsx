// "Game end" in Rules: how the game ends and who wins, as tiles. Each tile is a block that writes the rules.
import { useMemo } from 'react'
import { InfoButton } from '../../ui'
import { useWorkshop } from '../ctx'
import { nameOf } from '../model'
import * as C from '../commands'
import type { CmdResult } from '../commands'
import '../problems.css'
import { BlockCard, TileNote } from './BlockCard'
import { commitBlock } from './commitBlock'
import { addBlock, blocksOf, changeSettings, detachBlock, removeBlock, removalRisk, resetBlock, setWinner, statusOf, type ModelResult } from './blockModel'
import { handMadeTiles } from './handMade'
import { addEndRule, lineReason, readLineRule, setLineRule } from './endRules'
import { Stepper } from '../sentence/Slots'
import { kindOf, kindsIn } from './registry'
import { applyNeed, needOf, type NeedKind } from './tileFix'
import './blocks.css'

const HELP = 'Pick how the game ends and who wins. Each choice writes ordinary rules, and changing a choice writes them again. '
  + 'If you edit one of those rules yourself, it shows Edited by hand: Keep my edits turns it into plain rules, and Reset writes it again from the choices.'

interface TileProps { id: string; icon: string; title: string; tip: string; lit?: boolean; pressed: boolean; disabled?: boolean; describedBy?: string; onClick: () => void }
/** One tile button: the same markup for every way the game ends and every winner. */
function Tile({ id, icon, title, tip, lit, pressed, disabled, describedBy, onClick }: TileProps) {
  return (
    <button type="button" id={id} className={`dz-bk-tile${lit ? ' dz-pb-lit' : ''}`} disabled={disabled} aria-describedby={describedBy} title={tip} aria-pressed={pressed} onClick={onClick}>
      <span aria-hidden="true" className="dz-bk-icon">{icon}</span>{title}
    </button>
  )
}

/** The two ways to end that are only plain rules, not blocks with settings. */
const RULE_TILES = [
  { kind: 'end.line' as const, title: 'In a line', icon: '\u2261', tip: 'The game ends when a player has 3 in a line on a board' },
  { kind: 'end.full' as const, title: 'Board full', icon: '\u25A6', tip: 'The game ends in a draw when no space is left' },
]

export function GameEndBlocks() {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const blocks = blocksOf(def)
  const ends = blocks.filter(b => kindOf(b.kind)?.group === 'end')
  const winner = blocks.find(b => kindOf(b.kind)?.group === 'winner')
  const boards = (def.boards ?? []).filter(b => b.generate?.kind === 'grid' || b.generate?.kind === 'hex')
  const startable = useMemo(() => Object.fromEntries([...kindsIn('end'), ...kindsIn('winner')].map(k => [k.kind, k.start(def)])), [def])
  // What the game already does by hand: such a tile is lit and opens that rule, and is not offered again as a way to add one.
  const made = useMemo(() => handMadeTiles(def), [def])
  const lineMade = made.find(m => m.tile === 'end.line')
  const lineRuleDef = lineMade && lineMade.thing.kind === 'rule' ? (def.rules ?? []).find(r => r.id === lineMade.thing.id) : undefined
  const line = lineRuleDef ? readLineRule(lineRuleDef) : null
  const madeFor = (kind: string) => (blocks.some(b => b.kind === kind) ? undefined : made.find(h => h.tile === kind))
  const madeWinner = !winner && ['win.most', 'win.points'].some(k => madeFor(k))
  const openMade = (kind: string): void => { const h = madeFor(kind); if (h) ws.select(h.thing) }
  // A ticked tile unticks, whoever wrote it: a hand-made ending is deleted (the view stays where it is; Undo is in the toast), a hand-made score is cleared.
  const untickMade = (kind: string): void => {
    const h = madeFor(kind)
    if (!h) return
    if (h.thing.kind === 'rule') ws.commit(`Delete ${nameOf(def, h.thing)}`, d => { const r = C.deleteThing(d, h.thing); return r ? { def: r.def, message: r.message } : null })
    else ws.commit('Clear the final score', d => ({ def: { ...d, result: { ...(d.result ?? {}), score: undefined } }, message: 'Cleared the final score.' }))
  }
  // These fixes make something to fill in, so they go to it; the rest stay here and the tile simply lights up.
  const GO_THERE: NeedKind[] = ['column', 'toggle']
  const fix = (kind: NeedKind, label: string): void => {
    ws.commit(label, d => {
      const r = applyNeed(d, kind)
      return r && !GO_THERE.includes(kind) ? ({ def: r.def, message: r.message } satisfies CmdResult) : r
    })
  }

  const run = (label: string, fn: (d: typeof def) => ModelResult): void => {
    commitBlock(ws, label, fn)
  }
  const card = (b: (typeof blocks)[number]) => {
    const k = kindOf(b.kind)
    if (!k) return null
    return (
      <BlockCard key={b.id} block={b} kind={k} status={statusOf(def, b)} risk={removalRisk(def, b)} questions={k.controls(def, b.set)} readOnly={readOnly}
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
              const h = madeFor(k.kind)
              const on = ends.find(b => b.kind === k.kind)
              const need = reason !== null && !h && !on ? needOf(reason) : null
              const noteId = `dz-pb-note-${k.kind}`
              return (
                <div key={k.kind} className="dz-pb-slot">
                  <Tile id={noteId + '-tile'} icon={k.icon} title={k.title} lit={!!h} pressed={!!h || !!on} disabled={reason !== null && !h && !on} describedBy={h || need ? noteId : undefined}
                    tip={h ? h.note : on ? `Remove ${k.title}` : reason ?? k.tip}
                    onClick={() => { if (h) untickMade(k.kind); else if (on) run(`Remove ${k.title}`, d => removeBlock(d, on.id)); else run(`Add ${k.title}`, d => addBlock(d, k.kind)) }} />
                  {h && <TileNote id={noteId} lead="Hand-made" text={h.note} action={{ label: 'Open the rule', run: () => openMade(k.kind) }} />}
                  {need && <TileNote id={noteId} lead={need.text} action={need.fix ? { label: need.fix.label, run: () => fix(need.fix!.kind, need.fix!.label) } : undefined} />}
                </div>
              )
            })}
            {RULE_TILES.map(t => {
              const h = made.find(m => m.tile === t.kind)
              const reason = lineReason(def, t.kind)
              const need = reason !== null && !h ? needOf(reason) : null
              const noteId = `dz-pb-note-${t.kind}`
              return (
                <div key={t.kind} className="dz-pb-slot">
                  <Tile id={noteId + '-tile'} icon={t.icon} title={t.title} lit={!!h} pressed={!!h} disabled={reason !== null && !h} describedBy={h || need ? noteId : undefined} tip={h ? h.note : reason ?? t.tip}
                    onClick={() => { if (h) untickMade(t.kind); else ws.commit(`Add ${t.title}`, d => { const r = addEndRule(d, t.kind); return r ? { def: r.def, message: r.message } : null }) }} />
                  {h && <TileNote id={noteId} lead="Rule" text={t.kind === 'end.line' && line ? undefined : h.note} action={{ label: 'Open the rule', run: () => openMade(t.kind) }} />}
                  {need && <TileNote id={noteId} lead={need.text} />}
                </div>
              )
            })}
            {line && lineMade && (
              <p className="dz-pb-why dz-pb-line">
                <Stepper label="In a row" value={line.n} min={2} disabled={readOnly} onChange={n => ws.commit('Change how many in a line', d => { const nd = setLineRule(d, lineMade.thing.id, { n }); return nd ? { def: nd, message: 'Changed the line rule.' } : null })} />
                {' in a line on '}
                {boards.length > 1
                  ? <select className="dz-sl" aria-label="Board" value={line.board} disabled={readOnly} onChange={e => ws.commit('Change the board', d => { const nd = setLineRule(d, lineMade.thing.id, { board: e.target.value }); return nd ? { def: nd, message: 'Changed the line rule.' } : null })}>
                    {boards.map(b => <option key={b.id} value={b.id}>{b.label || b.id}</option>)}
                  </select>
                  : <span>{boards[0]?.label || line.board}</span>}
                {' wins'}
              </p>
            )}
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
              const h = winner ? undefined : madeFor(k.kind)
              const need = reason !== null && !on && !h ? needOf(reason) : null
              const noteId = `dz-pb-note-${k.kind}`
              return (
                <div key={k.kind} className="dz-pb-slot">
                  <Tile id={noteId + '-tile'} icon={k.icon} title={k.title} lit={!!h} pressed={on || !!h} disabled={reason !== null && !on && !h} describedBy={h || need ? noteId : undefined} tip={h ? h.note : reason ?? k.tip}
                    onClick={() => { if (h) untickMade(k.kind); else if (on) run('Winner: whoever ends it', d => setWinner(d, null)); else run(`Winner: ${k.title}`, d => setWinner(d, k.kind)) }} />
                  {h && <TileNote id={noteId} lead="Hand-made" text={h.note} action={{ label: h.thing.kind === 'rule' ? 'Open the rule' : 'Open it', run: () => openMade(k.kind) }} />}
                  {need && <TileNote id={noteId} lead={need.text} action={need.fix ? { label: need.fix.label, run: () => fix(need.fix!.kind, need.fix!.label) } : undefined} />}
                </div>
              )
            })}
            <div className="dz-pb-slot">
              <Tile id="dz-pb-note-whoever-tile" icon={'\u2460'} title="Whoever ends it" pressed={!winner && !madeWinner} tip="Whoever meets the ending wins; no winner when nobody does"
                onClick={() => { if (winner) run('Winner: whoever ends it', d => setWinner(d, null)) }} />
            </div>
          </div>
        )}
        {winner && <ul className="dz-bk-list" aria-label="Who wins">{card(winner)}</ul>}
      </div>
    </section>
  )
}
