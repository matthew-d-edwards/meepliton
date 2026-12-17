import { useEffect, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { ImageRef } from '../../../engine/types'
import styles from '../styles.module.css'
import { assetUrl, cellBox, recordSize, refKey, toImageRef, useImageSize } from '../images'

interface Props {
  /** A picture, or a bare asset id from an older server. Null draws nothing (just the fallback). */
  image: ImageRef | string | null | undefined
  /** Alternative text. Empty and `decorative` together hide the picture from screen readers. */
  alt: string
  /** Something else already names this picture (a labelled piece, a visible label): hide it from assistive tech. */
  decorative?: boolean
  /** How a whole (not sheet) image meets its box. A sheet cell always fills its box exactly. */
  fit?: 'cover' | 'contain' | 'fill'
  /** Drawn in a line of text: about one line tall, as wide as its cell. */
  inline?: boolean
  /** Reserve the box before the picture arrives (width / height); only needed when the parent gives no size. */
  ratio?: number
  eager?: boolean
  /** Shown instead of the picture when it cannot load (default: the alt text). */
  fallback?: ReactNode
  /** Told once when the picture cannot load, so the parent can draw its text label instead. */
  onFail?: () => void
  className?: string
}

/**
 * One picture: a whole image or one cell of a sheet, drawn at any size from percentages (crisp, no re-encode).
 * The box keeps its shape while loading, a failed load shows the fallback, and screen readers get the alt text.
 */
export function GameImage({ image, alt, decorative = false, fit = 'cover', inline = false, ratio, eager = false, fallback, onFail, className }: Props) {
  const ref = toImageRef(image)
  const key = refKey(ref)
  const [failed, setFailed] = useState<string | null>(null)
  useEffect(() => { setFailed(f => (f === key ? f : null)) }, [key])
  const size = useImageSize(ref?.id ?? null)
  const cell = ref?.cell ? cellBox(ref.cell, size) : null
  const hidden = decorative || (alt === '' && !inline)
  const failedNow = ref !== null && failed === key
  const cellRatio = cell?.ratio ?? null
  const box: CSSProperties = {}
  if (inline) box.aspectRatio = String(cellRatio ?? ratio ?? 1)
  else if (ratio !== undefined) box.aspectRatio = String(ratio)
  const cls = [styles.gimg, inline ? styles.gimgInline : '', className ?? ''].join(' ')

  const fail = () => {
    setFailed(key)
    onFail?.()
  }
  if (ref === null || failedNow) {
    if (fallback === undefined) return null
    return inline ? <span className={styles.gimgText}>{fallback}</span> : <span className={cls} style={box}>{fallback}</span>
  }
  const a11y = hidden
    ? { 'aria-hidden': true as const }
    : { role: 'img' as const, 'aria-label': alt }
  const src = assetUrl(ref.id)
  const load = (el: HTMLImageElement) => recordSize(ref.id, el.naturalWidth, el.naturalHeight)

  if (ref.cell) {
    const img: CSSProperties | undefined = cell
      ? { width: `${cell.widthPct}%`, height: `${cell.heightPct}%`, left: `${cell.leftPct}%`, top: `${cell.topPct}%` }
      : undefined
    return (
      <span className={`${cls} ${styles.gimgCell}`} style={box} {...a11y}>
        {/* The whole sheet, placed so one cell fills the box. Hidden until its size is known when gap/margin are set. */}
        <img
          className={styles.gimgSheet}
          src={src}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          style={img ?? { visibility: 'hidden' }}
          onLoad={e => load(e.currentTarget)}
          onError={fail}
        />
      </span>
    )
  }
  return (
    <span className={cls} style={box} {...a11y}>
      <img
        className={styles.gimgWhole}
        data-fit={fit}
        src={src}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        onLoad={e => load(e.currentTarget)}
        onError={fail}
      />
    </span>
  )
}
