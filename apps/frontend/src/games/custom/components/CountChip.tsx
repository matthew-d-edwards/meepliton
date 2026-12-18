import styles from '../styles.module.css'
import { RichText } from '../richText'

/** `display: "count"`: one compact line, label and number. */
export function CountChip({ label, count, bare = false }: { label: string; count: number | null; bare?: boolean }) {
  // A count the viewer is not shown leaves the label alone.
  const text = count === null ? <RichText text={label} /> : <><RichText text={label} />: {count}</>
  return bare ? text : <span className={styles.chip}>{text}</span>
}
