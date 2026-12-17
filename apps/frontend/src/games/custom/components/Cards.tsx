import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { CardView, PartView } from '../../../engine/types'
import styles from '../styles.module.css'
import { useAsset, useArtContext } from '../StyleContext'
import { readableOn, validHex } from '../theme'
import { useTable } from '../TableContext'
import { partKey } from '../targets'
import { useEditHost } from '../EditHostContext'
import { fitLabel } from '../labelFit'
import type { Measure } from '../labelFit'
import { DetailText, InfoMark, aboutItem, useAbout } from './Detail'

const PALETTE = new Set(['red', 'blue', 'green', 'gold', 'dark', 'plain', 'gray'])
/** A non-colour cue for palette colours, used when a piece has no image and no room for its label. */
const GLYPHS: Record<string, string> = {
  red: '\u25B2', blue: '\u25A0', green: '\u25C6', gold: '\u2605', dark: '\u25CF', plain: '\u25CB', gray: '\u25AC',
}
/** Smallest label size we call readable; below it the label is cut with an ellipsis rather than shrunk further. */
const MIN_FONT = 10
const MAX_FONT = 24
const MAX_LINES = 4
/** A face narrower or shorter than this (px) cannot hold even a cut label, so it shows its colour cue instead. */
const MIN_FACE = 22
/** Labels longer than this make a hand/row piece a little wider, so they wrap over fewer lines. */
const LONG_LABEL = 20

/** Plain-language name for a component, used in accessible names. */
export function describeCard(card: CardView): string {
  const label = card.label.trim()
  if (label === '') return `${card.color.startsWith('#') || card.color === 'plain' ? '' : `${card.color} `}piece`
  // A very short label ("K", "7") says nothing on its own: add the palette colour.
  if (label.length <= 3 && PALETTE.has(card.color) && card.color !== 'plain' && !label.toLowerCase().includes(card.color)) return `${card.color} ${label}`
  return label
}

/** Quarter turns folded into 0-3. */
function turns(rotation: number): number {
  return ((Math.round(rotation) % 4) + 4) % 4
}

/** Width / height of the box a piece occupies once rotated. */
export function layoutAspect(card: CardView): number {
  const a = Number.isFinite(card.aspect) && card.aspect > 0 ? Math.min(Math.max(card.aspect, 10), 1000) / 100 : 0.7
  return turns(card.rotation) % 2 === 1 ? 1 / a : a
}

/** Text measurer on a canvas, in the face's own font. Falls back to an average glyph width. */
let canvasCtx: CanvasRenderingContext2D | null | undefined
function makeMeasure(family: string): Measure {
  if (canvasCtx === undefined) {
    try { canvasCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null } catch { canvasCtx = null }
  }
  const ctx = canvasCtx
  if (!ctx) return (t, size) => t.length * size * 0.62
  return (t, size) => {
    ctx.font = `700 ${size}px ${family}`
    return ctx.measureText(t).width
  }
}

/** Space the label may use inside a face of this size (border, padding, and the corners of a round face). */
function labelArea(w: number, h: number, round: boolean): { w: number; h: number } {
  const k = round ? 0.72 : 1
  return { w: Math.max(w * k - 12, 0), h: Math.max(h * k - 8, 0) }
}

interface PieceProps {
  card: CardView
  /** `fit` fills the container it is in (board spaces); `hand` and `small` have their own base size. */
  size: 'fit' | 'hand' | 'small'
  /** Where the piece sits ("your card"), for the names of tappable parts. */
  where?: string
  /** Parts that are legal choices become buttons (never inside another button). */
  interactiveParts?: boolean
}

/** Smallest side of a tappable part, in px. */
const TAP = 44
/** Below this size (px) a part is unreadable, so a small face shows its label instead. */
const MIN_PART = 14

/** Grid shape that gives each of n parts the biggest square cell in a w x h area. */
export function partsGrid(n: number, w: number, h: number): { cols: number; rows: number; cell: number } {
  let best = { cols: 1, rows: n, cell: 0 }
  for (let c = 1; c <= n; c++) {
    const rows = Math.ceil(n / c)
    const cell = Math.min(w / c, h / rows)
    if (cell > best.cell) best = { cols: c, rows, cell }
  }
  return best
}

/** Width (px) a face needs so that each of n parts is at least TAP px, for a face of width/height ratio `ea`. */
export function partsMinWidth(n: number, ea: number, round: boolean): number {
  const inset = round ? 0.7 : 1
  const pad = 14
  let best = Infinity
  for (let c = 1; c <= n; c++) {
    const rows = Math.ceil(n / c)
    best = Math.min(best, Math.max(c * TAP, rows * TAP * ea) / inset + pad)
  }
  return Math.ceil(best)
}

const sentence = (t: string) => (t === '' ? t : t[0].toUpperCase() + t.slice(1))

interface PartProps {
  part: PartView
  interactive: boolean
  where: string
}

