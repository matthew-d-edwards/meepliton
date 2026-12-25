// Pieces scale to the room their place has. Pure arithmetic, and the one function that applies it to a box.

/** The tallest a piece is drawn, however much room there is. */
export const TALLEST = 250
/** The smallest: below this the place scrolls instead. */
export const SMALLEST = 36
/** A fanned piece is never covered by more than this share of its width. */
const COVER = 0.5

export interface PieceFit { /** Height of a piece, px. */ size: number; /** How far each fanned piece slides under the one before, px. */ overlap: number }

/**
 * The biggest pieces that fit. `w` and `h` are the widest and tallest piece when drawn `probe` px tall, `n` how many
 * there are, `room` the space for them, `gap` the space between two. A `row` may wrap onto up to three lines; a `fan`
 * stays on one line and overlaps before it shrinks; anything else is one line.
 */
export function fitPieces(layout: string, n: number, w: number, h: number, probe: number, room: { w: number; h: number }, gap: number): PieceFit {
  if (n === 0 || w <= 0 || h <= 0) return { size: probe, overlap: 0 }
  const most = Math.min(room.h, TALLEST) / h
  let scale = 0
  let overlap = 0
  if (layout === 'fan') {
    scale = most
    const over = scale * w * n + gap * (n - 1) - room.w
    if (over > 0 && n > 1) {
      overlap = over / (n - 1)
      if (overlap - gap > COVER * scale * w) {
        scale = Math.min(most, room.w / (w * (1 + (1 - COVER) * (n - 1))))
        overlap = COVER * scale * w + gap
      }
    }
  } else {
    for (let lines = 1; lines <= (layout === 'row' ? 3 : 1); lines++) {
      const across = Math.ceil(n / lines)
      scale = Math.max(scale, Math.min(most, (room.h - gap * (lines - 1)) / (h * lines), (room.w - gap * (across - 1)) / (w * across)))
    }
  }
  return { size: Math.max(SMALLEST, Math.floor(scale * probe)), overlap: Math.round(overlap) }
}

const PROBE = 100
/** The height pieces may take on a phone, where width is what runs out. */
const PHONE_TALL = 130

/** Sizes the pieces of the one place inside `box` to the box. A box holding several places (a seat) keeps its own small size. */
export function applyFit(box: HTMLElement): void {
  // A piece still travelling to its place is drawn far from it: measured where it will stand, not where it is (the
  // stylesheet holds its movement while this flag is up).
  box.dataset.measuring = ''
  try { fitBox(box) } finally { delete box.dataset.measuring }
}

function fitBox(box: HTMLElement): void {
  const places = box.querySelectorAll<HTMLElement>('[data-pieces]')
  if (places.length !== 1) { box.style.removeProperty('--piece-art'); box.style.removeProperty('--piece-base'); return }
  const el = places[0]
  const set = (px: number) => { box.style.setProperty('--piece-art', `${px}px`); box.style.setProperty('--piece-base', `${px}px`) }
  set(PROBE)
  el.style.setProperty('--fan-overlap', '0px')
  // Measured on one line: a probe row that wrapped would count its other lines as frame.
  el.style.flexWrap = 'nowrap'
  const kids = (Array.from(el.children) as HTMLElement[]).filter(k => k.offsetWidth > 0 && getComputedStyle(k).position !== 'absolute')
  const inner = box.firstElementChild
  if (kids.length === 0 || !(inner instanceof HTMLElement)) return
  const w = Math.max(...kids.map(k => k.offsetWidth))
  const h = Math.max(...kids.map(k => k.offsetHeight))
  const cs = getComputedStyle(el)
  const frame = getComputedStyle(inner)
  const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(frame.paddingLeft) + parseFloat(frame.paddingRight)
  const gap = parseFloat(cs.columnGap) || 0
  // What stands around the pieces (a heading, a tray's edge, padding) keeps its size whatever theirs. Probe pieces may be
  // taller than the box, so the place is measured uncapped (the stylesheet, while measuring). Its layout height, not its
  // scroll height: things hung off a piece (a detail, a mark) are not part of the frame.
  // A place drawn on a mat has the mat's own room; any other has the box, less what stands around the pieces.
  const mat = el.closest<HTMLElement>('[data-room]')
  // On a phone a box grows with what is in it, so only its width bounds the pieces.
  const flow = box.closest('[data-layout="phone"]') !== null
  const room = flow
    ? { w: (mat ? mat.clientWidth * 0.84 : box.clientWidth - 8) - pad, h: PHONE_TALL }
    : mat
    // A mat's picture has an edge of its own (a tray's rim): the pieces keep inside it, and inside what of the mat shows.
    ? { w: mat.clientWidth * 0.84 - pad, h: Math.min(mat.clientHeight, box.clientHeight - 36) * 0.8 - (el.offsetHeight - h) }
    : { w: box.clientWidth - pad - 8, h: box.clientHeight - (inner.offsetHeight - h) - 2 }
  el.style.removeProperty('flex-wrap')
  // A phone has no width to fan in: a fan wraps like a row there (styles.module.css), so no face is covered.
  const layout = flow && el.dataset.pieces === 'fan' ? 'row' : el.dataset.pieces ?? ''
  const fit = fitPieces(layout, kids.length, w, h, PROBE, room, gap)
  set(fit.size)
  el.style.setProperty('--fan-overlap', `${fit.overlap}px`)
}
