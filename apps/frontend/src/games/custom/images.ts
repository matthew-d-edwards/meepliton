// Pictures in a view (section 19): one normaliser, geometry for sheet cells, a size cache and a preloader.
import { useEffect, useState } from 'react'
import type { CustomView, ImageCell, ImageRef } from '../../engine/types'
import { walk } from './targets'

/** Asset ids are GUIDs or short names: letters, digits, `_` and `-`. Anything else is never put in a URL. */
const ID = /^[A-Za-z0-9_-]{1,64}$/

/** URL of an uploaded asset. The id is encoded as well as checked, so it can never break out of a path or CSS url(). */
export function assetUrl(id: string): string {
  const v = versions.get(id)
  return `/api/assets/${encodeURIComponent(id)}${v ? `?v=${v}` : ''}`
}

/** Pictures replaced while the page is open: asked for again under a new address, so the old bytes are not shown. */
const versions = new Map<string, number>()

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

function cellOf(c: unknown): ImageCell | undefined {
  if (typeof c !== 'object' || c === null) return undefined
  const o = c as Record<string, unknown>
  if (!finite(o.col) || !finite(o.row) || !finite(o.cols) || !finite(o.rows)) return undefined
  const cols = Math.floor(o.cols), rows = Math.floor(o.rows), col = Math.floor(o.col), row = Math.floor(o.row)
  if (cols < 1 || rows < 1 || col < 0 || row < 0 || col >= cols || row >= rows) return undefined
  const out: ImageCell = { col, row, cols, rows, gap: finite(o.gap) && o.gap > 0 ? o.gap : 0, margin: finite(o.margin) && o.margin > 0 ? o.margin : 0 }
  // The whole sheet's pixel size, sent with a padded sheet so it can be placed before the image has loaded.
  if (finite(o.width) && finite(o.height) && o.width > 0 && o.height > 0) { out.width = o.width; out.height = o.height }
  return out
}

/**
 * The one place a picture from the server is read. Accepts a bare asset id (today's servers) or an `ImageRef`
 * and returns an `ImageRef` with a valid id, or null. A malformed cell is dropped (the whole image shows).
 */
export function toImageRef(v: ImageRef | string | null | undefined): ImageRef | null {
  if (v === null || v === undefined) return null
  if (typeof v === 'string') return ID.test(v) ? { id: v } : null
  if (typeof v !== 'object' || typeof v.id !== 'string' || !ID.test(v.id)) return null
  const cell = cellOf(v.cell)
  return cell ? { id: v.id, cell } : { id: v.id }
}

/** Identity of a picture for "did it change / did it fail" checks. */
export function refKey(r: ImageRef | null): string {
  if (!r) return ''
  const c = r.cell
  return c ? `${r.id}#${c.col},${c.row}/${c.cols}x${c.rows}/${c.gap}/${c.margin}` : r.id
}

// ── Sizes (natural pixels of a source image), learned when it loads ──────────

interface Size { w: number; h: number }
const sizes = new Map<string, Size>()
const listeners = new Set<() => void>()

export function recordSize(id: string, w: number, h: number): void {
  if (w <= 0 || h <= 0) return
  const old = sizes.get(id)
  if (old && old.w === w && old.h === h) return
  sizes.set(id, { w, h })
  listeners.forEach(l => l())
}

/** The bytes of a picture changed (the Workshop replaced it): forget what was learned and draw it again. */
export function refreshAsset(id: string): void {
  versions.set(id, Date.now())
  sizes.delete(id)
  requested.delete(id)
  listeners.forEach(l => l())
}

/** Natural size of an asset once it has loaded (or been preloaded), else null. Re-renders when it becomes known. */
export function useImageSize(id: string | null): Size | null {
  const [, tick] = useState(0)
  useEffect(() => {
    const l = () => tick(n => n + 1)
    listeners.add(l)
    return () => { listeners.delete(l) }
  }, [])
  return id ? sizes.get(id) ?? null : null
}

