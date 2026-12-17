import type { LegalAction } from '../../../engine/types'
import type { ActionBarModel, Selection } from '../useActionPicker'
import styles from '../styles.module.css'
import { RichText, spoken } from '../richText'

interface Props {
  bar: ActionBarModel
  targetNoun: string
  selected: Selection[]
  selectedLabel: string
  onSend: (a: LegalAction) => void
  onCancel: () => void
}

export function ActionBar({ bar, targetNoun, selected, selectedLabel, onSend, onCancel }: Props) {
  const multi = bar.groups.length > 1
  return (
    <div className={styles.actionBar}>
      {selected.length === 0 && bar.targetActionLabels.length > 0 && (
        <p className={styles.hint}>Choose a {targetNoun} to <RichText text={bar.targetActionLabels.join(' or ')} /></p>
      )}
      {bar.buttons.length > 0 && (
        <div className={styles.buttonRow}>
          {bar.buttons.map(b => (
            <button key={`${b.action.type}|${JSON.stringify(b.action.params)}`} type="button" className={`btn btn-secondary ${styles.actionBtn}`} onClick={() => onSend(b.action)}>
              <RichText text={b.text} />
            </button>
          ))}
        </div>
      )}
      {bar.groups.map(g => (
        <div key={g.type} className={styles.group} role={multi ? 'group' : undefined} aria-label={multi ? `${spoken(g.label)} options` : undefined}>
          <p className={styles.hint}><RichText text={g.label} />: {selectedLabel}</p>
          <div className={styles.buttonRow}>
            {g.choices.map(c => (
              <button
                key={JSON.stringify(c.action.params)}
                type="button"
                className={`btn btn-secondary ${styles.actionBtn}`}
                aria-label={`${spoken(g.label)} ${selectedLabel} as ${spoken(c.text)}`}
                onClick={() => onSend(c.action)}
              >
                <RichText text={c.text} />
              </button>
            ))}
          </div>
        </div>
      ))}
      {selected.length > 0 && (
        <div className={styles.buttonRow}>
          <button type="button" className={`btn btn-secondary btn-sm ${styles.actionBtn}`} onClick={onCancel}>Cancel</button>
        </div>
      )}
    </div>
  )
}
