// Text from the game with `:word:` icon tokens (section 19.3). The one tokeniser; no HTML is ever injected.
import { Fragment, useMemo } from 'react'
import type { ReactNode } from 'react'
import type { ImageRef } from '../../engine/types'
import { GameImage } from './components/GameImage'
import { useArtContext } from './StyleContext'
import { toImageRef } from './images'

export type TextPart = { kind: 'text'; text: string } | { kind: 'icon'; word: string; image: ImageRef }

const TOKEN = /:([A-Za-z0-9_-]{1,40}):/g
/** Opening colon and word; the closing colon is checked by look-ahead so `:a:b:` can still find `:b:`. */
const OPEN = /:([A-Za-z0-9_-]{1,40})(?=:)/g

/** Splits text into plain runs and known icon tokens. Unknown tokens stay in the text exactly as typed. */
export function tokenize(text: string, icons: Readonly<Record<string, ImageRef | string>> | undefined): TextPart[] {
  if (!icons || text.indexOf(':') < 0) return [{ kind: 'text', text }]
  const out: TextPart[] = []
  let last = 0
  let run = ''
  for (const m of text.matchAll(OPEN)) {
    const word = m[1]
    const image = Object.prototype.hasOwnProperty.call(icons, word) ? toImageRef(icons[word]) : null
    if (!image) continue // not an icon: leave it as typed
    const at = m.index ?? 0
    if (at < last) continue
    run += text.slice(last, at)
    if (run) out.push({ kind: 'text', text: run })
    run = ''
    out.push({ kind: 'icon', word, image })
    last = at + m[0].length + 1
  }
  run += text.slice(last)
  if (run) out.push({ kind: 'text', text: run })
  return out.length > 0 ? out : [{ kind: 'text', text: '' }]
}

/** For screen readers and attributes: `:coin:` is read as "coin". Only plain strings, so nothing is drawn. */
export function spoken(text: string): string {
  return text.indexOf(':') < 0 ? text : text.replace(TOKEN, '$1')
}

/** Inline text with icons. Icons carry the word as their alternative text and fall back to it if the image fails. */
export function RichText({ text }: { text: string }) {
  const { icons } = useArtContext()
  const parts = useMemo(() => tokenize(text, icons), [text, icons])
  if (parts.length === 1 && parts[0].kind === 'text') return <>{parts[0].text}</>
  return (
    <>
      {parts.map((p, i): ReactNode => p.kind === 'text'
        ? <Fragment key={i}>{p.text}</Fragment>
        : <GameImage key={i} image={p.image} alt={p.word} inline fallback={p.word} />)}
    </>
  )
}
