// Try it: the real table, played from every seat, with the engine's problems listed above it.
import { useMemo, useState } from 'react'
import type { Diagnostic, GameDefinition } from '../../../engine/types'
import CustomGame from '../../../games/custom/components/CustomGame'
import { previewable, seatPlayerId } from '../workshop/previewApi'
import { useTry } from '../workshop/useTry'
import { kindName, rulesetName, whereIs, type Def, type ObjRef, type RulesetRef } from './model/objects'

interface Props { def: Def; diagnostics: Diagnostic[]; onShow: (object: ObjRef, ruleset?: RulesetRef) => void }

/** Where a problem is, in the designer's own names. */
function placeName(def: Def, at: { object: ObjRef; ruleset?: RulesetRef }): string {
  if (at.ruleset) return rulesetName(def, at.ruleset)
  const o = at.object
  if (o.on === 'piece') return kindName(def, o.id)
  if (o.on === 'place') return def.zones.find(z => z.id === o.id)?.label ?? o.id
  return o.on === 'game' ? 'Game' : 'Player'
}

export function TryIt({ def, diagnostics, onShow }: Props) {
  const { minPlayers, maxPlayers } = def.meta
  const [players, setPlayers] = useState(minPlayers)
  const sent = useMemo(() => previewable(def as unknown as GameDefinition), [def])
  const t = useTry(sent, true, players)
  const view = t.response?.views[String(t.seat)] ?? t.response?.views['0'] ?? null
  const all = [...diagnostics, ...t.diagnostics.filter(d => !diagnostics.some(x => x.path === d.path && x.message === d.message))]
  const problems = all
  const winners = view?.result?.winners.map(id => view.players.find(p => p.id === id)?.name ?? id) ?? []
  return (
    <div className="st-try">
      <div className="st-row st-try-bar" role="group" aria-label="Test tools">
        <label className="st-row st-word">Players
          <select value={players} onChange={e => { setPlayers(Number(e.target.value)); t.startAgain(); t.setSeat(0) }}>
            {Array.from({ length: maxPlayers - minPlayers + 1 }, (_, i) => minPlayers + i).map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="st-row st-word">Seat
          <select value={Math.min(t.seat, players - 1)} onChange={e => t.setSeat(Number(e.target.value))}>
            {Array.from({ length: players }, (_, i) => <option key={i} value={i}>{view?.players[i]?.name ?? `Player ${i + 1}`}</option>)}
          </select>
        </label>
        <button type="button" className="st-quiet" onClick={t.startAgain}>Restart</button>
        <button type="button" className="st-quiet" onClick={t.newShuffle}>New shuffle</button>
        <button type="button" className="st-quiet" disabled={t.moves.length === 0} onClick={t.stepBack}>Step back</button>
        {t.loading && <span className="st-type" role="status">Working…</span>}
      </div>
      {problems.length > 0 && (
        <ul className="st-problems" aria-label="Problems">
          {problems.map((d, i) => {
            const at = whereIs(def, d.path)
            return (
              <li key={i} data-severity={d.severity}>
                <strong>{d.severity === 'error' ? 'Error' : 'Warning'}</strong>{' '}
                {at && <button type="button" className="st-link" onClick={() => onShow(at.object, at.ruleset)}>{placeName(def, at)}</button>}{' '}
                {at?.object.on === 'piece' && /[./]zone$|'zone'/.test(`${d.path} ${d.message}`) ? 'Choose where it starts (Starts in).' : d.message}
              </li>
            )
          })}
        </ul>
      )}
      {t.refusal && <p className="st-msg" role="alert"><strong>Not allowed:</strong> {t.refusal.reason}</p>}
      {t.error && problems.length === 0 && <p className="st-msg" role="alert"><strong>Cannot start:</strong> {t.error}</p>}
      {t.dropped && <p className="st-msg" role="status">The game changed; replayed {t.dropped.kept} of {t.dropped.total} moves.</p>}
      {view?.result && <p className="st-msg st-over" role="status"><strong>Game over.</strong> {winners.length ? `Winner${winners.length > 1 ? 's' : ''}: ${winners.join(', ')}` : 'Draw'}</p>}
      {/* The table's own links (lobby, profiles) would leave the editor and drop unsaved work. */}
      <div className="st-table-box" onClickCapture={e => { if ((e.target as Element).closest('a:not([href^="#"])')) e.preventDefault() }}>
        {view && <CustomGame state={view} players={[]} myPlayerId={seatPlayerId(Math.min(t.seat, players - 1))} roomId="studio-try" dispatch={t.play}
          rejection={t.refusal ? { id: t.refusal.id, reason: t.refusal.reason } : null} embedded />}
      </div>
    </div>
  )
}
