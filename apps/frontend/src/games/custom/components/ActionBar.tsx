import { useId } from 'react'
import type { LegalAction } from '../../../engine/types'
import type { ActionBarModel, Selection } from '../useActionPicker'
import styles from '../styles.module.css'
import { RichText, spoken } from '../richText'
import { ariaKey, keyCap } from '../inputs'
import { useEditHost } from '../EditHostContext'

interface Props {
  bar: ActionBarModel
  targetNoun: string
  selected: Selection[]
  selectedLabel: string
  /** The player's "Keyboard shortcuts" switch: when off, key caps and aria-keyshortcuts are not shown. */
  shortcuts?: boolean
  onSend: (a: LegalAction) => void
  onCancel: () => void
  /** A refused choice was pressed: say why. */
  onRefused: (text: string) => void
}

export function ActionBar({ bar, targetNoun, selected, selectedLabel, shortcuts = true, onSend, onCancel, onRefused }: Props) {
  const id = useId()
  const multi = bar.groups.length > 1
  const host = useEditHost()
  return (
    <div className={styles.actionBar}>
      {selected.length === 0 && bar.targetActionLabels.length > 0 && (
        <p className={styles.hint}><RichText text={bar.targetActionLabels.join(' or ')} />: choose a {targetNoun}</p>
      )}
      {bar.buttons.length > 0 && (
        <div className={styles.buttonRow}>
          {bar.buttons.map(b => (
            <button key={`${b.action.type}|${JSON.stringify(b.action.params)}`} type="button" className={`btn btn-secondary ${styles.actionBtn}`} aria-keyshortcuts={shortcuts && b.action.input?.key ? ariaKey(b.action.input.key) : undefined} onClick={() => onSend(b.action)} {...host?.attrs('action', b.action.type)}>
              <RichText text={b.text} />
              {shortcuts && b.action.input?.key && <kbd className={styles.keyCap} aria-hidden="true">{keyCap(b.action.input.key)}</kbd>}
            </button>
          ))}
          {host?.afterActions}
        </div>
      )}
      {bar.groups.map(g => (
        <div key={g.type} className={styles.group} role={multi ? 'group' : undefined} aria-label={multi ? `${spoken(g.label)} options` : undefined}>
          <p className={styles.hint}><RichText text={g.label} />: {selectedLabel}{g.choices.length === 0 && ', choose a space'}</p>
          <div className={styles.buttonRow}>
            {g.choices.map(c => (
              <button
                key={JSON.stringify(c.action.params)}
                type="button"
                className={`btn btn-secondary ${styles.actionBtn}`}
                aria-label={`${spoken(g.label)} ${selectedLabel} as ${spoken(c.text)}`}
                onClick={() => onSend(c.action)}
                {...host?.attrs('action', c.action.type)}
              >
                <RichText text={c.text} />
              </button>
            ))}
          </div>
        </div>
      ))}
      {bar.refused.length > 0 && (
        <div className={styles.buttonRow}>
          {bar.refused.map((r, i) => (
            // Stays focusable, so the reason can be found by keyboard; pressing it only repeats the reason.
            <button
              key={`${r.action.type}|${JSON.stringify(r.action.params)}`}
              type="button"
              className={`btn btn-secondary ${styles.actionBtn}`}
              aria-disabled="true"
              aria-labelledby={`${id}n${i}`}
              aria-describedby={`${id}r${i}`}
              onClick={() => onRefused(`${spoken(r.text)}: ${spoken(r.action.reason)}`)}
            >
              <span id={`${id}n${i}`}><RichText text={r.text} /></span>{' \u2014 '}<span id={`${id}r${i}`}><RichText text={r.action.reason} /></span>
            </button>
          ))}
        </div>
      )}
      {selected.length > 0 && (
        <div className={styles.buttonRow}>
          <button type="button" className={`btn btn-secondary btn-sm ${styles.actionBtn}`} onClick={onCancel}>Cancel</button>
        </div>
      )}
    </div>
  )
}
