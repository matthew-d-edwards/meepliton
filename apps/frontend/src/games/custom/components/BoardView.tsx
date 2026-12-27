import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { BoardStyleView, BoardView as BoardModel, CardView, LinkView as RawLink, PlayerView, SpaceView as RawSpace } from '../../../engine/types'
import styles from '../styles.module.css'
import { Marks } from './Marks'
import { describeCard } from './Cards'
import { PlacePieces } from './PlacePieces'
import type { Tap } from './PlacePieces'
import { StackPanel } from './StackPanel'
import { readableOn, validHex } from '../theme'
import { assetUrl, refKey, toImageRef, useImageRatio } from '../images'
import { RichText, spoken } from '../richText'
import { GameImage } from './GameImage'
import { onKey, partKey, walk } from '../targets'
import { useTable } from '../TableContext'
import { DetailText, InfoMark, aboutItem, pictured, useAbout } from './Detail'
import type { AboutItem } from './Detail'
import { MIN_TAP, PLANE, contentFrame, fitSpaces, isPlane, isPoint, linkSpeech, linkValues, unionFrame, uprightAngle } from '../boardGeometry'
import type { Frame } from '../boardGeometry'

/** The board as drawn: a place the viewer may not look at (`cards` null, `count` still sent) is drawn as holding nothing but face-down pieces. */
type Open<T extends { cards: CardView[] | null }> = Omit<T, 'cards'> & { cards: CardView[] }
type SpaceView = Open<RawSpace>
type LinkView = Open<RawLink>
interface OpenBoard extends Omit<BoardModel, 'spaces' | 'links'> { spaces: SpaceView[]; links: LinkView[] }

function opened(b: BoardModel): OpenBoard {
  return { ...b, spaces: b.spaces.map(sp => ({ ...sp, cards: sp.cards ?? [] })), links: b.links.map(l => ({ ...l, cards: l.cards ?? [] })) }
}

interface Props {
  board: BoardModel
  art?: BoardStyleView
  selectable: ReadonlyMap<string, string>
  selectedIds: ReadonlySet<string>
  actionNames: ReadonlyMap<string, string[]>
  onPick: (id: string) => void
  /** For seat colours and names on link values (section 25); absent = none shown. */
  players?: readonly PlayerView[]
  /** Only looked at (another player's board with nothing to choose on it): drawn whole at any size, with no zoom. */
  mini?: boolean
}

const NO_PLAYERS: readonly PlayerView[] = []

const PALETTE = new Set(['red', 'blue', 'green', 'gold', 'dark', 'plain', 'gray'])
/** Distance between parallel links, in board units (1 unit = 1% of the board's height). */
const PARALLEL_GAP = 10
const ROW_BUCKET = 5

/** Everything on a place the viewer can choose right now (or has chosen): the place, its pieces, the spot on a piece. */
export function choicesAt(
  key: string | null,
  cards: CardView[],
  selectable: ReadonlyMap<string, string>,
  selectedIds: ReadonlySet<string>,
): string[] {
  const out = new Set<string>()
  const has = (k: string) => selectable.has(k) || selectedIds.has(k)
  if (key !== null && has(key)) out.add(key)
  walk(cards, c => {
    if (has(c.id)) out.add(c.id)
    if (has(onKey(c.id))) out.add(onKey(c.id))
  })
  return [...out]
}

/** The id a tap answers to when exactly one thing can be chosen; null when none or several. */
export function placeTarget(
  key: string | null,
  cards: CardView[],
  selectable: ReadonlyMap<string, string>,
  selectedIds: ReadonlySet<string>,
): string | null {
  const c = choicesAt(key, cards, selectable, selectedIds)
  return c.length === 1 ? c[0] : null
}

/** "open: yes, owner: Bob": a place's changeable values in words (section 21.1); a value holding a player names them, as on a link. */
export function stateWords(of: Pick<SpaceView, 'state' | 'stateLabels'>, players: readonly PlayerView[] = NO_PLAYERS): string {
  return linkValues(of, players).words
}

/** What is written on the board for a space: its name where the game gives one, else everything it says. */
const written = (sp: Pick<RawSpace, 'label' | 'name'> | undefined): string | undefined => sp?.name ?? sp?.label

function contents(cards: CardView[], count?: number | null): string {
  if (cards.length === 0) return count ? `${count} ${count === 1 ? 'piece' : 'pieces'}, face down` : 'empty'
  const top = cards[cards.length - 1]
  const n = Math.max(cards.length, count ?? 0)
  const carried = top.on ?? []
  const base = n > 1 ? `${describeCard(top)} on top of ${n} pieces` : describeCard(top)
  return carried.length > 0 ? `${base}, carrying ${carried.slice(0, 6).map(describeCard).join(', ')}${carried.length > 6 ? ` and ${carried.length - 6} more` : ''}` : base
}

