import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import styles from '../styles.module.css'

export function GameOverPanel({ winners, nameOf }: { winners: string[]; nameOf: (id: string) => string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  const text = winners.length === 0
    ? 'Draw'
    : `${winners.length === 1 ? 'Winner' : 'Winners'}: ${winners.map(nameOf).join(', ')}`
  return (
    <div className={styles.gameOver} role="status">
      <h3 ref={ref} tabIndex={-1} className={styles.gameOverHeading}>Game over</h3>
      <p className={styles.winners}>{text}</p>
      <Link to="/lobby" className="btn btn-primary">Back to lobby</Link>
    </div>
  )
}
