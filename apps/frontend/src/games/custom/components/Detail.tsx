import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CardView } from '../../../engine/types'
import styles from '../styles.module.css'
import { walk } from '../targets'
import { RichText, spoken } from '../richText'

/** What a piece does, in words: its name and the engine's `detail` text. */
export interface AboutItem { name: string; detail: string }

export const aboutKey = (i: AboutItem) => `${i.name}\u0000${i.detail}`

/**
 * A piece whose face is a picture is its own account of what it has: its detail is kept as the picture's text alternative
 * and not written out beside it (a turned tile would otherwise list every side its picture already shows).
 */
export const pictured = (card: CardView | undefined): boolean => card?.shows?.some(s => s.at === 'face' && s.as === 'image' && s.image) ?? false

/** The piece's name and detail, or null when it has no detail. `name` is passed in (describeCard lives in Cards). */
export function aboutItem(card: CardView | undefined, name: string): AboutItem | null {
  // A detail written as lines reads as one here.
  const detail = card?.detail?.split('\n').map(l => l.trim()).filter(Boolean).join(' · ')
  return detail ? { name, detail } : null
}

interface AboutApi {
  hover: (i: AboutItem | null) => void
  pin: (i: AboutItem) => void
  unpin: (i: AboutItem) => void
}

const NONE: AboutApi = { hover: () => undefined, pin: () => undefined, unpin: () => undefined }
const AboutContext = createContext<AboutApi>(NONE)
export const AboutProvider = AboutContext.Provider

/** State behind the "About this piece" strip: what is hovered, else what has focus or was tapped last. */
export function useAboutState(): { api: AboutApi; shown: AboutItem | null } {
  const [hovered, setHovered] = useState<AboutItem | null>(null)
  const [pinned, setPinned] = useState<AboutItem | null>(null)
  const hover = useCallback((i: AboutItem | null) => setHovered(i), [])
  const pin = useCallback((i: AboutItem) => setPinned(i), [])
  const unpin = useCallback((i: AboutItem) => setPinned(cur => (cur !== null && aboutKey(cur) === aboutKey(i) ? null : cur)), [])
  const api = useMemo(() => ({ hover, pin, unpin }), [hover, pin, unpin])
  return { api, shown: hovered ?? pinned }
}

/** Event props that feed a piece's detail to the strip; nothing when it has none. Call once, use per piece. */
export interface AboutProps { onMouseEnter?: () => void; onMouseLeave?: () => void; onFocus?: () => void; onBlur?: () => void; onClick?: () => void }

export function useAbout(): { on: (i: AboutItem | null) => AboutProps } {
  const api = useContext(AboutContext)
  return useMemo(() => ({
    on: (i: AboutItem | null): AboutProps => (i === null ? {} : {
      onMouseEnter: () => api.hover(i),
      onMouseLeave: () => api.hover(null),
      onFocus: () => api.pin(i),
      onBlur: () => api.unpin(i),
      onClick: () => api.pin(i),
    }),
  }), [api])
}

/** Small "i" badge: a shape, not a colour, so it works for everyone. Decorative; the description carries the words. */
export function InfoMark() {
  return <span className={styles.infoMark} aria-hidden="true">i</span>
}

/** The piece's detail as a screen-reader description (`aria-describedby` points at it). */
export function DetailText({ id, item }: { id: string; item: AboutItem | null }) {
  return item ? <span id={id} className="sr-only">{spoken(item.detail)}</span> : null
}

/** Every distinct name + detail pair among these pieces (and what they carry), once each, in order of appearance. */
export function distinctDetails(lists: readonly (readonly CardView[] | null | undefined)[], nameOf: (c: CardView) => string): AboutItem[] {
  const seen = new Map<string, AboutItem>()
  for (const cards of lists) {
    if (!cards) continue
    walk(cards, c => {
      const item = pictured(c) ? null : aboutItem(c, nameOf(c))
      if (item && !seen.has(aboutKey(item))) seen.set(aboutKey(item), item)
    })
  }
  return [...seen.values()]
}

interface StripProps {
  shown: AboutItem | null
  all: AboutItem[]
}

/** One stable place to read what a piece does, plus a list of every piece that has a detail (for pieces nobody can focus). */
export function AboutStrip({ shown: kept, all }: StripProps) {
  // The line never gets shorter: a strip that shrank under a pointer moved the piece being tapped.
  const line = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => { if (line.current) line.current.style.minHeight = `${line.current.offsetHeight}px` })
  if (all.length === 0) return null
  // A piece read earlier may have gone out of sight since (moved, turned over): only what is in view is said.
  const shown = kept && all.some(i => aboutKey(i) === aboutKey(kept)) ? kept : null
  return (
    <section className={styles.about} aria-label="About the pieces">
      <p className={styles.aboutLine} ref={line}>
        {shown
          ? <><strong className={styles.aboutName}><RichText text={shown.name} /></strong>{' '}<RichText text={shown.detail} /></>
          : <span className={styles.aboutHint}>Tap or focus a piece marked <span className={styles.infoMarkInline} aria-hidden="true">i</span> for details.</span>}
      </p>
      <details className={styles.aboutAll}>
        <summary>What these do</summary>
        <dl className={styles.aboutList}>
          {all.map(i => (
            <div key={aboutKey(i)} className={styles.aboutRow}>
              <dt><RichText text={i.name} /></dt>
              <dd><RichText text={i.detail} /></dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  )
}
