// Colours picked from a picture ("match my art"). Everything comes back as `#rrggbb` and is checked for contrast by the caller.
import { contrastRatio, readableOn } from '../../../../games/custom/theme'
import type { ThemeDef } from '../../../../engine/types'

const hex = (r: number, g: number, b: number): string =>
  `#${[r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const lum = (c: [number, number, number]): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

function hsl(c: [number, number, number]): [number, number, number] {
  const [r, g, b] = c.map(v => v / 255)
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
  const l = (mx + mn) / 2
  const d = mx - mn
  if (d === 0) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [(h * 60 + 360) % 360, s, l]
}

/** Pure part: from pixels to a theme. Exported so it can be tried without a picture. */
export function themeFromPixels(px: [number, number, number][]): ThemeDef {
  if (px.length === 0) return {}
  const sorted = [...px].sort((a, b) => lum(a) - lum(b))
  const avg = (list: [number, number, number][]): [number, number, number] => {
    const s = list.reduce((t, c) => [t[0] + c[0], t[1] + c[1], t[2] + c[2]], [0, 0, 0])
    return [s[0] / list.length, s[1] / list.length, s[2] / list.length]
  }
  const q = Math.max(1, Math.floor(sorted.length / 4))
  const dark = avg(sorted.slice(0, q))
  const light = avg(sorted.slice(-q))
  // Accent: the most common strong colour (by hue bucket).
  const buckets = new Map<number, [number, number, number][]>()
  for (const c of px) {
    const [h, s, l] = hsl(c)
    if (s < 0.4 || l < 0.3 || l > 0.75) continue
    const k = Math.round(h / 30)
    const arr = buckets.get(k)
    if (arr) arr.push(c); else buckets.set(k, [c])
  }
  let best: [number, number, number][] = []
  for (const arr of buckets.values()) if (arr.length > best.length) best = arr
  const accent = best.length > 0 ? avg(best) : ([240, 192, 64] as [number, number, number])
  const bg = mix(dark, [0, 0, 0], 0.35)
  const surface = mix(bg, [255, 255, 255], 0.12)
  const face = mix(light, [255, 255, 255], 0.65)
  const back = mix(accent, [0, 0, 0], 0.45)
  const bgHex = hex(...bg), surfaceHex = hex(...surface), faceHex = hex(...face)
  return {
    background: bgHex, surface: surfaceHex, text: readableOn(surfaceHex), accent: hex(...accent),
    cardFace: faceHex, cardText: readableOn(faceHex), cardBack: hex(...back),
  }
}

/** Read an image's colours in the browser (same-origin pictures only). */
export function sampleImage(url: string): Promise<ThemeDef> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, 48 / Math.max(img.naturalWidth, img.naturalHeight))
      const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale))
      const c = document.createElement('canvas'); c.width = w; c.height = h
      const g = c.getContext('2d')
      if (!g) { reject(new Error('no canvas')); return }
      g.drawImage(img, 0, 0, w, h)
      const data = g.getImageData(0, 0, w, h).data
      const px: [number, number, number][] = []
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) px.push([data[i], data[i + 1], data[i + 2]])
      resolve(themeFromPixels(px))
    }
    img.onerror = () => reject(new Error('The picture could not be read.'))
    img.src = url
  })
}

export interface ContrastNote { id: string; text: string; fix?: Partial<ThemeDef> }

/** Plain-words warnings for colours that are hard to read, each with a way to fix it. */
export function contrastNotes(t: ThemeDef): ContrastNote[] {
  const out: ContrastNote[] = []
  const pair = (fg: string | undefined, bg: string | undefined, min: number, what: string, key: keyof ThemeDef, fixTo: (bgc: string) => string): void => {
    if (!fg || !bg) return
    const r = contrastRatio(fg, bg)
    if (r < min) out.push({ id: `${key}-${bg}`, text: `${what} is hard to read: its colour is too close to the colour behind it (${r.toFixed(1)} to 1; it should be at least ${min} to 1).`, fix: { [key]: fixTo(bg) } })
  }
  pair(t.text, t.background, 4.5, 'The words on the table', 'text', readableOn)
  pair(t.text, t.surface, 4.5, 'The words on panels', 'text', readableOn)
  pair(t.cardText, t.cardFace, 4.5, 'The words on pieces', 'cardText', readableOn)
  pair(t.accent, t.background, 3, 'The highlight colour', 'accent', bg => (readableOn(bg) === '#ffffff' ? '#f0c040' : '#7a3b00'))
  return out
}
