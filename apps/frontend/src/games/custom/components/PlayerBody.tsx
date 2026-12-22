import type { ReactNode } from 'react'
import type { VarView, ZoneView as ZoneModel } from '../../../engine/types'
import styles from '../styles.module.css'
import { CountChip } from './CountChip'
import { ZoneView } from './ZoneView'
import { RichText } from '../richText'
import { VarValue } from './VarValue'
import type { ZoneProps } from './PlayerPanels'
import { useEditHost } from '../EditHostContext'

interface Entry { name: string; chip: boolean; node: ReactNode }

interface Props extends ZoneProps {
  vars: VarView[]
  zones: ZoneModel[]
  /** `table.playerPanel`: names of values and zones, in the order to draw them. Unlisted ones follow. */
  order?: string[] | null
}

/** The values and zones of one player. Counted zones sit in the value row; `order` rearranges everything. */
export function PlayerBody({ vars, zones, order, ...zoneProps }: Props) {
  const host = useEditHost()
  const entries: Entry[] = [
    ...vars.map(v => ({ name: v.id, chip: true, node: <li key={`v|${v.id}`} className={styles.chip} {...host?.attrs('value', v.id)}><RichText text={v.label} />: <VarValue v={v} /></li> })),
    ...zones.map((z): Entry => z.display === 'count'
      ? { name: z.id, chip: true, node: <li key={`z|${z.key}`} className={styles.chip}><CountChip label={z.label} count={z.count} bare /></li> }
      : { name: z.id, chip: false, node: <ZoneView key={z.key} zone={z} {...zoneProps} /> }),
  ]
  const chips = (list: Entry[]) => <ul className={styles.chips} aria-label="Values">{list.map(e => e.node)}</ul>

  if (!order || order.length === 0) {
    const chipList = entries.filter(e => e.chip)
    return (
      <>
        {chipList.length > 0 && chips(chipList)}
        <div className={styles.zoneList}>{entries.filter(e => !e.chip).map(e => e.node)}</div>
      </>
    )
  }

  const used = new Set<Entry>()
  const sequence: Entry[] = []
  for (const name of order) for (const e of entries) if (e.name === name && !used.has(e)) { used.add(e); sequence.push(e) }
  for (const e of entries) if (!used.has(e)) sequence.push(e)

  // Neighbouring chips share one row; each full zone stands on its own.
  const out: ReactNode[] = []
  let run: Entry[] = []
  const flush = () => { if (run.length > 0) { out.push(<div key={`row|${out.length}`}>{chips(run)}</div>); run = [] } }
  for (const e of sequence) {
    if (e.chip) run.push(e)
    else { flush(); out.push(<div key={`zone|${out.length}`} className={styles.zoneList}>{e.node}</div>) }
  }
  flush()
  return <div className={styles.panelBody}>{out}</div>
}
