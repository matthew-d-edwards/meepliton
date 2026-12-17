import styles from '../styles.module.css'

/** `display: "count"`: one compact line, label and number. */
export function CountChip({ label, count, bare = false }: { label: string; count: number; bare?: boolean }) {
  const text = `${label}: ${count}`
  return bare ? <>{text}</> : <span className={styles.chip}>{text}</span>
}
