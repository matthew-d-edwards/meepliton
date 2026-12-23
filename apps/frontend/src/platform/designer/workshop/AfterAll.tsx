// The one question about the end of a round, asked where the designer is: when a shared place is first given cards (does it play by itself?), from the to-do
// "Everyone is finished for this round", and from "Who wins?". Each answer writes its rules in one step and says what it wrote.
import { isPlay } from './blocks/mech/move'
import { ReactNode, useEffect, useRef, useState } from 'react'
import type { GameDefinition } from '../../../engine/types'
import { Dialog } from '../ui'
import { useWorkshop } from './ctx'
import { FINISHED, applyEnd, askedAfter, noMoreDraws, selfPlayers } from './afterAll'
import { winAnswers, type WinAnswer } from './blocks/mech/winner'
import { openAfterAll, useAsked, type AfterAllMode } from './ask'
import { addBlock, blocksOf, changeSettings, winnerUnset, type ModelResult } from './blocks/blockModel'
import { commitBlock } from './blocks/commitBlock'
import { Questions } from './blocks/BlockCard'
import { kindOf } from './blocks/registry'
import { zoneLabel } from './sentence/env'
import { Also } from './Also'
import { preferredNumber, presetOf } from './total'
import { FillAsk } from './FillAsk'
import { filledBy } from './blocks/mech/fill'
import './makePrompt.css'

/** Mounted once in the Workshop. */
export function AfterAll(): ReactNode {
  const ws = useWorkshop()
  const [about, setAsk] = useAsked('afterAll')
  const prev = useRef<GameDefinition>(ws.def)
  const asked = useRef(new Set<string>())
  useEffect(() => {
    const was = prev.current
    prev.current = ws.def
    if (ws.readOnly || was === ws.def) return
    // A place that is gone (the move that made it was undone) may be asked about again.
    for (const id of asked.current) if (!ws.def.zones.some(z => z.id === id)) asked.current.delete(id)
    const z = askedAfter(was, ws.def)
    if (z && !asked.current.has(z)) { asked.current.add(z); setAsk({ mode: 'deal', place: z, why: `You added something that puts cards into ${ws.def.zones.find(x => x.id === z)?.label || z}` }) }
    const f = filledBy(was, ws.def)
    if (f && !asked.current.has(f)) { asked.current.add(f); setAsk({ mode: 'fill', place: f, why: `You added a move that plays into ${ws.def.zones.find(x => x.id === f)?.label || f}` }) }
  }, [ws.def, ws.readOnly, setAsk])
  if (about?.mode === 'runsOut') return <RunsOut draw={about.place ?? ''} onClose={() => setAsk(null)} />
  if (about?.mode === 'fill') return <FillAsk place={about.place ?? ''} why={about.why} onClose={() => setAsk(null)} />
  return about ? <AfterAllDialog {...about} onClose={() => setAsk(null)} /> : null
}

/** The one question about a pile that is drawn from: what happens when it has nothing left. Nothing is chosen for the designer. */
function RunsOut({ draw, onClose }: { draw: string; onClose: () => void }) {
  const ws = useWorkshop()
  const { def } = ws
  const block = blocksOf(def).find(b => b.id === draw)
  if (!block) return null
  const from = String(block.set.from)
  const onto = blocksOf(def).find(b => isPlay(def, b))?.set.to
  const into = def.zones.find(z => z.id === onto && z.scope === 'shared' && z.id !== from)
  const pile = zoneLabel(def, from)
  const answer = (change: (d: GameDefinition) => ModelResult): void => {
    const made = change(def)
    const ok = commitBlock(ws, `When ${pile} is empty`, change)
    onClose()
    // A new way for the game to end asks who wins by it, unless that is already said.
    if (ok && 'def' in made && winnerUnset(made.def)) openAfterAll('wins', undefined, `When ${made.def.builder?.blocks?.some(b => b.kind === 'end.nobody') ? 'nobody can do anything' : `${pile} is empty`}`)
  }
  const choices: [string, (d: GameDefinition) => ModelResult][] = [
    ['They can no longer draw (the game ends when nobody can do anything)', d => noMoreDraws(d, draw)],
    ...(into ? [[`Shuffle ${into.label || into.id} back in, keeping its top card`, (d: GameDefinition) => changeSettings(d, draw, { ...block.set, empty: into.id })] as [string, (d: GameDefinition) => ModelResult]] : []),
    ['The game ends at once', d => addBlock(d, 'end.empty', { place: from, all: true })],
  ]
  return (
    <Dialog title={`When ${pile} is empty`} onClose={onClose}>
      <div className="dz-mp">
        {choices.map(([words, change]) => <button key={words} type="button" className="btn btn-secondary dz-tap" onClick={() => answer(change)}>{words}</button>)}
        <div className="dz-actions"><button type="button" className="dz-quiet" onClick={onClose}>Not now</button></div>
      </div>
    </Dialog>
  )
}

