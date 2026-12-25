import { useEffect, useState } from 'react'
import { assetUrl } from '../../games/custom/images'
import { Link, useNavigate } from 'react-router-dom'
import type { PlayerInfo } from '@meepliton/contracts'
import { AvatarStrip } from '@meepliton/ui'
import type { DefinitionSummary } from '../../engine/types'
import { ApiError, designerApi } from '../designer/api'
import { gameBadges, ownerLabel } from '../designer/badges'
import { useTableStarter } from '../designer/TableSetup'
import { useAuth } from '../auth/AuthContext'
import './lobby.css'

interface GameSetupChoice {
  value: string
  label: string
}

interface GameSetupOption {
  key: string
  label: string
  choices: GameSetupChoice[]
}

interface GameInfo {
  gameId: string
  name: string
  description: string
  minPlayers: number
  maxPlayers: number
  setupOptions?: GameSetupOption[]
}

interface RoomInfo {
  roomId: string
  gameId: string
  gameName: string
  status: 'waiting' | 'playing' | 'finished'
  playerCount: number
  joinCode: string
  players?: PlayerInfo[]
  currentTurnPlayerId?: string
  roundNumber?: number
}

interface LobbyData {
  rooms: RoomInfo[]
  games: GameInfo[]
}

function StatusBadge({ status }: { status: RoomInfo['status'] }) {
  const labels: Record<RoomInfo['status'], string> = {
    waiting: 'Waiting',
    playing: 'Playing',
    finished: 'Finished',
  }
  return (
    <span className={`status-badge status-badge-${status}`}>{labels[status]}</span>
  )
}

/** "4 players" when the range is a single number, "2\u20134 players" otherwise. */
function playerRange(min: number, max: number): string {
  if (min === max) return `${min} ${min === 1 ? 'player' : 'players'}`
  return `${min}\u2013${max} players`
}

