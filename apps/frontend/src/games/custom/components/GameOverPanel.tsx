import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import styles from '../styles.module.css'

export function GameOverPanel({ winners, nameOf }: { winners: string[]; nameOf: (id: string) => string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  return (
    <div className={styles.gameOver} role="status">
      <h3 ref={ref} tabIndex={-1} className={styles.gameOverHeading}>Game over</h3>
      <p className={styles.winners}>
        {winners.length === 0 ? 'Draw' : (
          <>
            {winners.length === 1 ? 'Winner' : 'Winners'}:{' '}
            {winners.map((id, i) => (
              <span key={id}>{i > 0 && ', '}<Link to={`/players/${encodeURIComponent(id)}`}>{nameOf(id)}</Link></span>
            ))}
          </>
        )}
      </p>
      <p className={styles.winners}>
        <Link to="/lobby" className="btn btn-primary">Back to lobby</Link>{' '}
        <Link to="/leaderboard" className="btn btn-secondary">Leaderboard</Link>
      </p>
    </div>
  )
}