/** One part of a face: its image (label as alt text; the label itself if the image fails) or its text. */
function PartCell({ part, interactive, where }: PartProps) {
  const t = useTable()
  const art = useAsset(part.image)
  const label = part.label || String(part.value)
  const key = partKey(part.value)
  const body = art.src
    ? <img className={styles.partImg} src={art.src} alt={interactive ? '' : label} onError={art.onError} draggable={false} />
    : <span className={styles.partText}>{label}</span>
  if (!interactive) return <span className={styles.part}>{body}</span>
  const picked = t.selectedIds.has(key)
  const actions = t.actionNames.get(key)?.join(' or ')
  const name = `${sentence(label)} on ${where}${actions ? ` \u2014 ${actions}` : ''}${picked ? ', selected' : ''}`
  const badge = t.badges.get(key)
  return (
    <button type="button" className={`${styles.part} ${styles.partBtn} ${picked ? styles.partOn : ''}`} aria-pressed={picked} aria-label={name} onClick={() => t.onPick(key)}>
      {body}
      {badge !== undefined && <span className={styles.orderBadge} aria-hidden="true">{badge}</span>}
    </button>
  )
}

/**
 * One piece, drawn only from its look data: outline, aspect, rotation, colour, image, label and parts.
 * Decorative unless it holds tappable parts: whichever element wraps it supplies the accessible name.
 */
export function Piece({ card, size, where, interactiveParts = false }: PieceProps) {
  const art = useAsset(card.image)
  const faceRef = useRef<HTMLSpanElement>(null)
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 })
  const [fontFamily, setFontFamily] = useState('sans-serif')
  const [fontTick, setFontTick] = useState(0)
  useLayoutEffect(() => {
    const el = faceRef.current
    if (!el) return
    const measure = () => setBox(prev => (prev.w === el.clientWidth && prev.h === el.clientHeight ? prev : { w: el.clientWidth, h: el.clientHeight }))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const el = faceRef.current
    if (el) setFontFamily(getComputedStyle(el).fontFamily || 'sans-serif')
  })
  useEffect(() => {
    let live = true
    if (typeof document !== 'undefined' && document.fonts) void document.fonts.ready.then(() => { if (live) setFontTick(n => n + 1) })
    return () => { live = false }
  }, [])

  const hex = validHex(card.color)
  const palette = hex ? undefined : PALETTE.has(card.color) ? card.color : 'plain'
  const rot = turns(card.rotation)
  const round = card.outline === 'round'
  const parts = card.parts ?? []
  // A long label makes a hand/row piece wider (same height), so it wraps over fewer lines.
  const wide = size === 'hand' && parts.length === 0 && card.label.length > LONG_LABEL
  const ea = layoutAspect(card) * (wide ? 1.25 : 1)
  // The face is turned by `rot`; parts are laid out in its own (unturned) frame.
  const fw = rot % 2 === 1 ? box.h : box.w
  const fh = rot % 2 === 1 ? box.w : box.h
  const inset = round ? 0.7 : 1
  const grid = parts.length > 0 ? partsGrid(parts.length, Math.max(fw * inset - 8, 0), Math.max(fh * inset - 8, 0)) : null
  const showParts = grid !== null && grid.cell >= MIN_PART
  const fit = useMemo(() => {
    if (showParts || card.label.trim() === '' || Math.min(box.w, box.h) < MIN_FACE) return null
    const a = labelArea(box.w, box.h, round)
    return fitLabel(card.label, a.w, a.h, makeMeasure(fontFamily), { maxFont: MAX_FONT, minFont: MIN_FONT, maxLines: MAX_LINES })
  }, [showParts, card.label, box.w, box.h, round, fontFamily, fontTick])
  const font = fit?.font ?? null
  const showLabel = fit !== null
  const showGlyph = !art.src && !showLabel && !showParts && palette !== undefined
  const outerVars: Record<string, string | number> = { '--ea': ea }
  if (parts.length > 0 && size !== 'fit') outerVars['--pw'] = `${partsMinWidth(parts.length, ea, round)}px`
  const faceVars: Record<string, string | number> = {}
  if (hex) { faceVars['--pf'] = hex; faceVars['--pt'] = readableOn(hex) }
  if (font !== null) faceVars['--fs'] = `${font}px`
  faceVars['--gs'] = `${Math.max(Math.floor(Math.min(box.w, box.h) * 0.5), 0)}px`
  if (grid) {
    faceVars['--pc'] = grid.cols
    faceVars['--pr'] = grid.rows
    faceVars['--pcell'] = `${Math.floor(grid.cell)}px`
  }
  const live = interactiveParts && showParts
  const whereText = where ?? describeCard(card)

  return (
    <span
      className={styles.piece}
      data-size={size}
      data-parts={parts.length > 0 && size !== 'fit' ? 'true' : undefined}
      data-wide={wide ? 'true' : undefined}
      data-ip={live ? 'true' : undefined}
      style={outerVars as CSSProperties}
      aria-hidden={live ? undefined : 'true'}
      role={live ? 'group' : undefined}
      aria-label={live ? describeFace(card) : undefined}
    >
      <span
        ref={faceRef}
        className={`${styles.face} ${art.src && !showParts ? styles.faceArt : ''}`}
        data-outline={round ? 'round' : 'rect'}
        data-rot={rot}
        data-odd={rot % 2 === 1 ? 'true' : undefined}
        data-color={palette}
        style={faceVars as CSSProperties}
      >
        {showParts
          ? (
            <span className={styles.parts} data-round={round ? 'true' : undefined}>
              {parts.map((p, i) => <PartCell key={`${i}|${JSON.stringify(p.value)}`} part={p} interactive={live} where={whereText} />)}
            </span>
          )
          : art.src
            ? <img className={styles.art} src={art.src} alt={card.label} onError={art.onError} draggable={false} />
            : showLabel
              ? <span className={styles.pieceLabel}>{fit.lines.map((l, i) => <span key={i} className={styles.pieceLine}>{l}</span>)}</span>
              : showGlyph && box.w > 0 ? <span className={styles.glyph}>{GLYPHS[palette] ?? GLYPHS.plain}</span> : null}
      </span>
    </span>
  )
}

