import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import styles from '../styles.module.css'
import { useEditHost } from '../EditHostContext'

interface Props {
  winners: string[]
  scores: Record<string, number> | null
  teams?: boolean
  nameOf: (id: string) => string
}

/** Highest score first; equal scores share a rank. */
export function rankScores(scores: Record<string, number>): { id: string; score: number; rank: number }[] {
  const sorted = Object.entries(scores).map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score)
  return sorted.map(row => ({ ...row, rank: sorted.findIndex(r => r.score === row.score) + 1 }))
}

/** What the winners are called: several who are not one team have tied. */
export function winnersWord(winners: string[], teams: boolean): 'Draw' | 'Winner' | 'Winners' | 'Tie' {
  return winners.length === 0 ? 'Draw' : winners.length === 1 ? 'Winner' : teams ? 'Winners' : 'Tie'
}

/** "A and B", "A, B and C": what stands before the `i`th of `n` names. */
export const between = (i: number, n: number): string => (i === 0 ? '' : i === n - 1 ? ' and ' : ', ')

export function GameOverPanel({ winners, scores, teams = false, nameOf }: Props) {
  const word = winnersWord(winners, teams)
  const ref = useRef<HTMLHeadingElement>(null)
  const host = useEditHost()
  const inWorkshop = host !== null
  const editing = inWorkshop && !host.playing
  // In the designer's preview the table refreshes while someone edits: do not pull focus out of the editor.
  useEffect(() => { if (!editing) ref.current?.focus() }, [editing])
  const ranked = scores ? rankScores(scores) : null
  return (
    <div className={styles.gameOver}>
      <h3 ref={ref} tabIndex={-1} className={styles.gameOverHeading}>Game over</h3>
      <p className={styles.winners}>
        {word === 'Draw' ? word : (
          <>
            {word}:{' '}
            {winners.map((id, i) => (
              <span key={id}>{between(i, winners.length)}<Link to={`/players/${encodeURIComponent(id)}`}>{nameOf(id)}</Link></span>
            ))}
          </>
        )}
      </p>
      {ranked && ranked.length > 0 && (
        <ol className={styles.scores} aria-label="Final scores">
          {ranked.map(r => (
            <li key={r.id} className={styles.scoreRow}>
              <span className={styles.scoreRank}>{r.rank}.</span>
              <span className={styles.scoreName}>{nameOf(r.id)}</span>
              <span className={styles.scoreValue}>{r.score}</span>
              {winners.includes(r.id) && <span className={styles.winnerTag}>{word === 'Tie' ? 'Tie' : 'Winner'}</span>}
            </li>
          ))}
        </ol>
      )}
      {!inWorkshop && (
        <p className={styles.winners}>
          <Link to="/lobby" className="btn btn-primary">Back to lobby</Link>{' '}
          <Link to="/leaderboard" className="btn btn-secondary">Leaderboard</Link>
        </p>
      )}
    </div>
  )
}