/** Boards with more spaces than this get a "Skip the board" link, so keyboard users are not walked through every one. */
const SKIP_OVER = 12

/** "Skip the Board board" reads badly: drop a trailing "board" from the name. */
function skipText(label: string): string {
  const name = label.replace(/\s*board$/i, '').trim()
  return name === '' ? 'Skip the board' : `Skip the ${name} board`
}

/** The first piece on a place (top first, then what it carries) that has a detail. */
function aboutOn(cards: CardView[]): (AboutItem & { quiet?: boolean }) | null {
  const top = cards[cards.length - 1]
  if (!top) return null
  for (const c of [top, ...(top.on ?? [])]) {
    const i = aboutItem(c, describeCard(c))
    if (i) return pictured(c) ? { ...i, quiet: true } : i
  }
  return null
}

/** The fitted view never draws spaces smaller than this (px; MIN_TAP on a phone); below it the board scrolls instead, and the zoom buttons appear. */
const FLOOR = 26
/** A board shown narrower than this (px) is on a phone: its spaces are never drawn smaller than a fingertip; the board is wider than the screen and pans. */
const PHONE_W = 520
const MAX_PLANE = 2400
/** The shortest side of a board with sides is drawn at least this long (px), so the corners at its ends leave its middle free to tap. */
const MIN_SIDE = 64
const ZOOMS = [1, 1.5, 2, 3, 4]
/** How much narrower than its tap size a board may be drawn before it pans instead. */
const NEARLY = 1.2

/** Where the picture sits inside the board's box, in percent of the box. */
interface Rect { l: number; t: number; w: number; h: number }
const WHOLE: Rect = { l: 0, t: 0, w: 100, h: 100 }

/** `contain` shows the whole picture (bars if the shapes differ); `cover` fills the box and crops. Never stretches. */
export function pictureRect(boxAspect: number, picAspect: number | null, fit: 'contain' | 'cover'): Rect {
  if (!picAspect || !(picAspect > 0) || Math.abs(picAspect - boxAspect) < 0.002) return WHOLE
  const wider = picAspect > boxAspect
  const fullWidth = fit === 'contain' ? wider : !wider
  const w = fullWidth ? 100 : (100 * picAspect) / boxAspect
  const h = fullWidth ? (100 * boxAspect) / picAspect : 100
  return { l: (100 - w) / 2, t: (100 - h) / 2, w, h }
}

/** Copies of the ground picture, each two spaces square, laid from a corner of a space so their edges fall between spaces. */
export function groundStyle(url: string, s: { x: number; y: number; w: number; h: number }): CSSProperties {
  // A percentage position puts that fraction of the copy at that fraction of the box.
  const at = (start: number, size: number) => (size >= 100 ? 0 : (start / (100 - size)) * 100)
  const w = s.w * 2, h = s.h * 2
  return { backgroundImage: `url("${url}")`, backgroundSize: `${w}% ${h}%`, backgroundPosition: `${at(s.x - s.w / 2, w)}% ${at(s.y - s.h / 2, h)}%` }
}

function planeMinWidth(board: OpenBoard, tap: number, rect: Rect = WHOLE): number {
  const aspect = board.aspect > 0 ? board.aspect : 1
  let need = 0
  for (const s of board.spaces) {
    // A corner is small by nature; its tap target is a CSS floor, not a reason to blow the board up.
    if (isPoint(s)) continue
    if (s.w > 0) need = Math.max(need, (tap * 100 * 100) / (s.w * rect.w))
    if (s.h > 0) need = Math.max(need, (tap * aspect * 100 * 100) / (s.h * rect.h))
  }
  // Sides are chosen at their middle, and a corner's tap box (44px) must not cover it: the shortest side is drawn at least MIN_SIDE long.
  const pos = new Map(board.spaces.map(s => [s.id, s] as const))
  let shortest = Infinity
  for (const l of board.links) {
    if (l.kind !== 'side' || l.key === null) continue
    const a = pos.get(l.from), b = pos.get(l.to)
    if (!a || !b) continue
    shortest = Math.min(shortest, Math.hypot(((b.x - a.x) / 100) * (rect.w / 100), (((b.y - a.y) / 100) * (rect.h / 100)) / aspect))
  }
  if (Number.isFinite(shortest) && shortest > 0) need = Math.max(need, MIN_SIDE / shortest)
  return Math.min(Math.ceil(need), MAX_PLANE)
}

function anySelected(key: string | null, cards: CardView[], selectedIds: ReadonlySet<string>): boolean {
  if (key !== null && selectedIds.has(key)) return true
  let any = false
  walk(cards, c => { if (selectedIds.has(c.id) || selectedIds.has(onKey(c.id))) any = true })
  return any
}

