import { useState } from 'react'
import { Dialog } from '../../ui'
import { useWorkshop } from '../ctx'
import { PicturePicker } from './PicturePicker'
import { patchStyle } from './artModel'
import { IconText } from './IconInsert'
import './art.css'

const WORD = /^[a-z0-9_-]{1,40}$/

/** Pictures for words (`:coin:` in any text) and for values (a small picture beside the number). */
export function IconsDialog({ valueId, onClose }: { valueId?: string; onClose: () => void }) {
  const ws = useWorkshop()
  const def = ws.def
  const icons = def.style?.icons ?? {}
  const words = Object.keys(icons)
  const [word, setWord] = useState('')
  const problem = word === '' ? null : !WORD.test(word) ? 'Use 1 to 40 characters: a to z, 0 to 9, - and _.' : words.includes(word) ? 'That word already has an icon.' : null

  const setWordIcon = (w: string, text: string | undefined): void => {
    ws.commit(text ? `Icon ${w}` : `Remove icon ${w}`, d => ({
      def: patchStyle(d, s => {
        const next = { ...(s.icons ?? {}) }
        if (text) next[w] = text; else delete next[w]
        return { ...s, icons: next }
      }),
      message: text ? `Type :${w}: in any text to show ${text}.` : `Removed the icon :${w}:.`,
    }))
  }
  const setValueIcon = (id: string, text: string | undefined): void => {
    ws.commit(text ? `Icon for ${id}` : `No icon for ${id}`, d => ({
      def: { ...d, vars: d.vars.map(v => { if (v.id !== id) return v; const n = { ...v }; if (text) n.icon = text; else delete n.icon; return n }) },
      message: text ? `${id} now shows an icon beside its number.` : `${id} has no icon.`,
    }))
  }

  return (
    <Dialog title="Icons" onClose={onClose} wide initialFocusSelector={valueId ? `#dz-icon-val-${valueId}` : '#dz-icon-word'}>
      <section aria-labelledby="dz-icon-h1">
        <h3 id="dz-icon-h1" className="dz-art-sub">An icon for a value</h3>
        <p className="dz-hint">A small picture drawn beside the number, such as a coin beside a score.</p>
        {def.vars.length === 0 ? <p className="dz-hint">There are no values yet.</p> : (
          <ul className="dz-icon-list">
            {def.vars.map(v => (
              <li key={v.id} className="dz-icon-row">
                <strong className="dz-icon-name">{v.label || v.id}</strong>
                <PicturePicker def={def} id={`dz-icon-val-${v.id}`} label={`Icon for ${v.label || v.id}`} value={v.icon} onChange={t => setValueIcon(v.id, t)} readOnly={ws.readOnly} noneLabel="No icon" />
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="dz-icon-h2">
        <h3 id="dz-icon-h2" className="dz-art-sub">Icons for words</h3>
        <p className="dz-hint">Give a word a picture, then type it between colons in any label, question or message: <code>:coin:</code>. Pick one from the Insert icon button next to text boxes.</p>
        {words.length > 0 && (
          <ul className="dz-icon-list">
            {words.map(w => (
              <li key={w} className="dz-icon-row">
                <strong className="dz-icon-name"><code>:{w}:</code> <span className="dz-hint">shows as</span> <IconText def={def} text={`:${w}:`} /></strong>
                <PicturePicker def={def} id={`dz-icon-w-${w}`} label={`Picture for :${w}:`} value={icons[w]} onChange={t => setWordIcon(w, t)} readOnly={ws.readOnly} noneLabel="Remove this icon" />
              </li>
            ))}
          </ul>
        )}
        {!ws.readOnly && (
          <form className="dz-icon-add" onSubmit={e => { e.preventDefault(); if (word && !problem) { const first = def.assets?.[0]; setWordIcon(word, first ? (first.sheet ? `${first.name}#0` : first.name) : undefined); setWord('') } }}>
            <div className="dz-field"><label className="dz-label" htmlFor="dz-icon-word">A new word</label>
              <input id="dz-icon-word" value={word} autoComplete="off" spellCheck={false} aria-invalid={problem ? true : undefined} aria-describedby={problem ? 'dz-icon-word-err' : undefined} onChange={e => setWord(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 40))} />
              {problem && <p id="dz-icon-word-err" className="dz-diag dz-diag-error"><span aria-hidden="true">{'\u2716'} </span>Error: {problem}</p>}</div>
            <button type="submit" className="btn btn-secondary dz-tap" disabled={!word || !!problem || (def.assets ?? []).length === 0}>Add the word</button>
            {(def.assets ?? []).length === 0 && <p className="dz-hint">Add a picture to the Art library first.</p>}
          </form>
        )}
      </section>
      <div className="dz-actions"><button type="button" className="btn btn-primary dz-tap" onClick={onClose}>Done</button></div>
    </Dialog>
  )
}