/** The name plus what the face shows, for screen readers when the face is not tappable. */
export function describeFace(card: CardView): string {
  const parts = card.parts ?? []
  if (parts.length === 0) return describeCard(card)
  const shown = parts.map(p => p.label || String(p.value)).join(', ')
  const name = card.label.trim() === '' ? 'Card' : describeCard(card)
  return `${name}, showing ${shown}`
}

interface CardFaceProps {
  card: CardView
  zoneLabel: string
  selectable: boolean
  selected: boolean
  dimmed: boolean
  onPick: (id: string) => void
  /** Owner of the zone the piece is in (null: shared), to name whose card a part is on. */
  owner?: string | null
  size?: 'hand' | 'small'
  /** Show the piece's name beside it (inside the button when it is one). */
  withName?: boolean
}

/** A piece in a zone (hand, row, pile) or in a tree: a button when it can be picked, otherwise a labelled image. */
export function CardFace({ card, zoneLabel, selectable, selected, dimmed, onPick, owner = null, size = 'hand', withName = false }: CardFaceProps) {
  const t = useTable()
  const editHost = useEditHost()
  const edit = editHost?.attrs('piece', card.id)
  const cls = [
    styles.pieceWrap,
    withName ? styles.pieceRow : '',
    selectable ? styles.selectable : '',
    selected ? styles.selected : '',
    dimmed && !selectable && !selected && !(card.parts ?? []).some(p => t.selectable.has(partKey(p.value))) ? styles.dimmed : '',
  ].join(' ')
  const name = describeCard(card)
  const badge = t.badges.get(card.id)
  const badgeEl = badge !== undefined ? <span className={styles.orderBadge} aria-hidden="true">{badge}</span> : null
  const nameEl = withName ? <span className={styles.nodeName}>{name}</span> : null
  const where = owner === null ? name : t.whose(owner)
  const about = aboutItem(card, name)
  const aboutProps = useAbout().on(about)
  const descId = `${useId()}-d`
  const desc = about ? descId : undefined
  const aboutEls = about ? <><InfoMark /><DetailText id={descId} item={about} /></> : null
  const tapParts = size === 'hand' && (card.parts ?? []).some(p => t.selectable.has(partKey(p.value)) || t.selectedIds.has(partKey(p.value)))
  if (tapParts) {
    return (
      <div className={`${cls} ${styles.pieceWrapParts}`} {...edit} {...aboutProps}>
        {(selectable || selected) && (
          <button type="button" className={styles.cardHit} aria-pressed={selected} aria-describedby={desc} aria-label={`${name}, ${zoneLabel}`} onClick={() => onPick(card.id)} />
        )}
        <Piece card={card} size={size} where={where} interactiveParts />
        {badgeEl}
        {aboutEls}
      </div>
    )
  }
  if (selectable || selected) {
    return (
      <button type="button" className={cls} {...edit} {...aboutProps} aria-describedby={desc} aria-pressed={selected} aria-label={`${name}, ${zoneLabel}${t.actionNames.get(card.id) ? ` \u2014 ${t.actionNames.get(card.id)?.join(' or ')}` : ''}`} onClick={() => onPick(card.id)}>
        <Piece card={card} size={size} />
        {nameEl}
        {badgeEl}
        {aboutEls}
      </button>
    )
  }
  return (
    <div className={cls} role="img" aria-label={describeFace(card)} aria-describedby={desc} {...edit} {...aboutProps}>
      <Piece card={card} size={size} />
      {nameEl}
      {badgeEl}
      {aboutEls}
    </div>
  )
}

export function CardBack({ count, label }: { count: number; label: string }) {
  const { cardBackImage } = useArtContext()
  const art = useAsset(cardBackImage)
  if (count === 0) return <div className={styles.empty}>Empty</div>
  return (
    <div
      className={`${styles.card} ${styles.back} ${art.src ? styles.withArt : ''} ${count > 1 ? styles.stacked : ''}`}
      role="group"
      aria-label={`${label}: ${count} ${count === 1 ? 'card' : 'cards'}, face down`}
    >
      {art.src && <img className={styles.art} src={art.src} alt="" onError={art.onError} draggable={false} />}
      <span className={art.src ? styles.artCount : styles.backCount} aria-hidden="true">{count}</span>
    </div>
  )
}