/** The marks drawn over a place's pieces: where a piece could go, where one may be dropped, that it is chosen. */
function CellMarks({ target, selected, empty, dropOk }: { target: string | null; selected: boolean; empty: boolean; dropOk: boolean }) {
  return (
    <>
      {(target !== null && !selected && empty || dropOk && empty) && <span className={styles.marker} aria-hidden="true" />}
      {dropOk && !empty && <span className={styles.dropCue} aria-hidden="true">{'\u2193'}</span>}
      {selected && <span className={styles.check} aria-hidden="true">{'\u2713'}</span>}
    </>
  )
}

/** A space's own picture, behind the pieces; if it fails to load the space simply has no picture. */
function SpaceArt({ image }: { image: SpaceView['image'] }) {
  return <GameImage className={styles.spaceArt} image={image} alt="" decorative fit="cover" />
}

/** True when the piece's face shows symbols that can be chosen on their own. */
function hasLiveParts(cards: CardView[], selectable: ReadonlyMap<string, string>, selectedIds: ReadonlySet<string>): boolean {
  const top = cards[cards.length - 1]
  return !!top && (top.parts ?? []).some(p => selectable.has(partKey(p.value)) || selectedIds.has(partKey(p.value)))
}

/** The generators' own wording: read out to screen readers, not drawn. */
const DEFAULT_LABEL = /^(row \d+, column \d+|space \d+|corner \d+, \d+)$/i

/** A grid square that has its own label would otherwise lose its place: say "row, column" before it. */
function gridPlace(id: string, label: string | null | undefined): string {
  const at = /^(\d+),(\d+)$/.exec(id)
  return at && label && !DEFAULT_LABEL.test(label) ? `row ${Number(at[1]) + 1}, column ${Number(at[2]) + 1}, ` : ''
}

const SPACE_COLORS = new Set(['red', 'blue', 'green', 'gold', 'dark', 'plain', 'gray'])

/** Fill and outline for a space that has a colour: palette name or hex; the outline is black or white, whichever reads. */
function spaceFill(color: string | null | undefined): { data: string | undefined; vars: Record<string, string> } {
  if (!color) return { data: undefined, vars: {} }
  const hex = validHex(color)
  if (hex) return { data: 'hex', vars: { '--sfill': hex, '--sring': readableOn(hex) } }
  return { data: SPACE_COLORS.has(color) ? color : 'plain', vars: {} }
}

/** Closer than this (percent of the board's height) two labels on lines would run into each other. */
const LABEL_GAP = 7

interface LinkGeometry {
  link: LinkView
  /** Both ends and the midpoint as percentages of the board box. */
  x1: number; y1: number; x2: number; y2: number; mx: number; my: number
  /** Length (in height-percent units) and angle (degrees) for the hit bar. */
  len: number
  angle: number
  parallel: boolean
}

/** Positions every link, offsetting links that join the same two spaces so each stays visible. */
function layoutLinks(board: OpenBoard, spaceBy: ReadonlyMap<string, SpaceView>, aspect: number): LinkGeometry[] {
  const groups = new Map<string, LinkView[]>()
  for (const l of board.links) {
    const key = l.from < l.to ? `${l.from}\u0000${l.to}` : `${l.to}\u0000${l.from}`
    const g = groups.get(key)
    if (g) g.push(l); else groups.set(key, [l])
  }
  const out: LinkGeometry[] = []
  for (const group of groups.values()) {
    group.forEach((link, i) => {
      const a = spaceBy.get(link.from)
      const b = spaceBy.get(link.to)
      if (!a || !b) return
      // Work in height-percent units so angles and offsets are true to the drawn board.
      const asp = aspect
      const dx = (b.x - a.x) * asp
      const dy = b.y - a.y
      const len = Math.hypot(dx, dy)
      // Canonical direction so the offset side does not flip between links of one pair.
      const flip = link.from < link.to ? 1 : -1
      const ux = len > 0 ? (dx / len) * flip : 1
      const uy = len > 0 ? (dy / len) * flip : 0
      const off = (i - (group.length - 1) / 2) * PARALLEL_GAP
      const ox = (-uy * off) / asp
      const oy = ux * off
      const x1 = a.x + ox, y1 = a.y + oy, x2 = b.x + ox, y2 = b.y + oy
      out.push({
        link, x1, y1, x2, y2, mx: (x1 + x2) / 2, my: (y1 + y2) / 2,
        len, angle: (Math.atan2(dy, dx) * 180) / Math.PI, parallel: group.length > 1,
      })
    })
  }
  // What is written on a line sits at its middle; where lines cross and their middles would meet, each moves along its own line.
  const SHIFTS = [0.3, 0.7, 0.4, 0.6]
  out.forEach((g, i) => {
    const crowded = () => out.slice(0, i).some(o => Math.hypot((o.mx - g.mx) * aspect, o.my - g.my) < LABEL_GAP)
    for (let n = 0; crowded() && n < SHIFTS.length; n++) { g.mx = g.x1 + (g.x2 - g.x1) * SHIFTS[n]!; g.my = g.y1 + (g.y2 - g.y1) * SHIFTS[n]! }
  })
  return out
}

