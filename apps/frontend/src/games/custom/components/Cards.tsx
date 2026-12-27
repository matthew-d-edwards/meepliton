import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { CardView, ImageRef, PartView, PieceFace, PieceSize } from '../../../engine/types'
import styles from '../styles.module.css'
import { Marks } from './Marks'
import { useArtContext } from '../StyleContext'
import { refKey, toImageRef } from '../images'
import { RichText, spoken } from '../richText'
import { GameImage } from './GameImage'
import { readableOn, validHex } from '../theme'
import { useTable } from '../TableContext'
import { partKey } from '../targets'
import { fitLabel, LINE_HEIGHT } from '../labelFit'
import type { Measure } from '../labelFit'
import { DetailText, InfoMark, aboutItem, pictured, useAbout } from './Detail'
import { Shows, faceColor, faceImage } from './Shows'

/** How much bigger or smaller than the zone's base size a piece is drawn (`CardView.size`). */
const SIZE_SCALE: Record<PieceSize, number> = { s: 0.75, m: 1, l: 1.3, xl: 1.7 }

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
/** A face smaller than this (px) shows the one thing that matters most of what it shows, not its whole layout. */
const COMPACT_FACE = 54
/** Labels longer than this make a hand/row piece a little wider, so they wrap over fewer lines. */
const LONG_LABEL = 20

/** Plain-language name for a component, used in accessible names. */
function cardName(card: CardView): string {
  const label = spoken(card.label).trim()
  if (label === '') return `${card.color.startsWith('#') || card.color === 'plain' ? '' : `${card.color} `}piece`
  // A very short label ("K", "7") says nothing on its own: add the palette colour.
  if (label.length <= 3 && PALETTE.has(card.color) && card.color !== 'plain' && !label.toLowerCase().includes(card.color)) return `${card.color} ${label}`
  return label
}

/** A piece by name, with what its mark says. */
export function describeCard(card: CardView): string {
  return [cardName(card), ...faceWords(card), card.mark?.trim()].filter(Boolean).join(', ')
}