/** True when the cell can be placed without knowing the sheet's pixel size (no gap, no margin). */
export const needsSize = (c: ImageCell): boolean => c.gap > 0 || c.margin > 0

export interface CellBox {
  /** Percentages of the box that shows the cell: how big the whole sheet is, and where it sits. */
  widthPct: number; heightPct: number; leftPct: number; topPct: number
  /** Width / height of the cell itself, when the sheet's size is known. */
  ratio: number | null
}

/**
 * Where the sheet goes inside a box that shows exactly one cell: the sheet is drawn `widthPct` x `heightPct` of
 * the box, shifted by `leftPct`/`topPct`. All percentages, so it is crisp and exact at any size.
 * Null when gap or margin are set and the sheet's size is not yet known.
 */
export function cellBox(c: ImageCell, learned: Size | null): CellBox | null {
  const size: Size | null = c.width && c.height ? { w: c.width, h: c.height } : learned
  if (!needsSize(c)) {
    return { widthPct: c.cols * 100, heightPct: c.rows * 100, leftPct: -c.col * 100, topPct: -c.row * 100, ratio: size ? (size.w / c.cols) / (size.h / c.rows) : null }
  }
  if (!size) return null
  const cw = (size.w - 2 * c.margin - (c.cols - 1) * c.gap) / c.cols
  const ch = (size.h - 2 * c.margin - (c.rows - 1) * c.gap) / c.rows
  if (cw <= 0 || ch <= 0) return null
  const x = c.margin + c.col * (cw + c.gap)
  const y = c.margin + c.row * (ch + c.gap)
  return { widthPct: (size.w / cw) * 100, heightPct: (size.h / ch) * 100, leftPct: -(x / cw) * 100, topPct: -(y / ch) * 100, ratio: cw / ch }
}

/** Width / height of the picture a ref shows (the cell, or the whole image), when known. */
export function useImageRatio(ref: ImageRef | null): number | null {
  const size = useImageSize(ref?.id ?? null)
  if (!ref) return null
  if (!ref.cell) return size ? size.w / size.h : null
  return cellBox(ref.cell, size)?.ratio ?? null
}

// ── Preloading ───────────────────────────────────────────────────────────────

const requested = new Map<string, HTMLImageElement>()

/** Ask the browser for an asset once; its size is recorded when it arrives. Safe to call on every render. */
export function preload(id: string): void {
  if (requested.has(id) || typeof Image === 'undefined' || !ID.test(id)) return
  const img = new Image()
  img.decoding = 'async'
  img.onload = () => recordSize(id, img.naturalWidth, img.naturalHeight)
  img.onerror = () => { requested.delete(id) }
  requested.set(id, img)
  img.src = assetUrl(id)
}

/** Every distinct asset id a view draws, in the order it meets them. */
export function viewImageIds(view: CustomView): string[] {
  const out = new Set<string>()
  const add = (v: ImageRef | string | null | undefined) => { const r = toImageRef(v); if (r) out.add(r.id) }
  const s = view.style
  add(s.backgroundImage); add(s.cardBackImage)
  for (const b of Object.values(s.boards)) add(b.image)
  for (const z of Object.values(s.zones ?? {})) add(z.image)
  for (const i of Object.values(s.icons ?? {})) add(i)
  for (const v of view.globals) add(v.icon)
  for (const p of view.players) for (const v of p.vars) add(v.icon)
  const cards = (list: readonly import('../../engine/types').CardView[] | null) => {
    if (list) walk(list, c => { add(c.image); add(c.back); for (const p of c.parts ?? []) add(p.image) })
  }
  for (const z of view.zones) { add(z.back); cards(z.cards) }
  for (const b of view.boards) {
    for (const sp of b.spaces) { add(sp.image); cards(sp.cards) }
    for (const l of b.links) cards(l.cards)
  }
  return [...out]
}

/** Preload the pictures a view needs (each once) so a deck does not pop in card by card. */
export function usePreload(view: CustomView): void {
  const ids = viewImageIds(view)
  const key = ids.join('|')
  useEffect(() => { ids.forEach(preload) }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
}
