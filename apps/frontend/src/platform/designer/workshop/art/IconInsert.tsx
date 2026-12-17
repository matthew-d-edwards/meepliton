import { useEffect, useRef, useState } from 'react'
import type { GameDefinition } from '../../../../engine/types'
import { RichText } from '../../../../games/custom/richText'
import { StyleContext } from '../../../../games/custom/StyleContext'
import type { ArtContext } from '../../../../games/custom/StyleContext'
import { GameImage } from '../../../../games/custom/components/GameImage'
import { styleFromDef } from './ArtStage'
import { resolveImage } from './artModel'
import './art.css'

export function artContextOf(def: GameDefinition): ArtContext {
  const s = styleFromDef(def)
  return { cardBackImage: s.cardBackImage, icons: s.icons ?? {}, zones: s.zones ?? {} }
}

/** Text with `:word:` drawn as its icon, the way the table will show it. */
export function IconText({ def, text }: { def: GameDefinition; text: string }) {
  return <StyleContext.Provider value={artContextOf(def)}><span className="dz-icontext"><RichText text={text} /></span></StyleContext.Provider>
}

/** A small button that lists the game's icon words and writes `:word:` into a text box at the cursor. */
export function IconInsert({ def, inputId, value, onChange, readOnly }: { def: GameDefinition; inputId: string; value: string; onChange: (v: string) => void; readOnly?: boolean }) {
  const words = Object.keys(def.style?.icons ?? {})
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent): void => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  if (words.length === 0 || readOnly) return null
  function insert(w: string): void {
    const el = document.getElementById(inputId) as HTMLInputElement | HTMLTextAreaElement | null
    const at = el?.selectionStart ?? value.length
    const to = el?.selectionEnd ?? at
    const token = `:${w}:`
    onChange(value.slice(0, at) + token + value.slice(to))
    setOpen(false)
    window.setTimeout(() => { const e2 = document.getElementById(inputId) as HTMLInputElement | null; e2?.focus(); e2?.setSelectionRange(at + token.length, at + token.length) }, 30)
  }
  return (
    <div className="dz-ins" ref={wrap} onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); toggle.current?.focus() } }}>
      <button type="button" ref={toggle} className="btn btn-secondary btn-sm dz-tap" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(o => !o)}>Insert icon</button>
      {open && (
        <ul className="dz-ins-pop" aria-label="Icons">
          {words.map(w => {
            const r = resolveImage(def, def.style?.icons?.[w])
            return <li key={w}><button type="button" className="dz-ins-item dz-tap" onClick={() => insert(w)}>{r && <span className="dz-ins-img"><GameImage image={r} alt="" decorative fit="contain" /></span>}<code>:{w}:</code></button></li>
          })}
        </ul>
      )}
      {value.includes(':') && <p className="dz-ins-prev"><span className="dz-hint">Looks like: </span><IconText def={def} text={value} /></p>}
    </div>
  )
}