function AfterAllDialog({ mode, place, why, onClose }: { mode: AfterAllMode; place?: string; why?: string; onClose: () => void }) {
  const ws = useWorkshop()
  const { def } = ws
  const takers = selfPlayers(def)
  const taker = takers.find(t => t.id === place) ?? takers[0]
  // Where it stops: what was given with the cards, else blank until typed.
  const [n, setN] = useState(() => String(presetOf(def, preferredNumber(def))?.stop ?? ''))
  const [cap, setCap] = useState('')
  // "When every hand is empty" has nothing to decide but who wins.
  // No place named (a fill, the to-do): the hands are the ones cards are played from.
  const hands = mode === 'hands' ? def.zones.find(z => z.id === (place ?? def.builder?.blocks?.find(b => isPlay(def, b))?.set.from)) : undefined
  const [chosen, setChosen] = useState<{ place: string | null } | null>(mode === 'wins' || mode === 'hands' || !taker ? { place: null } : null)
  const stop = Math.trunc(Number(n))
  const [error, setError] = useState('')
  const commit = (win: WinAnswer | null): void => {
    const a = { place: chosen?.place ?? null, hands: hands?.id, n: stop, end: mode !== 'wins', win, cap: cap === '' ? undefined : Number(cap) }
    const tried = applyEnd(def, a)
    if ('error' in tried) { setError(tried.error); return }
    ws.commit(a.hands ? `When every ${hands?.label} is empty` : a.end ? 'When everyone is finished' : 'Who wins', d => { const r = applyEnd(d, a); return 'error' in r ? null : r })
    onClose()
  }
  const who = taker?.label ?? 'It'
  const after = chosen && mode !== 'wins' ? applyEnd(def, { place: chosen.place, hands: hands?.id, n: stop, end: true, win: null }) : null
  const wins = chosen ? winAnswers(after && !('error' in after) ? after.def : def) : []
  // "Nobody can do anything" may start a new round instead: the end's own settings, asked here too.
  const stuck = mode === 'wins' ? blocksOf(def).find(b => b.kind === 'end.nobody') : undefined
  const unsaid = stuck?.set.again === true && stuck.set.count !== false && !stuck.set.rounds
  const head = mode === 'wins' ? (stuck ? 'When nobody can do anything' : 'Who wins?') : hands ? `When every ${hands.label || hands.id} is empty` : `When everyone is ${FINISHED}`
  return (
    <Dialog key={chosen ? 'wins' : 'play'} title={why && why !== head ? `${why} \u2014 ${head}` : head} onClose={onClose} initialFocusSelector="[data-initial]">
      {!chosen && taker && (
        <div className="dz-mp">
          <p>{mode === 'deal' ? `Does ${taker.label} play by itself after the players are finished?` : 'What happens next?'}</p>
          <label className="dz-mp-row">{mode === 'deal' ? 'If yes: turn' : `${taker.label}: turn`} its cards face up, then keep drawing until its total is at least <input type="number" value={n} aria-label="Draw until its total is at least" onChange={e => setN(e.target.value)} /></label>
          <div className="dz-actions">
            <button type="button" className="dz-quiet" onClick={onClose}>Cancel</button>
            <button type="button" className="btn btn-primary dz-tap" data-initial disabled={!stop} onClick={() => setChosen({ place: taker.id })}>{mode === 'deal' ? 'Yes' : `${taker.label} plays, then the game ends`}</button>
            <button type="button" className="btn btn-secondary dz-tap" onClick={() => (mode === 'deal' ? onClose() : setChosen({ place: null }))}>{mode === 'deal' ? 'No' : 'The game ends'}</button>
          </div>
        </div>
      )}
      {chosen && (
        <div className="dz-mp" tabIndex={-1} data-initial>
          {stuck && <Questions questions={kindOf(stuck.kind)?.controls(def, stuck.set) ?? []} values={stuck.set} disabled={ws.readOnly} onSet={(c, typing) => { commitBlock(ws, 'Change what happens next', d => changeSettings(d, stuck.id, { ...blocksOf(d).find(b => b.id === stuck.id)?.set, ...c }), typing ? `block:${stuck.id}` : undefined) }} />}
          {stuck && <p>Who wins at the end?</p>}
          {mode !== 'wins' && <p>{hands ? 'The game ends. Who wins?' : chosen.place ? `When ${who} stops: who wins?` : 'When the game ends: who wins?'}</p>}
          {wins.filter(w => w.set.who !== 'ender').map(w => (
            <div key={w.label} className="dz-mp-row">
              <button type="button" className="btn btn-secondary dz-tap" disabled={unsaid} onClick={() => commit(w)}>{w.label}</button>
              {w.cap !== undefined && <label className="dz-mp-w">not over <input type="number" value={cap === '' ? String(w.cap) : cap} aria-label="Not over" onChange={e => setCap(e.target.value)} /><span>{'\u2014'} if it goes over, everyone not over wins</span></label>}
            </div>
          ))}
          {/* A tie is not asked about, so it is said: the card in Rules changes it. */}
          {wins.some(w => w.set.who === 'best') && <Also lines={['a tie shares the win']} />}
          {error && <p role="alert">{error}</p>}
          <div className="dz-actions"><button type="button" className="dz-quiet" onClick={() => commit(null)}>Choose the winner later</button></div>
        </div>
      )}
    </Dialog>
  )
}
