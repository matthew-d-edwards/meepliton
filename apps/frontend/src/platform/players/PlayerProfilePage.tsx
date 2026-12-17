import { Link, useParams } from 'react-router-dom'
import { Avatar } from '@meepliton/ui'
import type { Outcome, PlayerProfile } from '../../engine/types'
import { useAuth } from '../auth/AuthContext'
import { useApi } from './useApi'
import './players.css'

const OUTCOME_LABEL: Record<Outcome, string> = {
  win: '\u2713 Won',
  loss: '\u2717 Lost',
  draw: '= Draw',
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function winRate(wins: number, played: number): string {
  return played === 0 ? '0%' : `${Math.round((wins / played) * 100)}%`
}

export default function PlayerProfilePage() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const { state, reload } = useApi<PlayerProfile>(`/api/players/${encodeURIComponent(id)}`)

  return (
    <div className="players-page">
      <main className="players-content">
        <nav className="players-nav" aria-label="Page navigation">
          <Link to="/lobby" className="players-link"><span aria-hidden="true">&#8592;</span> Back to lobby</Link>
          <Link to="/leaderboard" className="players-link">Leaderboard</Link>
        </nav>

        {state.status === 'loading' && (
          <p className="players-status" role="status">Loading player…</p>
        )}
        {state.status === 'notFound' && (
          <div className="players-card">
            <h1 className="players-title">Player not found</h1>
            <p className="players-status">We couldn't find a player with that link.</p>
          </div>
        )}
        {state.status === 'error' && (
          <div className="players-card">
            <p className="players-status" role="alert">Couldn't load this profile. Try again.</p>
            <button className="btn btn-secondary players-retry" onClick={reload}>Retry</button>
          </div>
        )}
        {state.status === 'ready' && <Profile p={state.data} isMe={user?.id === state.data.id} />}
      </main>
    </div>
  )
}

function Profile({ p, isMe }: { p: PlayerProfile; isMe: boolean }) {
  const t = p.totals
  const tiles: { label: string; value: string | number }[] = [
    { label: 'Played', value: t.played },
    { label: 'Wins', value: t.wins },
    { label: 'Draws', value: t.draws },
    { label: 'Losses', value: t.losses },
    { label: 'Win rate', value: winRate(t.wins, t.played) },
  ]
  const since = p.memberSince ? formatDate(p.memberSince) : ''

  return (
    <>
      <header className="players-hero">
        <Avatar url={p.avatarUrl} displayName={p.displayName} size="md" />
        <div>
          <h1 className="players-title">{p.displayName}</h1>
          {since && <p className="players-meta">Member since {since}</p>}
          {isMe && (
            <p className="players-meta"><Link to="/account" className="players-link">Account settings</Link></p>
          )}
        </div>
      </header>

      <section aria-labelledby="pp-totals">
        <h2 id="pp-totals" className="players-section-title">Totals</h2>
        <ul className="players-stats">
          {tiles.map(s => (
            <li key={s.label} className="players-stat">
              <span className="players-stat-value">{s.value}</span>
              <span className="players-stat-label">{s.label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="pp-bygame">
        <h2 id="pp-bygame" className="players-section-title">By game</h2>
        {p.byGame.length === 0 ? (
          <p className="players-status">No finished games yet.</p>
        ) : (
          <div className="players-table-wrap">
            <table className="players-table">
              <caption>Results for each game</caption>
              <thead>
                <tr>
                  <th scope="col">Game</th>
                  <th scope="col">Played</th>
                  <th scope="col">Wins</th>
                  <th scope="col" className="players-hide-narrow">Draws</th>
                  <th scope="col" className="players-hide-narrow">Losses</th>
                </tr>
              </thead>
              <tbody>
                {p.byGame.map(g => (
                  <tr key={g.gameKey}>
                    <th scope="row" className="players-col-left">{g.gameName}</th>
                    <td>{g.played}</td>
                    <td>{g.wins}</td>
                    <td className="players-hide-narrow">{g.draws}</td>
                    <td className="players-hide-narrow">{g.losses}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="pp-recent">
        <h2 id="pp-recent" className="players-section-title">Recent games</h2>
        {p.recent.length === 0 ? (
          <p className="players-status">No finished games yet.</p>
        ) : (
          <ul className="players-list">
            {p.recent.map(r => (
              <li key={r.roomId} className="players-list-item">
                <span className="players-game-name">{r.gameName}</span>
                <span className={`players-outcome players-outcome-${r.outcome}`}>{OUTCOME_LABEL[r.outcome]}</span>
                <span className="players-detail">{r.playerCount} {r.playerCount === 1 ? 'player' : 'players'}</span>
                <span className="players-detail">{formatDate(r.finishedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {p.designed.length > 0 && (
        <section aria-labelledby="pp-designed">
          <h2 id="pp-designed" className="players-section-title">Games designed</h2>
          <ul className="players-list">
            {p.designed.map(d => (
              <li key={d.id} className="players-list-item">
                <Link to={`/designer/${d.id}`} className="players-link players-game-name">{d.name}</Link>
                {d.description && <span className="players-detail">{d.description}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
