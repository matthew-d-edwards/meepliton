// Try it: the real table, played by the designer from every seat.
import { useMemo } from 'react'
import CustomGame from '../../../games/custom/components/CustomGame'
import type { CustomView, GameDefinition } from '../../../engine/types'
import { withArrangement } from './arrangeModel'
import { EditHost, EditHostContext } from '../../../games/custom/EditHostContext'
import { seatPlayerId } from './previewApi'
import type { TryState } from './useTry'

const TRY_HOST: EditHost = { attrs: () => undefined, playing: true }
const text = (x: unknown): string => (typeof x === 'string' ? x : JSON.stringify(x))

interface TryProps { def: GameDefinition; t: TryState; seats: number; onLeave: () => void; players: number; playerRange: [number, number]; onPlayers: (n: number) => void }

export function TryTable({ def, t, seats, onLeave, players, playerRange, onPlayers }: TryProps) {
  const view: CustomView | null = useMemo(() => { const v = t.response?.views[String(t.seat)] ?? t.response?.views['0'] ?? null; return v ? withArrangement(def, v) : null }, [t.response, t.seat, def])
  const rejection = useMemo(() => (t.refusal ? { id: t.refusal.id, reason: t.refusal.reason } : null), [t.refusal])
  const winners = view?.result?.winners.map(id => view.players.find(p => p.id === id)?.name ?? id) ?? []
  const trace = t.response?.trace ?? []
  const explain = t.response?.explain ?? []
  return (
    <section className="dz-table dz-try" aria-labelledby="dz-table-h">
      <div className="dz-table-bar">
        <h2 id="dz-table-h" className="dz-region-title" tabIndex={-1}>Try it</h2>
        <button type="button" className="btn btn-primary btn-sm dz-tap" onClick={onLeave}>Stop trying it</button>
        {playerRange[1] > playerRange[0] && (
          <label className="dz-variant-field">
            <span>Players</span>
            <select value={players} onChange={e => onPlayers(Number(e.target.value))}>
              {Array.from({ length: playerRange[1] - playerRange[0] + 1 }, (_, i) => playerRange[0] + i).map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
        <div role="group" aria-label="Play as which seat" className="dz-seats">
          {Array.from({ length: seats }, (_, i) => (
            <button key={i} type="button" className={`btn btn-secondary btn-sm dz-tap${i === t.seat ? ' dz-on' : ''}`} aria-pressed={i === t.seat} onClick={() => t.setSeat(i)}>Seat {i + 1}</button>
          ))}
        </div>
        <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={t.moves.length === 0} onClick={t.stepBack}>Step back</button>
        <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={t.moves.length === 0} onClick={t.startAgain}>Start again</button>
        <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={t.newShuffle}>New shuffle</button>
        {t.loading && <span className="dz-loading-chip" role="status">Working{'\u2026'}</span>}
      </div>
      <p className="dz-hint dz-try-count">
        Move {t.moves.length}. You are playing as Seat {t.seat + 1}. Pick any move on the table; switch seat to play for someone else.
      </p>
      {/* The table below also says it (in its own live notice), so this one is not a live region: it would be read twice. */}
      {t.refusal && <div className="dz-stale"><span aria-hidden="true">{'\u25B2'} </span><strong>That move was refused.</strong> {t.refusal.reason}</div>}
      {t.error && <div className="dz-stale" role="alert"><span aria-hidden="true">{'\u25B2'} </span>{t.error} Fix the problems in the game, then try again.</div>}
      {view?.result && (
        <div className="info-box info-cyan">
          <b>The game is over.</b> {winners.length > 0 ? `Winner${winners.length > 1 ? 's' : ''}: ${winners.join(', ')}.` : 'Nobody won (a draw).'} Use Step back to undo the last move or Start again to play again.
        </div>
      )}
      <div className="dz-table-box dz-try-box">
        {view ? (
          <EditHostContext.Provider value={TRY_HOST}>
            <CustomGame state={view} players={[]} myPlayerId={seatPlayerId(Math.min(t.seat, Math.max(0, (t.response?.players ?? 1) - 1)))} roomId="workshop-try" dispatch={t.play} rejection={rejection} />
          </EditHostContext.Provider>
        ) : <p className="dz-table-empty" role="status" aria-busy="true">Setting out the table{'\u2026'}</p>}
      </div>
      {(trace.length > 0 || explain.length > 0) && (
        <details className="dz-advanced">
          <summary>What the rules did ({trace.length + explain.length})</summary>
          <ol className="dz-advanced-body">{[...explain, ...trace].map((x, i) => <li key={i}>{text(x)}</li>)}</ol>
        </details>
      )}
    </section>
  )
}
