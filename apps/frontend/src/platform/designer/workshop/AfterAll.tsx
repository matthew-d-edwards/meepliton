// The one question about the end of a round, asked where the designer is: when a shared place is first given cards (does it play by itself?), from the to-do
// "Everyone is finished for this round", and from "Who wins?". Each answer writes its rules in one step and says what it wrote.
import { ReactNode, useEffect, useRef, useState } from 'react'
import type { GameDefinition } from '../../../engine/types'
import { Dialog } from '../ui'
import { useWorkshop } from './ctx'
import { DEFAULT_STOP, FINISHED, applyEnd, askedAfter, selfPlayers, winChoices } from './afterAll'
import { AFTER_ALL_OPEN, type AfterAllMode } from './afterAllOpen'
import { FillAsk } from './FillAsk'
import { filledBy } from './blocks/mech/fill'
import './makePrompt.css'

/** Mounted once in the Workshop. */
export function AfterAll(): ReactNode {
  const ws = useWorkshop()
  const [ask, setAsk] = useState<{ mode: AfterAllMode; place?: string; why?: string } | null>(null)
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
  }, [ws.def, ws.readOnly])
  useEffect(() => {
    const on = (e: Event): void => setAsk((e as CustomEvent<{ mode: AfterAllMode; place?: string; why?: string }>).detail)
    window.addEventListener(AFTER_ALL_OPEN, on)
    return () => window.removeEventListener(AFTER_ALL_OPEN, on)
  }, [])
  if (ask?.mode === 'fill') return <FillAsk place={ask.place ?? ''} why={ask.why} onClose={() => setAsk(null)} />
  return ask ? <AfterAllDialog mode={ask.mode} place={ask.place} why={ask.why} onClose={() => setAsk(null)} /> : null
}

function AfterAllDialog({ mode, place, why, onClose }: { mode: AfterAllMode; place?: string; why?: string; onClose: () => void }) {
  const ws = useWorkshop()
  const { def } = ws
  const takers = selfPlayers(def)
  const taker = takers.find(t => t.id === place) ?? takers[0]
  const [n, setN] = useState(String(DEFAULT_STOP))
  const [cap, setCap] = useState('')
  // "When every hand is empty" has nothing to decide but who wins.
  const hands = mode === 'hands' ? def.zones.find(z => z.scope === 'player') : undefined
  const [chosen, setChosen] = useState<{ place: string | null } | null>(mode === 'wins' || mode === 'hands' || !taker ? { place: null } : null)
  const stop = Math.trunc(Number(n)) || DEFAULT_STOP
  const commit = (win: string | null): void => {
    const a = { place: chosen?.place ?? null, hands: hands?.id, n: stop, end: mode !== 'wins', win, cap: cap === '' ? undefined : Number(cap) }
    ws.commit(a.hands ? `When every ${hands?.label} is empty` : a.end ? 'When everyone is finished' : 'Who wins', d => { const r = applyEnd(d, a); return 'error' in r ? null : r })
    onClose()
  }
  const who = taker?.label ?? 'It'
  const after = chosen && mode !== 'wins' ? applyEnd(def, { place: chosen.place, hands: hands?.id, n: stop, end: true, win: null }) : null
  const wins = chosen ? winChoices(after && !('error' in after) ? after.def : def) : []
  return (
    <Dialog key={chosen ? 'wins' : 'play'} title={(why ? `${why} \u2014 ` : '') + (mode === 'wins' ? 'Who wins?' : hands ? `When every ${hands.label || hands.id} is empty` : `When everyone is ${FINISHED}`)} onClose={onClose} initialFocusSelector="[data-initial]">
      {!chosen && taker && (
        <div className="dz-mp">
          <p>{mode === 'deal' ? `Does ${taker.label} play by itself after the players are finished?` : 'What happens next?'}</p>
          <label className="dz-mp-row">{mode === 'deal' ? 'If yes: turn' : `${taker.label}: turn`} its cards face up, then keep drawing until its total is at least <input type="number" value={n} aria-label="Draw until its total is at least" onChange={e => setN(e.target.value)} /></label>
          <div className="dz-actions">
            <button type="button" className="btn btn-primary dz-tap" data-initial onClick={() => setChosen({ place: taker.id })}>{mode === 'deal' ? 'Yes' : `${taker.label} plays, then the game ends`}</button>
            <button type="button" className="btn btn-secondary dz-tap" onClick={() => (mode === 'deal' ? onClose() : setChosen({ place: null }))}>{mode === 'deal' ? 'No' : 'The game ends'}</button>
          </div>
        </div>
      )}
      {chosen && (
        <div className="dz-mp">
          {mode !== 'wins' && <p>{hands ? 'The game ends. Who wins?' : chosen.place ? `When ${who} stops: who wins?` : 'When the game ends: who wins?'}</p>}
          {wins.map(w => (
            <div key={w.kind} className="dz-mp-row">
              <button type="button" className="btn btn-secondary dz-tap" data-initial={w === wins[0] ? '' : undefined} onClick={() => commit(w.kind)}>{w.label}</button>
              {w.cap !== undefined && <label className="dz-mp-w">not over <input type="number" value={cap === '' ? String(w.cap) : cap} aria-label="Not over" onChange={e => setCap(e.target.value)} /><span>{'\u2014'} if it goes over, everyone not over wins</span></label>}
            </div>
          ))}
          <div className="dz-actions"><button type="button" className="dz-quiet" onClick={() => commit(null)}>Decide later</button></div>
        </div>
      )}
    </Dialog>
  )
}
