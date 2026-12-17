import { useState } from 'react'
import type { ThemeDef, ThemeFont } from '../../../../engine/types'
import { Dialog } from '../../ui'
import { assetUrl } from '../../api'
import { validHex } from '../../../../games/custom/theme'
import { assetByName, parseImageText, patchStyle } from './artModel'
import { PicturePicker } from './PicturePicker'
import { contrastNotes, sampleImage } from './palette'
import { useWorkshop } from '../ctx'
import './art.css'

const KEYS: { key: Exclude<keyof ThemeDef, 'font'>; label: string }[] = [
  { key: 'background', label: 'Table colour' }, { key: 'surface', label: 'Panels' }, { key: 'text', label: 'Words' },
  { key: 'accent', label: 'Highlight' }, { key: 'cardFace', label: 'Piece face' }, { key: 'cardText', label: 'Words on pieces' }, { key: 'cardBack', label: 'Piece back' },
]
const FONTS: { id: ThemeFont; label: string }[] = [{ id: 'sans', label: 'Plain' }, { id: 'serif', label: 'Book' }, { id: 'mono', label: 'Typewriter' }, { id: 'display', label: 'Headline' }]

function ColourField({ id, label, value, onCommit, disabled }: { id: string; label: string; value: string | undefined; onCommit: (v: string | undefined) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? value ?? ''
  const ok = shown === '' || validHex(shown) !== null
  const done = (): void => { if (draft === null) return; const v = draft.trim(); setDraft(null); if (v === '') { if (value) onCommit(undefined) } else if (validHex(v) && v !== value) onCommit(v.toLowerCase()) }
  const picker = validHex(shown) ? (shown.length === 4 ? `#${shown.slice(1).split('').map(c => c + c).join('')}` : shown) : '#000000'
  return (
    <div className="dz-field dz-colour">
      <label className="dz-label" htmlFor={id}>{label}</label>
      <div className="dz-colour-row">
        <input type="color" aria-label={`${label}, colour picker`} value={picker} disabled={disabled} onChange={e => onCommit(e.target.value)} />
        <input id={id} type="text" value={shown} placeholder="#rrggbb" disabled={disabled} aria-invalid={ok ? undefined : true} aria-describedby={ok ? undefined : `${id}-err`} autoComplete="off" spellCheck={false}
          onChange={e => setDraft(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); done() } }} />
      </div>
      {!ok && <p id={`${id}-err`} className="dz-diag dz-diag-error"><span aria-hidden="true">{'\u2716'} </span>Error: Use a colour like #1a2b3c.</p>}
    </div>
  )
}

/** The table's background picture and colours, with "match my art" and plain-words contrast warnings. */
export function LookDialog({ onClose }: { onClose: () => void }) {
  const ws = useWorkshop()
  const def = ws.def
  const theme = def.style?.theme ?? {}
  const [sampleFrom, setSampleFrom] = useState(def.style?.backgroundImage ? parseImageText(def.style.backgroundImage)?.name ?? '' : (def.assets ?? [])[0]?.name ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const notes = contrastNotes(theme)

  const setTheme = (patch: Partial<ThemeDef>, message: string): void => {
    ws.commit(message, d => ({
      def: patchStyle(d, s => {
        const t: ThemeDef = { ...(s.theme ?? {}), ...patch }
        for (const k of Object.keys(t) as (keyof ThemeDef)[]) if (t[k] === undefined) delete t[k]
        return { ...s, theme: Object.keys(t).length ? t : undefined }
      }),
      message,
    }))
  }
  async function match(): Promise<void> {
    const a = assetByName(def, sampleFrom)
    if (!a) return
    setBusy(true); setErr(null)
    try {
      const t = await sampleImage(assetUrl(a.id))
      setTheme(t, `Colours taken from ${a.name}. Check the words are easy to read.`)
    } catch { setErr('The colours could not be read from that picture. Choose another picture and try again.') }
    finally { setBusy(false) }
  }

  return (
    <Dialog title="Table background and colours" onClose={onClose} wide initialFocusSelector="#dz-look-bg">
      <PicturePicker def={def} id="dz-look-bg" label="Picture behind the table" value={def.style?.backgroundImage} readOnly={ws.readOnly}
        onChange={t => ws.commit('Table background', d => ({ def: patchStyle(d, s => ({ ...s, backgroundImage: t })), message: t ? `The table now has the background ${t}.` : 'The table has no background picture.' }))}
        noneLabel="No picture" hint="Text sits on its own panels, so it stays readable over the picture." onOpenLibrary={() => { onClose(); ws.openArt({ kind: 'library' }) }} />

      <section aria-labelledby="dz-look-h1">
        <h3 id="dz-look-h1" className="dz-art-sub">Colours</h3>
        <div className="dz-look-match">
          <div className="dz-field"><label className="dz-label" htmlFor="dz-look-from">Match my art: take the colours from</label>
            <select id="dz-look-from" value={sampleFrom} onChange={e => setSampleFrom(e.target.value)}>
              {(def.assets ?? []).length === 0 && <option value="">(no pictures yet)</option>}
              {(def.assets ?? []).map(a => <option key={a.id} value={a.name}>{a.name}</option>)}</select></div>
          <button type="button" className="btn btn-secondary dz-tap" disabled={ws.readOnly || busy || !sampleFrom} aria-busy={busy} onClick={() => void match()}>{busy ? 'Looking\u2026' : 'Match my art'}</button>
        </div>
        {err && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {err}</p>}
        <div className="dz-look-grid">
          {KEYS.map(k => <ColourField key={k.key} id={`dz-look-${k.key}`} label={k.label} value={theme[k.key]} disabled={ws.readOnly} onCommit={v => setTheme({ [k.key]: v }, v ? `${k.label} is now ${v}.` : `${k.label} is back to the usual.`)} />)}
          <div className="dz-field"><label className="dz-label" htmlFor="dz-look-font">Lettering</label>
            <select id="dz-look-font" value={theme.font ?? ''} disabled={ws.readOnly} onChange={e => setTheme({ font: (e.target.value || undefined) as ThemeFont | undefined }, 'Lettering changed.')}>
              <option value="">The usual</option>{FONTS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}</select></div>
        </div>
        {notes.length > 0 && (
          <ul className="dz-look-notes" aria-label="Colours that are hard to read">
            {notes.map(n => (
              <li key={n.id} className="dz-diag dz-diag-warning"><span aria-hidden="true">{'\u25B2'} </span>Warning: {n.text}{' '}
                {n.fix && !ws.readOnly && <button type="button" className="dz-link-btn" onClick={() => setTheme(n.fix as Partial<ThemeDef>, 'Made the colours easier to read.')}>Fix it for me</button>}</li>
            ))}
          </ul>
        )}
        {notes.length === 0 && Object.keys(theme).length > 0 && <p className="dz-hint" role="status"><span aria-hidden="true">{'\u2713'} </span>These colours are easy to read.</p>}
      </section>
      <div className="dz-actions"><button type="button" className="btn btn-primary dz-tap" onClick={onClose}>Done</button></div>
    </Dialog>
  )
}