function colorProps(color: string | null): { data: string | undefined; vars: Record<string, string> } {
  if (color === null) return { data: undefined, vars: {} }
  const hex = validHex(color)
  if (hex) return { data: undefined, vars: { '--lc': hex } }
  return { data: PALETTE.has(color) ? color : 'plain', vars: {} }
}

type Item =
  | { kind: 'space'; x: number; y: number; space: SpaceView }
  | { kind: 'link'; x: number; y: number; geo: LinkGeometry }

export function BoardView({ board: raw, art, selectable, selectedIds, actionNames, onPick, players = NO_PLAYERS, mini = false }: Props) {
  // Where the spaces lie on the board's picture (section 41.1): the generated or hand-placed layout, scaled into the picture's area.
  const area = art?.image ? art.area : undefined
  const source = useMemo(() => {
    const b = opened(raw)
    if (!area) return b
    const [ax, ay, aw, ah] = area
    return { ...b, spaces: b.spaces.map(sp => ({ ...sp, x: ax + (sp.x * aw) / 100, y: ay + (sp.y * ah) / 100, w: (sp.w * aw) / 100, h: (sp.h * ah) / 100 })) }
  }, [raw, area])
  const headingId = useId()
  const endId = useId()
  const endRef = useRef<HTMLSpanElement>(null)
  const about = useAbout()
  const table = useTable()
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const [viewW, setViewW] = useState(0)
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const measure = () => setViewW(el.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const closePanel = useCallback(() => {
    setOpenKey(null)
    opener.current?.focus()
    opener.current = null
  }, [])

  const imageRef = toImageRef(art?.image)
  const picture = imageRef && refKey(imageRef) !== failedImage ? imageRef : null
  // A picture that repeats is the ground, not a board: the spaces lie where the engine puts them, so a board that grows keeps growing.
  const ground = art?.fit === 'tile' ? picture : null
  const image = ground ? null : picture
  // The board is drawn in a window around the spaces that exist. In Fit (zoom 1) the window follows them as the map grows;
  // once the player zooms in it stays put, widening only if a new space would fall outside it, so placing a tile never yanks the view.
  const frameRef = useRef<Frame>(PLANE)
  const wanted = image || (imageRef && art?.fit !== 'tile') ? PLANE : contentFrame(source.spaces)
  const frame = zoom === 1 ? wanted : unionFrame(frameRef.current, wanted)
  frameRef.current = frame
  const fitted = fitSpaces(source.spaces, frame, source.aspect > 0 ? source.aspect : 1)
  const board: OpenBoard = fitted.spaces === source.spaces ? source : { ...source, aspect: fitted.aspect, spaces: fitted.spaces }
  const growing = !isPlane(frame)
  const picRatio = useImageRatio(image)
  const showGrid = art?.showGrid ?? true
  const showLinks = art?.showLinks !== false
  const showLabels = art?.showLabels !== false
  const labelAt = art?.labelAt ?? 'below'
  const shape = art?.shape ?? 'filled'
  const hideSpaces = art?.showSpaces === 'never' || art?.showSpaces === 'hover'
  const boxAspect = board.aspect > 0 ? board.aspect : 1
  const rect = image ? pictureRect(boxAspect, picRatio, art?.fit === 'cover' ? 'cover' : 'contain') : WHOLE
  // Spaces are placed on the picture, so everything inside the picture layer works in the picture's own shape.
  const aspect = image && picRatio ? picRatio : boxAspect
  const spaceBy = new Map(board.spaces.map(s => [s.id, s] as const))
  const geos = layoutLinks(board, spaceBy, aspect)
  // The board is fitted to its area by default. It only scrolls when fitting would draw spaces smaller than FLOOR.
  // A frame that fits its boards draws one of up to a hundred spaces whole, however narrow.
  const minW = (table.fit || mini) && board.spaces.length <= 100 ? 0 : planeMinWidth(board, growing || (viewW > 0 && viewW < PHONE_W) ? MIN_TAP : FLOOR, rect)
  // A board a little too wide for a fingertip on every space is still shown whole: panning costs more than the few pixels.
  const scaled = viewW > 0 && minW > viewW * NEARLY
  // Zoom controls only when the board does not fit (it would scroll) or the player already zoomed: a board that fits shows no chrome.
  const showZoom = scaled || zoom > 1

  // On a map, what each space is linked to is part of its name: the lines themselves are only drawn.
  const beside = useMemo(() => {
    const out = new Map<string, Map<string, string>>()
    for (const l of source.links) {
      if (!l.drawn || l.kind === 'side') continue
      const about = linkValues(l, players).words || spoken(l.label ?? '')
      for (const [a, b] of [[l.from, l.to], [l.to, l.from]] as const) {
        if (!out.has(a)) out.set(a, new Map())
        if (about || !out.get(a)!.has(b)) out.get(a)!.set(b, about)
      }
    }
    return out
  }, [source.links, players])
  const linked = (id: string) => {
    const to = [...beside.get(id) ?? []].map(([other, about]) => `${spaceLabel(other)}${about ? ` (${about})` : ''}`)
    return to.length ? `Linked to ${to.join(', ')}` : ''
  }

  const items: Item[] = [
    ...board.spaces.map((space): Item => ({ kind: 'space', x: space.x, y: space.y, space })),
    ...geos.filter(g => g.link.key !== null).map((geo): Item => ({ kind: 'link', x: geo.mx, y: geo.my, geo })),
  ]
  // Read and tabbed row by row; a loop keeps the order it goes round in.
  if (!board.loop) items.sort((p, q) => Math.floor(p.y / ROW_BUCKET) - Math.floor(q.y / ROW_BUCKET) || p.x - q.x)

  const spaceLabel = (id: string) => spoken(written(spaceBy.get(id)) ?? '') || id
  const linkName = (l: LinkView) => {
    const vals = linkValues(l, players).words
    return `${l.color && PALETTE.has(l.color) ? `${l.color} ` : ''}${linkSpeech(l.kind, spaceLabel(l.from), spaceLabel(l.to))}${l.label ? `, ${spoken(l.label)}` : ''}${vals ? `, ${vals}` : ''}`
  }
  const picked = (target: string | null) => target !== null && selectedIds.has(target)
  const note = (target: string | null) => {
    if (target === null) return ''
    if (picked(target)) return ', selected'
    const a = actionNames.get(target)?.join(' or ')
    return a ? `, ${a}` : ''
  }
  /** A piece drawn on a place that holds several choices can be chosen right there, when it is exactly one of them. */
  const tapOf = (c: CardView): Tap | null => {
    const ids = [c.id, onKey(c.id)].filter(k => selectable.has(k) || selectedIds.has(k))
    if (ids.length !== 1) return null
    const id = ids[0]
    return { target: id, selected: picked(id), cue: selectable.has(id), label: `${id === c.id ? '' : 'On '}${describeCard(c)}${note(id)}` }
  }
  /** What opens when a place holding several pieces is tapped. */
  const panelFor = (key: string, cards: CardView[], placeKey: string | null, title: string) => ({ key, cards, placeKey, title })
  const open = (() => {
    if (openKey === null) return null
    for (const it of items) {
      if (it.kind === 'space' && it.space.key === openKey) return panelFor(openKey, it.space.cards, it.space.key, it.space.label || it.space.id)
      if (it.kind === 'link' && it.geo.link.key === openKey) return panelFor(openKey, it.geo.link.cards, it.geo.link.key, linkName(it.geo.link))
    }
    return null
  })()
  // The place was emptied or removed while its panel was open.
  useEffect(() => {
    if (openKey !== null && (open === null || open.cards.length === 0)) setOpenKey(null)
  }, [openKey, open])
  const openPanel = (key: string, el: HTMLElement) => { opener.current = el; setOpenKey(cur => (cur === key ? null : key)) }

  const planeCls = [styles.plane, image ? styles.planeImage : '', showGrid && art?.frame !== false ? '' : styles.planeBare].join(' ')
  const cell = ground ? board.spaces[0] : undefined
  const planeVars = { '--aspect': boxAspect, '--z': zoom, '--minw': `${scaled ? minW : 0}px`, ...(image ? { '--board-max': '60rem' } : {}) } as CSSProperties
  const layerStyle: CSSProperties = { left: `${rect.l}%`, top: `${rect.t}%`, width: `${rect.w}%`, height: `${rect.h}%` }
  const drawn = geos.filter(g => g.link.drawn)
  const lines = showLinks ? drawn : []
  // On a board with drawn links (a map) spaces are named places; generated grids would only repeat "row 1, column 1".
  const showNames = drawn.some(g => g.link.kind !== 'side') && showLabels
  const unplaced = geos.filter(g => g.link.key === null && (g.link.label || g.link.cards.length > 0))
  const zoomIdx = ZOOMS.indexOf(zoom)

  return (
    <section className={`${styles.zone} ${styles.boardZone}`} aria-labelledby={headingId}>
      <h3 id={headingId} className={art?.title === false ? 'sr-only' : styles.zoneHeading}><RichText text={board.label} /></h3>
      {board.spaces.length > SKIP_OVER && (
        <a href={`#${endId}`} className={styles.skipLink} onClick={e => { e.preventDefault(); endRef.current?.focus() }}>{skipText(board.label)}</a>
      )}
      {showZoom && (
        <div className={styles.zoomBar} role="group" aria-label={`${board.label} view`}>
          <button type="button" className={`btn btn-secondary btn-sm ${styles.zoomBtn}`} disabled={zoomIdx <= 0} onClick={() => setZoom(ZOOMS[Math.max(zoomIdx - 1, 0)])}>Zoom out</button>
          <button type="button" className={`btn btn-secondary btn-sm ${styles.zoomBtn}`} disabled={zoomIdx >= ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[Math.min(zoomIdx + 1, ZOOMS.length - 1)])}>Zoom in</button>
          <button type="button" className={`btn btn-secondary btn-sm ${styles.zoomBtn}`} disabled={zoom === 1} onClick={() => setZoom(1)}>Fit</button>
          <span className={styles.zoomNote} role="status">{scaled && zoom === 1 ? 'Scroll the board sideways to see it all' : zoom === 1 ? 'Fitted to the screen. Zoom in for bigger spaces' : `Zoom ${Math.round(zoom * 100)}%`}</span>
        </div>
      )}
      <div className={styles.boardBox} style={planeVars}>
        <div className={styles.boardScroll} ref={scroller} data-points={board.spaces.some(isPoint) ? 'true' : undefined} tabIndex={scaled || zoom > 1 ? 0 : undefined} role={scaled || zoom > 1 ? 'region' : undefined} aria-label={scaled || zoom > 1 ? `${board.label}, scrollable` : undefined}>
        <div className={planeCls} role="group" aria-labelledby={headingId} data-spaces={hideSpaces ? 'hidden' : undefined} data-shape={shape === 'filled' ? undefined : shape} data-label-at={labelAt === 'below' ? undefined : labelAt} data-grow={growing ? 'true' : undefined} data-ground={cell ? '' : undefined} data-crop={rect.w > 100 || rect.h > 100 ? 'true' : undefined}>
          {ground && cell && <span className={styles.ground} aria-hidden="true" style={groundStyle(assetUrl(ground.id), cell)} />}
          <div className={styles.picture} style={layerStyle}>
          {image && <GameImage className={styles.boardArt} image={image} alt="" decorative fit="fill" eager onFail={() => setFailedImage(refKey(image))} />}
          {[false, true].map(over => {
            // Sides are drawn above the cells (a cell's fill would hide half of an edge it shares); every other link below them.
            const mine = lines.filter(g => (g.link.kind === 'side') === over)
            return mine.length === 0 && over ? null : (
              <svg key={over ? 'over' : 'under'} className={`${styles.linkLayer} ${over ? styles.linkLayerOver : ''}`} viewBox={`0 0 ${aspect * 100} 100`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
                {mine.map(g => {
                  const target = g.link.key === null ? null : placeTarget(g.link.key, g.link.cards, selectable, selectedIds)
                  const lv = linkValues(g.link, players)
                  const { data, vars } = colorProps(lv.owner ?? g.link.color)
                  // A route being built marks its links by key even where the link is not a place (section 29.5).
                  const routeKey = `${board.id}@~${g.link.id}`
                  const cls = [styles.line, lv.owner !== null ? styles.lineOwned : '', target !== null || (g.link.key === null && selectable.has(routeKey)) ? styles.lineTarget : '', picked(target) || (g.link.key === null && selectedIds.has(routeKey)) ? styles.lineSelected : ''].join(' ')
                  const x1 = g.x1 * aspect, x2 = g.x2 * aspect
                  return (
                    <g key={`${g.link.id}|${g.link.from}|${g.link.to}`} data-color={data} style={vars as CSSProperties}>
                      <line className={styles.lineCase} x1={x1} y1={g.y1} x2={x2} y2={g.y2} />
                      <line className={cls} x1={x1} y1={g.y1} x2={x2} y2={g.y2} />
                    </g>
                  )
                })}
              </svg>
            )
          })}
          {/* Links drawn without being places: their label is text on the line. */}
          {showLabels && lines.filter(g => g.link.key === null && g.link.label).map(g => (
            <span
              key={`label|${g.link.id}|${g.link.from}|${g.link.to}`}
              className={styles.linkLabel}
              style={{ '--x': g.mx, '--y': g.my } as CSSProperties}
              aria-hidden="true"
            >{g.link.label}</span>
          ))}
          {/* Numbers a link holds (a count built, a toll): a small chip beside its middle. */}
          {lines.map(g => {
            const chip = linkValues(g.link, players).chip
            return chip === null ? null : (
              <span key={`value|${g.link.id}|${g.link.from}|${g.link.to}`} className={styles.linkValue} style={{ '--x': g.mx, '--y': g.my } as CSSProperties} aria-hidden="true">{chip}</span>
            )
          })}
          {/* Who holds a link: the seat number at its middle, as on a space, not the colour alone. */}
          {lines.map(g => {
            const { ownerId } = linkValues(g.link, players)
            return ownerId === null ? null : (
              <span key={`owner|${g.link.id}|${g.link.from}|${g.link.to}`} className={`${styles.ownerMark} ${styles.linkOwner}`} style={{ '--x': g.mx, '--y': g.my } as CSSProperties} aria-hidden="true">{(players.find(p => p.id === ownerId)?.seat ?? 0) + 1}</span>
            )
          })}
          {board.loop && !image && <span className={styles.loopArrow} aria-hidden="true">{'\u21bb'}</span>}
          {board.loop && <span className="sr-only">The spaces go round clockwise.</span>}
          <ul className={styles.items}>
            {items.map(item => {
              if (item.kind === 'space') {
                const sp = item.space
                // A piece nobody is shown is chosen by pressing its back, where it stands.
                const under = table.backs?.get(sp.key)
                const ch = [...choicesAt(sp.key, sp.cards, selectable, selectedIds), ...(under && (selectable.has(under) || selectedIds.has(under)) ? [under] : [])]
                const multi = ch.length > 1
                const target = ch.length === 1 ? ch[0] : null
                const selected = multi ? anySelected(sp.key, sp.cards, selectedIds) : picked(target)
                const live = hasLiveParts(sp.cards, selectable, selectedIds)
                const fill = spaceFill(sp.color)
                const dropOk = table.dragging !== null && table.dropTargets.has(sp.key)
                const drag = target !== null && !multi ? table.bind(target) : undefined
                const dragHint = target !== null && table.draggable.has(target) ? ', or drag it' : ''
                const held = linkValues(sp, players)
                const stateText = held.words
                const cls = [
                  styles.space,
                  fill.data !== undefined ? styles.spaceFill : '',
                  ch.length > 0 || dropOk ? styles.spaceTarget : '',
                  table.dragging !== null && target === table.dragging ? styles.dragSource : '',
                  selected ? styles.spaceSelected : '',
                ].join(' ')
                const vars = { '--x': sp.x, '--y': sp.y, '--w': sp.w, '--h': sp.h, ...fill.vars } as CSSProperties
                const name = `${gridPlace(sp.id, sp.label)}${sp.label ? `${spoken(sp.label).trim()}, ` : ''}${contents(sp.cards, sp.count)}${stateText ? `, ${stateText}` : ''}`
                // An empty space with a name of its own, or something written about it, is still read out.
                const tells = sp.cards.length > 0 || !!sp.count || stateText !== '' || beside.has(sp.id) || (!!sp.label && !DEFAULT_LABEL.test(sp.label))
                // Nothing to choose here, but a press says why not: a space for what is chosen, or a piece on it.
                const why = target !== null || multi ? undefined : table.explain(sp.key) ?? sp.cards.map(c => table.explain(c.id)).find(f => f !== undefined)
                const info = aboutOn(sp.cards)
                // Spaces that are not squares of a grid hold round tokens.
                const token = sp.outline === 'hex' || showNames || !!board.loop
                const about_ = info ? `${endId}-d-${sp.key.replace(/\s+/g, '_')}` : undefined
                const joins = linked(sp.id)
                const joinsId = joins ? `${endId}-l-${sp.key.replace(/\s+/g, '_')}` : undefined
                const desc = [about_, joinsId].filter(Boolean).join(' ') || undefined
                return (
                  <li key={sp.key} className={cls} style={vars} data-outline={sp.outline} data-token={token || undefined} data-sc={fill.data} data-drop={sp.key} data-drop-ok={dropOk ? 'true' : undefined} {...about.on(info?.quiet ? null : info)} aria-hidden={ch.length === 0 && !tells && !why ? true : undefined}>
                    <span className={styles.shape} />
                    <Marks at={sp.key} />
                    {toImageRef(sp.image) && <SpaceArt image={sp.image} />}
                    {showLabels && !showNames && !isPoint(sp) && written(sp) && !DEFAULT_LABEL.test(written(sp)!) && <span className={styles.spaceLabel} aria-hidden="true"><RichText text={written(sp)!} /></span>}
                    {/* What the space holds in play, as on a piece: the seat of the player it names, and its numbers. */}
                    {held.ownerId !== null && <span className={styles.ownerMark} aria-hidden="true">{(players.find(p => p.id === held.ownerId)?.seat ?? 0) + 1}</span>}
                    {held.chip !== null && <span className={styles.stateMark} aria-hidden="true">{held.chip}</span>}
                    <PlacePieces cards={sp.cards} count={sp.count} backLabel={sp.backLabel} token={token} live={live} taps={multi ? tapOf : undefined} onTap={onPick} onSee={multi ? undefined : el => openPanel(sp.key, el)} seeLabel={n => `See the ${n} pieces on ${spoken(sp.label) || sp.id}`}>
                      <CellMarks target={target} selected={selected} empty={sp.cards.length === 0} dropOk={dropOk} />
                    </PlacePieces>
                    {multi
                      ? <button type="button" className={styles.hit} aria-expanded={openKey === sp.key} aria-describedby={desc} aria-label={`${name}, open to choose between ${ch.length} things${selected ? ', one is selected' : ''}`} title={name} onClick={e => openPanel(sp.key, e.currentTarget)} />
                      : why
                        ? <button type="button" className={styles.hit} data-why="true" aria-describedby={desc} title={name} aria-label={`${name}, cannot be chosen now`} onClick={why} />
                        : target === null
                        ? tells && <span className="sr-only">{name}{joins && `. ${joins}`}</span>
                        : <button type="button" className={styles.hit} data-target={target} {...drag} aria-pressed={selected} aria-describedby={desc} title={name} aria-label={`${name}${note(target)}${dragHint}`} onClick={() => onPick(target)} />}
                    {joins && <span id={joinsId} hidden>{joins}</span>}
                    {info && <>{!info.quiet && <InfoMark />}<DetailText id={about_ ?? ''} item={info} /></>}
                    {/* The reason just asked of this space or a piece on it, where it was asked. */}
                    {table.said && (table.said.id === sp.key || sp.cards.some(c => c.id === table.said!.id)) && <span className={styles.why} data-below={sp.y < 50 || undefined} aria-hidden="true">{table.said.text}</span>}
                  </li>
                )
              }
              const g = item.geo
              const l = g.link
              const cards = l.cards
              const ch = choicesAt(l.key, cards, selectable, selectedIds)
              const multi = l.key !== null && ch.length > 1
              const target = ch.length === 1 ? ch[0] : null
              const selected = multi ? anySelected(l.key, cards, selectedIds) : picked(target)
              const name = `${linkName(l)}, ${contents(cards, l.count)}`
              // A link that is held (an owner, a count) is said aloud even when empty and not choosable; links that merely have values at rest are not.
              const lv = linkValues(l, players)
              const held = lv.owner !== null || lv.chip !== null
              const vars = {
                '--x': g.mx, '--y': g.my, '--len': g.len, '--ang': `${g.angle}deg`,
                '--gap': PARALLEL_GAP, '--up': `${uprightAngle(g.angle)}deg`,
              } as CSSProperties
              const linkDrop = l.key !== null && table.dragging !== null && table.dropTargets.has(l.key)
              const cls = [styles.place, g.parallel ? styles.placeParallel : '', ch.length > 0 || linkDrop ? styles.placeTarget : '', selected ? styles.placeSelected : ''].join(' ')
              return (
                <li key={l.key ?? l.id} className={cls} style={vars} data-kind={l.kind === 'side' ? 'side' : undefined} data-drop={l.key ?? undefined} data-drop-ok={linkDrop ? 'true' : undefined} aria-hidden={ch.length === 0 && cards.length === 0 && !l.count && !held ? true : undefined}>
                  <PlacePieces cards={cards} count={l.count} backLabel={l.backLabel} taps={multi ? tapOf : undefined} onTap={onPick} onSee={multi || l.key === null ? undefined : el => l.key !== null && openPanel(l.key, el)} seeLabel={n => `See the ${n} pieces on ${linkName(l)}`}>
                    <CellMarks target={target} selected={selected} empty={cards.length === 0} dropOk={linkDrop} />
                  </PlacePieces>
                  {showLabels && l.label && <span className={styles.placeLabel} aria-hidden="true"><RichText text={l.label} /></span>}
                  {multi
                    ? <button type="button" className={styles.linkHit} aria-expanded={openKey === l.key} aria-label={`${name}, open to choose between ${ch.length} things`} onClick={e => l.key !== null && openPanel(l.key, e.currentTarget)} />
                    : target === null
                      ? (cards.length > 0 || !!l.count || held) && <span className="sr-only">{name}</span>
                      : <button type="button" className={styles.linkHit} data-target={target} aria-pressed={selected} aria-label={`${name}${note(target)}`} onClick={() => onPick(target)} />}
                </li>
              )
            })}
            {unplaced.map(g => (
              <li key={`text|${g.link.id}|${g.link.from}`} className="sr-only">{`${linkName(g.link)}, ${contents(g.link.cards)}`}</li>
            ))}
          </ul>
          {/* Names sit in a layer of their own above every space, so a neighbour never covers one; they wrap and stay inside the picture. */}
          {showNames && (
            <ul className={styles.tags} aria-hidden="true">
              {board.spaces.filter(sp => written(sp) && !isPoint(sp)).map(sp => (
                <li key={sp.key} className={styles.tag} data-above={labelAt === 'above' || (labelAt === 'below' && sp.y + sp.h / 2 > 86) ? 'true' : undefined} data-center={labelAt === 'center' || undefined} style={{ '--x': sp.x, '--y': sp.y, '--h': sp.h, '--n': Math.min(spoken(written(sp)!).length, 40) } as CSSProperties}><RichText text={written(sp)!} /></li>
              ))}
            </ul>
          )}
          </div>
        </div>
        </div>
      </div>
      <span ref={endRef} id={endId} tabIndex={-1} className={styles.boardEnd}><span className="sr-only">End of {board.label}</span></span>
      {open && <StackPanel title={open.title} placeKey={open.placeKey} cards={open.cards} onClose={closePanel} />}
    </section>
  )
}
