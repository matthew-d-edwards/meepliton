import { Link, useSearchParams } from 'react-router-dom'
import { Avatar } from '@meepliton/ui'
import type { Leaderboard } from '../../engine/types'
import { useAuth } from '../auth/AuthContext'
import { useApi } from './useApi'
import './players.css'

export default function LeaderboardPage() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const game = params.get('game') ?? ''
  const { state, reload } = useApi<Leaderboard>(
    game ? `/api/leaderboard?game=${encodeURIComponent(game)}` : '/api/leaderboard',
  )

  // Keep the filter visible while reloading by remembering nothing extra: games come with each response.
  const games = state.status === 'ready' ? state.data.games : []
  const selectedName = games.find(g => g.gameKey === game)?.gameName

  function onChange(value: string) {
    setParams(value ? { game: value } : {})
  }

  return (
    <div className="players-page">
      <main className="players-content">
        <nav className="players-nav" aria-label="Page navigation">
          <Link to="/lobby" className="players-link"><span aria-hidden="true">&#8592;</span> Back to lobby</Link>
        </nav>
        <h1 className="players-title">Leaderboard</h1>

        <div className="players-filter">
          <label htmlFor="lb-game">Game</label>
          <select id="lb-game" className="players-select" value={game} onChange={e => onChange(e.target.value)}>
            <option value="">All games</option>
            {games.map(g => (
              <option key={g.gameKey} value={g.gameKey}>{g.gameName}</option>
            ))}
            {game && !selectedName && <option value={game}>{game}</option>}
          </select>
        </div>

        {state.status === 'loading' && <p className="players-status" role="status">Loading leaderboard…</p>}
        {(state.status === 'error' || state.status === 'notFound') && (
          <div className="players-card">
            <p className="players-status" role="alert">Couldn't load the leaderboard. Try again.</p>
            <button className="btn btn-secondary players-retry" onClick={reload}>Retry</button>
          </div>
        )}
        {state.status === 'ready' && state.data.entries.length === 0 && (
          <div className="players-card">
            <p className="players-status">No finished games yet</p>
          </div>
        )}
        {state.status === 'ready' && state.data.entries.length > 0 && (
          <div className="players-table-wrap">
            <table className="players-table">
              <caption>Top players{selectedName ? ` in ${selectedName}` : ' across all games'}, ranked by wins</caption>
              <thead>
                <tr>
                  <th scope="col">Rank</th>
                  <th scope="col" className="players-col-left">Player</th>
                  <th scope="col" className="players-hide-narrow">Played</th>
                  <th scope="col">Wins</th>
                  <th scope="col">Win rate</th>
                </tr>
              </thead>
              <tbody>
                {state.data.entries.map(e => {
                  const you = e.playerId === user?.id
                  return (
                    <tr key={e.playerId} className={you ? 'players-row-you' : undefined}>
                      <td>{e.rank}</td>
                      <th scope="row" className="players-col-left">
                        <span className="players-who">
                          <Avatar url={e.avatarUrl} displayName={e.displayName} size="sm" />
                          <Link to={`/players/${e.playerId}`} className="players-link">{e.displayName}</Link>
                          {you && <span className="players-you">You</span>}
                        </span>
                      </th>
                      <td className="players-hide-narrow">{e.played}</td>
                      <td>{e.wins}</td>
                      <td>{Math.round(e.winRate * 100)}%</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  )
}
