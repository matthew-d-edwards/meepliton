import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import * as signalR from '@microsoft/signalr'
import { useAuth } from '../auth/AuthContext'
import { gameRegistry } from '../../games/registry'
import type { GameContext, PlayerInfo } from '@meepliton/contracts'
import { TurnIndicator } from './TurnIndicator'
import { RoomSubNav } from './RoomSubNav'
import './room.css'
import { RoomWaitingScreen, ActionRejectedToast } from '@meepliton/ui'
import { roomChrome } from '../../games/custom/theme'
import { GAME_LOADING, isLoading, quietRetry } from './loadingRetry'

interface RoomData {
  id: string
  gameId: string
  hostId: string
  joinCode: string
  status: 'Waiting' | 'InProgress' | 'Finished'
  gameState: unknown
  stateVersion: number
  gameName?: string
  minPlayers?: number
  maxPlayers?: number
}

interface ActionLogEntry {
  id: number
  userId: string
  displayName: string
  actionJson: unknown
  createdAt: string
}

export default function RoomPage({ join }: { join?: boolean }) {
  const { roomId, code } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()

  const [room, setRoom] = useState<RoomData | null>(null)
  const [players, setPlayers] = useState<PlayerInfo[]>([])
  const [gameState, setGameState] = useState<unknown>(null)
  const [rejectedReason, setRejectedReason] = useState<string | null>(null)
  // Counts rejections so a game that shows them itself can tell two identical ones apart.
  const [rejectionId, setRejectionId] = useState(0)
  const [gameTheme, setGameTheme] = useState<string | null>(null)
  const [minPlayers, setMinPlayers] = useState(2)
  const [gameName, setGameName] = useState('')
  const [debugOpen, setDebugOpen] = useState(false)
  const [actionLog, setActionLog] = useState<ActionLogEntry[]>([])
  const [actionLogError, setActionLogError] = useState(false)
  const hubRef = useRef<signalR.HubConnection | null>(null)
  // A move turned away because the game is still loading is sent again, twice, before anyone is told.
  const lastAction = useRef<unknown>(null)
  const actionRetry = useRef(quietRetry([700, 1800]))
  // Set when the table still cannot be shown after a couple of quiet tries.
  const [stillLoading, setStillLoading] = useState(false)

  // Join by code if needed. React's development double-run of effects must not send the request twice, or the player is seated twice.
  const joinSent = useRef<string | null>(null)
  useEffect(() => {
    if (join && code) {
      if (joinSent.current === code) return
      joinSent.current = code
      fetch('/api/rooms/join', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      }).then(async r => {
        if (!r.ok) {
          navigate(`/room-not-found?code=${encodeURIComponent(code)}`, { replace: true })
          return
        }
        const data = await r.json() as { roomId: string }
        navigate(`/room/${data.roomId}`, { replace: true })
      }).catch(() => {
        navigate(`/room-not-found?code=${encodeURIComponent(code)}`, { replace: true })
      })
    }
  }, [join, code, navigate])

  // Load room data, initial player list, and game info
  useEffect(() => {
    if (!roomId) return
    fetch(`/api/rooms/${roomId}`, { credentials: 'include' })
      .then(r => {
        if (!r.ok) { navigate('/lobby', { replace: true }); return Promise.reject() }
        return r.json()
      })
      .then((loadedRoom: RoomData) => {
        setRoom(loadedRoom)

        // Load initial player list
        fetch(`/api/rooms/${roomId}/players`, { credentials: 'include' })
          .then(r => r.json())
          .then((data: Array<Omit<PlayerInfo, 'connected'>>) =>
            setPlayers(data.map(p => ({ ...p, connected: true })))
          )
          .catch(() => { /* player list is non-fatal — game can still load */ })

        // Prefer server-resolved game info (always present for custom rooms); fall back to the lobby list.
        if (loadedRoom.gameName !== undefined && loadedRoom.minPlayers !== undefined) {
          setGameName(loadedRoom.gameName)
          setMinPlayers(loadedRoom.minPlayers)
          return
        }
        fetch('/api/lobby', { credentials: 'include' })
          .then(r => r.json())
          .then((data: { games?: Array<{ gameId: string; minPlayers: number; name: string }> }) => {
            const game = data.games?.find(g => g.gameId === loadedRoom.gameId)
            if (game) {
              setMinPlayers(game.minPlayers)
              setGameName(game.name)
            }
          })
          .catch(() => { /* minPlayers/gameName is non-fatal — defaults to 2 / empty */ })
      })
      .catch(() => { /* navigation already handled above for non-ok responses */ })
  }, [roomId])

  // Connect SignalR
  useEffect(() => {
    if (!roomId) return
    let isCurrent = true
    const hub = new signalR.HubConnectionBuilder()
      .withUrl('/hubs/game', { withCredentials: true })
      .withAutomaticReconnect()
      .build()

    const viewRetry = quietRetry([700, 1800, 4000])
    const actions = actionRetry.current
    // A view the server will not build just now is asked for until it comes.
    const askAgain = (e: unknown) => {
      if (!isCurrent || !isLoading(e)) return
      if (viewRetry.tries >= 2) setStillLoading(true)
      viewRetry.later(pull, true)
    }
    const pull = () => { if (isCurrent) hub.invoke('GetState', roomId).catch(askAgain) }
    const join = () => hub.invoke('JoinRoom', roomId).catch(askAgain)

    hub.on('StateUpdated', (state) => {
      if (!isCurrent) return
      viewRetry.reset()
      setStillLoading(false)
      setGameState(state)
      setRejectedReason(null)
    })
    hub.on('StateChanged', pull)
    hub.on('ActionRejected', ({ reason }: { reason: string }) => {
      if (!isCurrent) return
      if (reason === GAME_LOADING && actions.later(() => hub.invoke('SendAction', roomId, lastAction.current))) return
      setRejectedReason(reason)
      setRejectionId(n => n + 1)
    })
    hub.on('PlayerJoined', (p: PlayerInfo) => { if (isCurrent) setPlayers(prev => [...prev.filter(x => x.id !== p.id), p]) })
    hub.on('PlayerLeft', (playerId: string) => { if (isCurrent) setPlayers(prev => prev.filter(x => x.id !== playerId)) })
    hub.on('PlayerConnected', (playerId: string) => {
      if (isCurrent) setPlayers(prev => prev.map(p => p.id === playerId ? { ...p, connected: true } : p))
    })
    hub.on('PlayerDisconnected', (playerId: string) => {
      if (isCurrent) setPlayers(prev => prev.map(p => p.id === playerId ? { ...p, connected: false } : p))
    })
    hub.on('GameStarted', () => {
      if (!isCurrent) return
      setRoom(r => r ? { ...r, status: 'InProgress' } : r)
      // JoinRoom handles group membership and sends initial projected state.
      join()
      // GetState is an additional pull to ensure projected state reaches this client
      // even if the JoinRoom side-effects cause ordering issues.
      pull()
    })
    hub.on('HostTransferred', ({ newHostId }: { newHostId: string; oldHostId: string }) => {
      if (isCurrent) setRoom(r => r ? { ...r, hostId: newHostId } : r)
    })

    hub.onreconnected(() => {
      if (isCurrent) join()
    })

    hub.start().then(() => { if (isCurrent) join() })
    hubRef.current = hub

    return () => { isCurrent = false; viewRetry.reset(); actions.reset(); hub.stop() }
  }, [roomId])

  const dismissRejection = useCallback(() => setRejectedReason(null), [])

  function dispatch(action: unknown) {
    actionRetry.current.reset()
    lastAction.current = action
    hubRef.current?.invoke('SendAction', roomId, action)
  }

  async function startGame() {
    await fetch(`/api/rooms/${roomId}/start`, { method: 'POST', credentials: 'include' })
  }

  async function removePlayer(playerId: string) {
    await fetch(`/api/rooms/${roomId}/players/${playerId}`, {
      method: 'DELETE',
      credentials: 'include',
    })
  }

  async function transferHost(playerId: string) {
    await fetch(`/api/rooms/${roomId}/transfer-host`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUserId: playerId }),
    })
  }
          
  if (!room || !user) return <RoomLoadingScreen />

  const subNav = (
    <RoomSubNav
      gameName={gameName}
      joinCode={room.joinCode}
      players={players}
    />
  )

  if (room.status === 'Waiting') {
    return (
      <>
        {subNav}
        <RoomWaitingScreen
          joinCode={room.joinCode}
          players={players}
          isHost={room.hostId === user.id}
          onStart={startGame}
          minPlayers={minPlayers}
          onRemovePlayer={room.hostId === user.id ? removePlayer : undefined}
          onTransferHost={room.hostId === user.id ? transferHost : undefined}
          currentUserId={user.id}
        />
      </>
    )
  }

  // Lazy-load the game component
  const loadGame = gameRegistry[room.gameId]
  if (!loadGame) return <UnknownGameScreen gameId={room.gameId} />

  // Always use the SignalR-delivered state. The HTTP room fetch includes gameState
  // but it is raw DB JSON that may be stale or have a different casing than what
  // the module's projection produces. The hub re-projects and re-serializes on
  // JoinRoom, so we wait for that authoritative copy.
  if (!gameState) return <RoomLoadingScreen label={stillLoading ? GAME_LOADING : 'Loading game state…'} />

  const ctx: GameContext<unknown> = {
    state:      gameState,
    players,
    myPlayerId: user.id,
    roomId:     room.id,
    dispatch,
  }
  // Custom games show rejections next to the choice that caused them, so they receive the
  // reason directly and the platform toast stays out of the way.
  const showsOwnRejections = room.gameId === 'custom'
  const gameProps = showsOwnRejections
    ? { ...ctx, rejection: rejectedReason ? { id: rejectionId, reason: rejectedReason } : null }
    : ctx

  const currentPlayerId = (ctx.state as Record<string, unknown> | null)?.currentPlayerId as string | null ?? null

  // A Workshop game brings its own colours and typeface: the bars around its table wear them too, and the table says whose turn it is.
  const chrome = room.gameId === 'custom' ? roomChrome(gameState) : null
  // The raw action log is a tool for whoever runs the site, asked for in the address (?debug): players never see it.
  const debug = room.hostId === user.id && (import.meta.env.DEV || user.isAdmin === true) && new URLSearchParams(window.location.search).has('debug')

  return (
    <div className={chrome ? 'room-themed' : undefined} style={chrome ?? undefined}>
      {subNav}
      <div className="room-page" data-game-theme={gameTheme ?? undefined}>
      {rejectedReason && !showsOwnRejections && (
        <ActionRejectedToast
          reason={rejectedReason}
          onDismiss={dismissRejection}
        />
      )}
      {!chrome && <TurnIndicator currentPlayerId={currentPlayerId} players={players} myPlayerId={user.id} />}
      {debug && (
        <div className="action-log-debug">
          <button
            className="action-log-debug__toggle"
            onClick={() => {
              const next = !debugOpen
              setDebugOpen(next)
              if (next) {
                setActionLogError(false)
                fetch(`/api/rooms/${roomId}/action-log`, { credentials: 'include' })
                  .then(r => { if (!r.ok) throw new Error(); return r.json() })
                  .then((data: ActionLogEntry[]) => setActionLog(data))
                  .catch(() => setActionLogError(true))
              }
            }}
            aria-expanded={debugOpen}
            aria-controls="action-log-panel"
          >
            Debug {debugOpen ? '▴' : '▾'}
          </button>
          {debugOpen && (
            <ul
              id="action-log-panel"
              className="action-log-debug__list"
              aria-label="Action log"
            >
              {actionLogError && (
                <li className="action-log-debug__empty">Failed to load action log.</li>
              )}
              {!actionLogError && actionLog.length === 0 && (
                <li className="action-log-debug__empty">No actions recorded yet.</li>
              )}
              {actionLog.map(entry => (
                <li key={entry.id} className="action-log-debug__entry">
                  <span className="action-log-debug__time">
                    {new Date(entry.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                  <span className="action-log-debug__player">{entry.displayName}</span>
                  <span className="action-log-debug__action">
                    {JSON.stringify(entry.actionJson)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <GameLoader load={loadGame} ctx={gameProps} onThemeLoaded={setGameTheme} />
      </div>
    </div>
  )
}

function GameLoader({
  load,
  ctx,
  onThemeLoaded,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  load: () => Promise<{ default: import('@meepliton/contracts').GameModule<any> }>
  ctx: GameContext<unknown>
  onThemeLoaded: (theme: string | null) => void
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [mod, setMod] = useState<import('@meepliton/contracts').GameModule<any> | null>(null)
  useEffect(() => {
    load().then(m => {
      setMod(m.default)
      onThemeLoaded(m.default.theme ?? null)
    })
  }, [load])
  if (!mod) return <RoomLoadingScreen label="Loading game…" />
  const { Component } = mod
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return <Component {...(ctx as any)} />
}

/**
 * Styled full-page loading screen shown while room data or a game module loads.
 * Uses design token CSS variables — no raw values.
 */
function RoomLoadingScreen({ label = 'Loading room…' }: { label?: string }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '60vh',
        gap: 'var(--space-5)',
      }}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      {/* Spinner ring */}
      <span
        aria-hidden="true"
        className="room-spinner"
      />
      <span
        aria-hidden="true"
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '.75rem',
          fontWeight: 700,
          letterSpacing: '3px',
          textTransform: 'uppercase',
          color: 'var(--text-primary)',
        }}
      >
        {label}
      </span>
    </div>
  )
}

/**
 * Error screen shown when a room's gameId has no registered frontend module.
 */
function UnknownGameScreen({ gameId }: { gameId: string }) {
  return (
    <main
      className="container"
      style={{
        paddingTop: 'var(--space-12)',
        paddingBottom: 'var(--space-12)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 'var(--space-6)',
        textAlign: 'center',
      }}
    >
      <div
        aria-hidden="true"
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '2.5rem',
          fontWeight: 900,
          color: 'var(--neon-orange)',
          textShadow:
            'var(--glow-sm) var(--neon-orange), var(--glow-md) color-mix(in srgb, var(--neon-orange) 30%, transparent)',
          letterSpacing: '3px',
        }}
      >
        !
      </div>

      <h1
        style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 700,
          fontSize: 'clamp(1.1rem, 3vw, 1.5rem)',
          color: 'var(--text-bright)',
          letterSpacing: '2px',
          textTransform: 'uppercase',
        }}
      >
        Game not available
      </h1>

      <p
        style={{
          fontFamily: 'var(--font-body)',
          color: 'var(--text-primary)',
          fontSize: '1rem',
          maxWidth: '380px',
          lineHeight: 1.6,
        }}
      >
        The game{' '}
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            color: 'var(--accent)',
            textShadow: 'var(--glow-sm) var(--accent-glow)',
          }}
        >
          {gameId}
        </span>{' '}
        is not installed. Ask the host to check the game ID, or go back to the lobby.
      </p>

      <Link to="/lobby" className="btn btn-secondary">
        Back to lobby
      </Link>
    </main>
  )
}
