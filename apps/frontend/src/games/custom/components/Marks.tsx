import styles from '../styles.module.css'
import { useTable } from '../TableContext'

/** The names of the game's values that point at this place, piece or player ("Guarded", "Dealer"): said in words, with a mark. */
export function Marks({ at }: { at: string | null | undefined }) {
  const marks = useTable().marks
  const names = at ? marks?.get(at) : undefined
  if (!names?.length) return null
  return <span className={styles.marks}>{names.map(n => <span key={n} className={styles.mark}><span aria-hidden="true">{'\u25C6'} </span>{n}</span>)}</span>
}