export default function LobbyPage() {
  const navigate = useNavigate()
  const { user } = useAuth()

  const [data, setData] = useState<LobbyData | null>(null)
  const [loadingLobby, setLoadingLobby] = useState(true)

  const [joinCode, setJoinCode] = useState('')
  const [joinError, setJoinError] = useState<string | null>(null)
  const [joiningRoom, setJoiningRoom] = useState(false)

  const [creatingGameId, setCreatingGameId] = useState<string | null>(null)
  // A room cannot be closed again, so its button is pressed twice: a mis-click on a neighbouring card makes nothing.
  const [asking, setAsking] = useState<string | null>(null)
  const confirmed = (key: string, create: () => void) => () => { if (asking === key) { setAsking(null); create() } else setAsking(key) }
  const askProps = (key: string, name: string) => ({
    'aria-label': asking === key ? `Press again to create ${name} room` : `Create room: ${name}`,
    onBlur: () => setAsking(a => (a === key ? null : a)),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Escape') setAsking(null) },
  })

  // Custom (designer-made) games
  const [customGames, setCustomGames] = useState<DefinitionSummary[] | null>(null)
  const [customBusyId, setCustomBusyId] = useState<string | null>(null)
  const tableStarter = useTableStarter()
  const [customError, setCustomError] = useState<{ id: string; message: string } | null>(null)

  // Host's pre-game setup choices, keyed by gameId then option key.
  const [setupChoices, setSetupChoices] = useState<Record<string, Record<string, string>>>({})

  function setChoice(gameId: string, key: string, value: string) {
    setSetupChoices(prev => ({ ...prev, [gameId]: { ...prev[gameId], [key]: value } }))
  }

  useEffect(() => {
    setLoadingLobby(true)
    fetch('/api/lobby', { credentials: 'include' })
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then((d: LobbyData) => setData(d))
      .catch(() => setData({ rooms: [], games: [] }))
      .finally(() => setLoadingLobby(false))
  }, [])

  useEffect(() => {
    designerApi.list().then(setCustomGames).catch(() => setCustomGames([]))
  }, [])

  async function createCustomRoom(d: DefinitionSummary) {
    if (customBusyId !== null) return
    setCustomBusyId(d.id)
    setCustomError(null)
    try {
      // Games with options or expansions open "Set up the table" first; the others start at once.
      await tableStarter.begin(d)
    } catch (e) {
      setCustomError({ id: d.id, message: e instanceof ApiError ? e.message : 'Could not create a room.' })
    } finally {
      setCustomBusyId(null)
    }
  }

  async function createRoom(game: GameInfo) {
    if (creatingGameId !== null) return
    const gameId = game.gameId
    setCreatingGameId(gameId)
    try {
      // Build the options blob from the host's setup choices, defaulting each
      // option to its first choice when the host left it untouched.
      const chosen = setupChoices[gameId] ?? {}
      const options: Record<string, string> = {}
      for (const opt of game.setupOptions ?? []) {
        const value = chosen[opt.key] ?? opt.choices[0]?.value
        if (value !== undefined) options[opt.key] = value
      }
      const body = Object.keys(options).length > 0 ? { gameId, options } : { gameId }
      const res = await fetch('/api/rooms', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (res.ok) {
        const room = await res.json() as { roomId: string; joinCode: string }
        navigate(`/room/${room.roomId}`)
      }
    } finally {
      setCreatingGameId(null)
    }
  }

  function handleJoinInput(e: React.ChangeEvent<HTMLInputElement>) {
    const value = e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
    setJoinCode(value)
    setJoinError(null)
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault()
    if (joinCode.length !== 6) {
      setJoinError('Enter a 6-character room code.')
      return
    }
    setJoinError(null)
    setJoiningRoom(true)
    try {
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: joinCode }),
      })
      if (res.ok) {
        const room = await res.json() as { roomId: string }
        navigate(`/room/${room.roomId}`)
      } else if (res.status === 409) {
        setJoinError('Room not found or already full.')
      } else {
        setJoinError('Something went wrong. Try again.')
      }
    } finally {
      setJoiningRoom(false)
    }
  }

  const rooms = data?.rooms ?? []
  const games = (data?.games ?? []).filter(g => g.gameId !== 'custom')
  const customList = (customGames ?? [])
    .filter(d => !d.extends) // an expansion is chosen in "Set up the table", it cannot be started alone
    .filter(d => d.isValid || d.myRole === 'owner' || d.myRole === 'editor')
    .sort((a, b) => Number(b.isExample) - Number(a.isExample))

  return (
    <div className="lobby-page">
      <main className="lobby-content">
        {user?.isAdmin && (
          <Link
            to="/admin"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '6px',
              background: 'var(--accent-dim)',
              border: '1px solid var(--accent-glow)',
              color: 'var(--accent)',
              fontSize: '13px',
              fontWeight: 600,
              textDecoration: 'none',
              letterSpacing: '0.03em',
              alignSelf: 'flex-start',
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            Admin portal
          </Link>
        )}

        <div className="lobby-design-row">
          <Link to="/designer" className="btn btn-secondary btn-sm">Design a game</Link>
          <Link to="/leaderboard" className="btn btn-secondary btn-sm">Leaderboard</Link>
        </div>

        {/* Join a room */}
        <section aria-label="Join a room">
          <h2 className="lobby-section-title">Join a room</h2>
          <div className="lobby-join">
            <form className="lobby-join-form" onSubmit={handleJoin} noValidate>
              <div className="lobby-join-input-wrap">
                <input
                  className="lobby-join-input"
                  type="text"
                  inputMode="text"
                  placeholder="XXXXXX"
                  value={joinCode}
                  onChange={handleJoinInput}
                  maxLength={6}
                  aria-label="6-character room code"
                  aria-describedby={joinError ? 'join-error' : undefined}
                  autoComplete="off"
                  spellCheck={false}
                />
                {joinError && (
                  <span id="join-error" className="lobby-join-error" role="alert">
                    {joinError}
                  </span>
                )}
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={joiningRoom || joinCode.length !== 6}
                style={{ minHeight: '44px' }}
              >
                {joiningRoom ? 'Joining\u2026' : 'Join'}
              </button>
            </form>
          </div>
        </section>

        {/* Active rooms */}
        <section aria-label="Your active rooms">
          <h2 className="lobby-section-title">Your rooms</h2>
          {loadingLobby ? (
            <p className="lobby-empty-text">Loading…</p>
          ) : rooms.length === 0 ? (
            <div className="lobby-empty">
              <p className="lobby-empty-text">No active games — start one below</p>
            </div>
          ) : (
            <ul className="lobby-rooms-list" data-stagger>
              {rooms.map(room => (
                <li key={room.roomId}>
                  <div className="room-card">
                    <span className="room-card-code">{room.joinCode}</span>
                    <div className={room.status === 'finished' ? 'room-card-content room-card-content--dimmed' : 'room-card-content'}>
                      <div className="room-card-info">
                        <div className="room-card-game">{room.gameName}</div>
                        <StatusBadge status={room.status} />
                      </div>
                      {room.players && room.players.length > 0 && (
                        <div className="room-card-avatars">
                          <AvatarStrip players={room.players} />
                          <p className="room-card-player-names">
                            {room.players.map(p => p.displayName).join(', ')}
                          </p>
                        </div>
                      )}
                      {room.status === 'playing' && (room.currentTurnPlayerId || room.roundNumber) && (
                        <div className="room-card-meta">
                          {room.currentTurnPlayerId && (
                            <span className={room.currentTurnPlayerId === user?.id ? 'room-card-your-turn' : 'room-card-their-turn'}>
                              {room.currentTurnPlayerId === user?.id
                                ? 'Your turn'
                                : `${room.players?.find(p => p.id === room.currentTurnPlayerId)?.displayName ?? 'Someone'}'s turn`}
                            </span>
                          )}
                          {room.currentTurnPlayerId && room.roundNumber && room.roundNumber > 0 && (
                            <span className="room-card-meta-sep"> · </span>
                          )}
                          {room.roundNumber && room.roundNumber > 0 && (
                            <span className="room-card-round">Round {room.roundNumber}</span>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      className="btn btn-secondary"
                      onClick={() => navigate(`/room/${room.roomId}`)}
                      style={{ minHeight: '44px' }}
                      aria-label={`${room.status === 'finished' ? 'View' : 'Rejoin'} ${room.gameName} room ${room.joinCode}`}
                    >
                      {room.status === 'finished' ? 'View' : 'Rejoin'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* New game */}
        <section aria-label="Start a new game">
          <h2 className="lobby-section-title">New game</h2>
          {loadingLobby ? (
            <p className="lobby-empty-text">Loading…</p>
          ) : games.length === 0 ? (
            <div className="lobby-empty">
              <p className="lobby-empty-text">No games available.</p>
            </div>
          ) : (
            <ul className="game-catalogue" data-stagger>
              {games.map(game => (
                <li key={game.gameId} className="game-card">
                  <div className="game-card-body">
                    <div className="game-card-name">{game.name}</div>
                    <p className="game-card-desc">{game.description}</p>
                    <div className="game-card-meta">
                      {playerRange(game.minPlayers, game.maxPlayers)}
                    </div>
                    {(game.setupOptions ?? []).map(opt => {
                      const selectId = `setup-${game.gameId}-${opt.key}`
                      return (
                        <div key={opt.key} className="game-card-option">
                          <label className="game-card-option-label" htmlFor={selectId}>
                            {opt.label}
                          </label>
                          <select
                            id={selectId}
                            className="game-card-option-select"
                            value={setupChoices[game.gameId]?.[opt.key] ?? opt.choices[0]?.value ?? ''}
                            onChange={e => setChoice(game.gameId, opt.key, e.target.value)}
                            disabled={creatingGameId !== null}
                          >
                            {opt.choices.map(choice => (
                              <option key={choice.value} value={choice.value}>
                                {choice.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )
                    })}
                  </div>
                  <div className="game-card-footer">
                    <button
                      className="btn btn-primary btn-full"
                      onClick={confirmed(`game:${game.gameId}`, () => void createRoom(game))}
                      {...askProps(`game:${game.gameId}`, game.name)}
                      disabled={creatingGameId !== null}
                    >
                      {creatingGameId === game.gameId ? 'Creating\u2026' : asking === `game:${game.gameId}` ? 'Press again to create' : 'Create room'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Custom games */}
        <section aria-label="Custom games">
          <h2 className="lobby-section-title">Custom games</h2>
          {customGames === null ? (
            <p className="lobby-empty-text">Loading{'\u2026'}</p>
          ) : customList.length === 0 ? (
            <div className="lobby-empty">
              <p className="lobby-empty-text">No custom games yet. <Link to="/designer">Design one.</Link></p>
            </div>
          ) : (
            <ul className="game-catalogue" data-stagger>
              {customList.map(d => (
                <li key={d.id} className="game-card">
                  {d.cover && <img className="game-card-cover" src={assetUrl(d.cover)} alt="" loading="lazy" />}
                  <div className="game-card-body">
                    <div className="game-card-name">
                      {d.name}
                      {gameBadges(d).map(b => <span key={b} className="lobby-pill">{b}</span>)}
                    </div>
                    <p className="game-card-desc lobby-readable">{d.description}</p>
                    <div className="game-card-meta lobby-readable">{playerRange(d.minPlayers, d.maxPlayers)}{ownerLabel(d) ? ` \u00b7 ${ownerLabel(d)}` : ''}</div>
                    {customError?.id === d.id && <p className="lobby-join-error" role="alert">Error: {customError.message}</p>}
                  </div>
                  <div className="game-card-footer">
                    {d.isValid ? (
                      <button className="btn btn-primary btn-full" onClick={confirmed(d.id, () => void createCustomRoom(d))} {...askProps(d.id, d.name)} disabled={customBusyId !== null}>
                        {customBusyId === d.id ? 'Creating\u2026' : asking === d.id ? 'Press again to create' : 'Create room'}
                      </button>
                    ) : (
                      <>
                        <span className="lobby-readable">Needs fixes</span>{' '}
                        <Link to={`/designer/${d.id}`} className="btn btn-secondary btn-sm">Edit</Link>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      {tableStarter.dialog}
    </div>
  )
}