const wordsOf = (text: string): string[] => spoken(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

/** The words and pictures' names that only the face shows: what neither the piece's label nor its detail already says. */
function faceWords(card: CardView): string[] {
  const said = new Set([...wordsOf(card.label), ...wordsOf(card.detail ?? '')])
  const texts = (card.shows ?? []).flatMap(s => (s.text && (s.as === 'text' || s.as === 'badge' || s.as === 'image') ? [s.text] : []))
  return [...new Set(texts)].filter(t => wordsOf(t).some(w => !said.has(w))).map(t => spoken(t).trim())
}

/** The seat whose name a piece's label starts with ("Ada's Pawn"), or -1. */
export function ownerSeat(label: string, players: readonly { name: string }[]): number {
  return players.findIndex(p => label.startsWith(`${p.name}'s `) || label.startsWith(`${p.name}\u2019s `))
}

/** Text size of the lines under a face's title. */
const FACT_FONT = MIN_FONT

/**
 * The label, and under it a detail written as lines (one with a line break in it) when all of them fit whole.
 * A face too small for that shows the title alone; the detail is still behind its "i".
 */
export function fitFace(label: string, detail: string | null | undefined, area: { w: number; h: number }, measure: Measure) {
  // A name that does not fit whole is cut once: one line, without the owner it may start with ("Ada's Pawn": the colour
  // says whose), and where hardly any of it would show, its initial.
  const title = (h: number, maxFont: number) => {
    const opts = { maxFont, minFont: MIN_FONT }
    const whole = fitLabel(label, area.w, h, measure, { ...opts, maxLines: MAX_LINES })
    if (!whole?.truncated) return whole
    const short = label.replace(/^.+?['’]s\s+(?=\S)/, '')
    // Smaller still, before any of it is cut away.
    const tiny = fitLabel(short, area.w, h, measure, { maxFont: MIN_FONT, minFont: 7, maxLines: 1 })
    if (tiny && !tiny.truncated) return tiny
    const one = fitLabel(short, area.w, h, measure, { ...opts, maxLines: 1 })!
    return one.truncated && one.lines[0]!.length < 4 ? { ...one, lines: [short.charAt(0).toUpperCase()] } : one
  }
  if (detail?.includes('\n')) {
    const fits = detail.split('\n').filter(l => l.trim() !== '').map(l => fitLabel(l, area.w, FACT_FONT * LINE_HEIGHT * 2, measure, { maxFont: FACT_FONT, minFont: FACT_FONT, maxLines: 2 }))
    const facts = fits.flatMap(f => f?.lines ?? [])
    const fit = title(area.h - facts.length * FACT_FONT * LINE_HEIGHT, 14)
    if (fit && !fit.truncated && fits.every(f => f && !f.truncated) && (fit.lines.length * fit.font + facts.length * FACT_FONT) * LINE_HEIGHT <= area.h) return { fit, facts }
  }
  return { fit: title(area.h, MAX_FONT), facts: [] as string[] }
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
  /** The whole label, when the face shows less of it: whose the piece is is read from this. */
  owner?: string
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
  const ref = toImageRef(part.image)
  const [failed, setFailed] = useState<string | null>(null)
  const label = spoken(part.label || String(part.value))
  const key = partKey(part.value)
  const body = ref && failed !== refKey(ref)
    ? <GameImage className={styles.partImg} image={ref} alt={label} decorative={interactive} fit="contain" onFail={() => setFailed(refKey(ref))} />
    : <span className={styles.partText}><RichText text={part.label || String(part.value)} /></span>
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
export function Piece({ card, size, where, interactiveParts = false, owner }: PieceProps) {
  // What the face shows (section 40.1) stands in place of its label; a picture over the whole face is the piece's picture.
  const shows = card.shows && card.shows.length > 0 && !(card.parts?.length) ? card.shows : null
  const cover = shows ? faceImage(shows) : null
  const imageRef = toImageRef(cover ?? card.image)
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const imageOk = imageRef !== null && failedImage !== refKey(imageRef)
  const faceKind: PieceFace = cover ? 'art' : card.face === 'art' || card.face === 'framed' ? card.face : 'plain'
  const faceFull = imageOk && faceKind === 'art'
  const faceFramed = imageOk && faceKind === 'framed'
  const scale = SIZE_SCALE[card.size ?? 'm'] ?? 1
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

  const tint = (shows && faceColor(shows)) || card.color
  const hex = validHex(tint)
  const palette = hex ? undefined : PALETTE.has(tint) ? tint : 'plain'
  const rot = turns(card.rotation)
  const round = card.outline === 'round'
  const parts = card.parts ?? []
  // A long label makes a hand/row piece wider (same height), so it wraps over fewer lines.
  const wide = size === 'hand' && parts.length === 0 && !imageOk && card.label.length > LONG_LABEL
  const ea = layoutAspect(card) * (wide ? 1.25 : 1)
  // The face is turned by `rot`; parts are laid out in its own (unturned) frame.
  const fw = rot % 2 === 1 ? box.h : box.w
  const fh = rot % 2 === 1 ? box.w : box.h
  const inset = round ? 0.7 : 1
  const grid = parts.length > 0 ? partsGrid(parts.length, Math.max(fw * inset - 8, 0), Math.max(fh * inset - 8, 0)) : null
  const showParts = grid !== null && grid.cell >= MIN_PART
  const { fit, facts } = useMemo(() => {
    if (shows || showParts || faceFull || faceFramed || card.label.trim() === '' || Math.min(box.w, box.h) < MIN_FACE) return { fit: null, facts: [] }
    const a = labelArea(box.w, box.h, round)
    return fitFace(card.label, card.detail, a, makeMeasure(fontFamily))
  }, [shows, showParts, faceFull, faceFramed, card.label, card.detail, box.w, box.h, round, fontFamily, fontTick])
  const font = fit?.font ?? null
  const showLabel = fit !== null
  const showGlyph = !imageOk && !showLabel && !showParts && !shows && palette !== undefined
  const compact = Math.min(box.w, box.h) < COMPACT_FACE
  const outerVars: Record<string, string | number> = { '--ea': ea }
  if (scale !== 1) outerVars['--sz'] = scale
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
  // A face that does not show its owner's name is marked with their seat number, so whose it is is not told by colour alone.
  const { players } = useTable()
  const seat = ownerSeat(owner ?? card.label, players)
  const named = seat >= 0 && fit !== null && !shows && !faceFull && !faceFramed && !imageOk && fit.lines.join('').replace(/\s/g, '').startsWith(players[seat]!.name.replace(/\s/g, ''))
  const whereText = where ?? describeCard(card)

  return (
    <span
      className={styles.piece}
      data-piece={card.id}
      data-size={size}
      data-shape={card.shape}
      data-parts={parts.length > 0 && size !== 'fit' ? 'true' : undefined}
      data-wide={wide ? 'true' : undefined}
      data-art={faceFull || faceFramed ? faceKind : undefined}
      data-ip={live ? 'true' : undefined}
      style={outerVars as CSSProperties}
      aria-hidden={live ? undefined : 'true'}
      role={live ? 'group' : undefined}
      aria-label={live ? describeFace(card) : undefined}
    >
      <span
        ref={faceRef}
        className={`${styles.face} ${imageOk && !showParts && !shows ? (faceFull ? styles.faceFull : faceFramed ? styles.faceFramed : styles.faceArt) : ''}`}
        data-outline={round ? 'round' : 'rect'}
        data-rot={rot}
        data-odd={rot % 2 === 1 ? 'true' : undefined}
        data-color={palette}
        data-shape={card.shape}
        data-shows={shows ? '' : undefined}
        style={faceVars as CSSProperties}
      >
        {shows && box.w > 0
          ? (
            <>
              {imageOk && <GameImage className={styles.fillBox} image={imageRef} alt={spoken(card.label)} decorative fit="cover" onFail={() => setFailedImage(refKey(imageRef))} />}
              <Shows shows={shows} compact={compact} covered={!!cover} />
            </>
          )
          : shows ? null : showParts
          ? (
            <span className={styles.parts} data-round={round ? 'true' : undefined}>
              {parts.map((p, i) => <PartCell key={`${i}|${JSON.stringify(p.value)}`} part={p} interactive={live} where={whereText} />)}
            </span>
          )
          : faceFramed
            ? (
              <>
                <span className={styles.framedArt}>
                  <GameImage className={styles.fillBox} image={imageRef} alt={spoken(card.label)} decorative fit="cover" onFail={() => setFailedImage(refKey(imageRef))} />
                </span>
                {card.label.trim() !== '' && <span className={styles.framedBand}><span className={styles.framedText}><RichText text={card.label} /></span></span>}
              </>
            )
            : imageOk
              ? <GameImage className={styles.fillBox} image={imageRef} alt={spoken(card.label)} decorative fit={faceFull ? 'cover' : 'contain'} onFail={() => setFailedImage(refKey(imageRef))} />
              : showLabel
              ? (
                <span className={styles.pieceLabel}>
                  {fit.lines.map((l, i) => <span key={i} className={styles.pieceLine}><RichText text={l} /></span>)}
                  {facts.map((l, i) => <span key={`f${i}`} className={styles.pieceFact}><RichText text={l} /></span>)}
                </span>
              )
              : showGlyph && box.w > 0 ? <span className={styles.glyph}>{GLYPHS[palette] ?? GLYPHS.plain}</span> : null}
      </span>
      {seat >= 0 && !named && <span className={styles.ownerMark} aria-hidden="true">{seat + 1}</span>}
      {card.mark && <span className={styles.stateMark} aria-hidden="true">●</span>}
    </span>
  )
}

/** The name plus what the face shows, for screen readers when the face is not tappable. */
export function describeFace(card: CardView): string {
  const parts = card.parts ?? []
  if (parts.length === 0) return describeCard(card)
  const shown = parts.map(p => p.label || String(p.value)).join(', ')
  const name = card.label.trim() === '' ? 'Piece' : describeCard(card)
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
  const drag = selectable ? t.bind(card.id) : undefined
  const dropOk = t.dragging !== null && t.dropTargets.has(card.id)
  const dragHint = t.draggable.has(card.id) ? ', or drag it' : ''
  const isSource = t.dragging === card.id
  const cls = [
    styles.pieceWrap,
    withName ? styles.pieceRow : '',
    selectable ? styles.selectable : '',
    selected ? styles.selected : '',
    dropOk ? styles.dropOk : '',
    isSource ? styles.dragSource : '',
    dimmed && !selectable && !selected && !(card.parts ?? []).some(p => t.selectable.has(partKey(p.value))) ? styles.dimmed : '',
  ].join(' ')
  const name = describeCard(card)
  const badge = t.badges.get(card.id)
  const badgeEl = <>{badge !== undefined ? <span className={styles.orderBadge} aria-hidden="true">{badge}</span> : null}<Marks at={card.id} /></>
  // A shape as well as a colour: the chosen piece carries a tick.
  const markEl = selected && !withName ? <span className={styles.pickMark} aria-hidden="true">{'\u2713'}</span> : null
  const nameEl = withName ? <span className={styles.nodeName}>{name}</span> : null
  const where = owner === null ? name : t.whose(owner)
  const about = aboutItem(card, name)
  const quiet = pictured(card)
  const aboutProps = useAbout().on(quiet ? null : about)
  const descId = `${useId()}-d`
  const desc = about ? descId : undefined
  const aboutEls = about ? <>{!quiet && <InfoMark />}<DetailText id={descId} item={about} /></> : null
  const tapParts = size === 'hand' && (card.parts ?? []).some(p => t.selectable.has(partKey(p.value)) || t.selectedIds.has(partKey(p.value)))
  if (tapParts) {
    return (
      <div className={`${cls} ${styles.pieceWrapParts}`} data-drop={card.id} {...aboutProps}>
        {(selectable || selected) && (
          <button type="button" className={styles.cardHit} data-target={card.id} {...drag} aria-pressed={selected} aria-describedby={desc} aria-label={`${name}, ${zoneLabel}${dragHint}`} onClick={() => onPick(card.id)} />
        )}
        <Piece card={card} size={size} where={where} interactiveParts />
        {markEl}
        {badgeEl}
        {aboutEls}
      </div>
    )
  }
  if (selectable || selected) {
    return (
      <button type="button" className={cls} data-target={card.id} data-drop={card.id} {...aboutProps} {...drag} aria-describedby={desc} aria-pressed={selected} aria-label={`${name}, ${zoneLabel}${t.actionNames.get(card.id) ? ` \u2014 ${t.actionNames.get(card.id)?.join(' or ')}` : ''}${dragHint}`} onClick={() => onPick(card.id)}>
        <Piece card={card} size={size} />
        {nameEl}
        {markEl}
        {badgeEl}
        {aboutEls}
      </button>
    )
  }
  const unplayable = cls.includes(styles.dimmed)
  const why = t.explain(card.id)
  const pressable = unplayable || why !== undefined
  return (
    <div className={cls} role={pressable ? 'button' : 'img'} data-drop={card.id} data-unplayable={unplayable ? 'true' : undefined} aria-label={unplayable ? `${describeFace(card)}, cannot be played now` : describeFace(card)} aria-describedby={desc}
      // A dimmed or refused card can be reached by keyboard and pressed, so its reason can be asked for.
      tabIndex={pressable ? 0 : undefined} onKeyDown={pressable ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click() } } : undefined} {...aboutProps}
      // The detail strip also listens for the press, so both are called.
      {...(why && { onClick: () => { why(); aboutProps.onClick?.() } })}>
      <Piece card={card} size={size} />
      {nameEl}
      {badgeEl}
      {aboutEls}
      {/* Said by the table's live region; seen here, where it was asked. */}
      {t.said?.id === card.id && <span className={styles.why} aria-hidden="true">{t.said.text}</span>}
    </div>
  )
}

/** The picture on the back of pieces nobody can see: the zone's own, else the game's. Failing that, today's plain back. */
function useBack(back: ImageRef | string | null | undefined): { ref: ImageRef | null; fail: () => void } {
  const { cardBackImage } = useArtContext()
  const ref = toImageRef(back) ?? toImageRef(cardBackImage)
  const [failed, setFailed] = useState<string | null>(null)
  const key = refKey(ref)
  return { ref: ref && failed !== key ? ref : null, fail: () => setFailed(key) }
}

/** Most backs drawn when a hidden hand is spread out. */
const MAX_SPREAD = 9

interface BackProps {
  /** null: the viewer is not shown how many, so the pile is drawn face down without a number. */
  count: number | null
  label: string
  /** The zone's own back picture. */
  back?: ImageRef | string | null
  /** A hand or row: draw several overlapping backs instead of one stack. Only when there is a picture. */
  spread?: boolean
  /** What is written on the back. */
  text?: string
}

export function CardBack({ count, label, back, spread = false, text }: BackProps) {
  const art = useBack(back)
  if (count === 0) return <div className={styles.empty}>Empty</div>
  const what = text ? ` ${spoken(text)}` : ''
  const name = count === null ? `${spoken(label)}:${what} face down` : `${spoken(label)}: ${count}${what} ${count === 1 ? 'piece' : 'pieces'}, face down`
  const num = count !== null && <span className={art.ref ? styles.artCount : styles.backCount} aria-hidden="true">{count}</span>
  if (art.ref && spread && count !== null && count > 1) {
    const shown = Math.min(count, MAX_SPREAD)
    return (
      <div className={styles.backFan} data-facedown="true" role="group" aria-label={name}>
        {Array.from({ length: shown }, (_, i) => (
          <span key={i} className={`${styles.card} ${styles.back} ${styles.withArt}`}>
            <GameImage className={styles.fillBox} image={art.ref} alt="" decorative fit="cover" onFail={art.fail} />
          </span>
        ))}
        {num}
      </div>
    )
  }
  return (
    <div
      data-facedown="true"
      className={`${styles.card} ${styles.back} ${art.ref ? styles.withArt : ''} ${count !== null && count > 1 ? styles.stacked : ''}`}
      role="group"
      aria-label={name}
    >
      {art.ref && <GameImage className={styles.fillBox} image={art.ref} alt="" decorative fit="cover" onFail={art.fail} />}
      {!art.ref && text && <span className={styles.backText} aria-hidden="true">{text}</span>}
      {num}
    </div>
  )
}
