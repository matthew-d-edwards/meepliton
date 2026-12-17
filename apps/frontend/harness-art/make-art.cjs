// Draws the ORIGINAL test art for the art-led renderer harness (SVG rendered to PNG with Chromium).
// node make-art.cjs <outDir>
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const out = process.argv[2]
fs.mkdirSync(out, { recursive: true })
const towns = JSON.parse(fs.readFileSync(path.join(__dirname, 'towns.json'), 'utf8'))

const noise = (id, freq, seed, alpha = 0.35) => `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="4" seed="${seed}"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${alpha} 0"/></filter>`

// ── Deck: 13 x 4, cells 200 x 280 ────────────────────────────────────────────
const SUITS = [
  { name: 'sun', a: '#f7c948', b: '#e0602a', ink: '#5a1d0a' },
  { name: 'moon', a: '#27388f', b: '#5b7be0', ink: '#101a4d' },
  { name: 'leaf', a: '#1f7048', b: '#86d68f', ink: '#0b3a22' },
  { name: 'wave', a: '#0e6a86', b: '#52cdd0', ink: '#06384a' },
]
function glyph(s, x, y, r, fill, stroke) {
  const st = `fill="${fill}" stroke="${stroke}" stroke-width="${r * 0.09}" stroke-linejoin="round"`
  if (s === 0) { // sun: disc with rays
    let rays = ''
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; rays += `<line x1="${x + Math.cos(a) * r * 0.7}" y1="${y + Math.sin(a) * r * 0.7}" x2="${x + Math.cos(a) * r * 1.05}" y2="${y + Math.sin(a) * r * 1.05}" stroke="${stroke}" stroke-width="${r * 0.13}" stroke-linecap="round"/>` }
    return `${rays}<circle cx="${x}" cy="${y}" r="${r * 0.55}" ${st}/>`
  }
  if (s === 1) return `<path d="M ${x + r * 0.2} ${y - r} A ${r} ${r} 0 1 0 ${x + r * 0.2} ${y + r} A ${r * 0.8} ${r * 0.8} 0 1 0 ${x + r * 0.2} ${y - r} Z" ${st}/>`
  if (s === 2) return `<path d="M ${x} ${y + r} C ${x - r * 1.1} ${y} ${x - r * 0.5} ${y - r} ${x} ${y - r} C ${x + r * 0.5} ${y - r} ${x + r * 1.1} ${y} ${x} ${y + r} Z" ${st}/><line x1="${x}" y1="${y + r}" x2="${x}" y2="${y - r * 0.5}" stroke="${stroke}" stroke-width="${r * 0.09}"/>`
  return `<path d="M ${x - r} ${y} q ${r * 0.5} ${-r * 0.7} ${r} 0 t ${r} 0 M ${x - r} ${y + r * 0.45} q ${r * 0.5} ${-r * 0.7} ${r} 0 t ${r} 0 M ${x - r} ${y - r * 0.45} q ${r * 0.5} ${-r * 0.7} ${r} 0 t ${r} 0" fill="none" stroke="${fill}" stroke-width="${r * 0.28}" stroke-linecap="round"/><path d="M ${x - r} ${y} q ${r * 0.5} ${-r * 0.7} ${r} 0 t ${r} 0 M ${x - r} ${y + r * 0.45} q ${r * 0.5} ${-r * 0.7} ${r} 0 t ${r} 0 M ${x - r} ${y - r * 0.45} q ${r * 0.5} ${-r * 0.7} ${r} 0 t ${r} 0" fill="none" stroke="${stroke}" stroke-width="${r * 0.08}" stroke-linecap="round"/>`
}
const PIPS = {
  1: [[100, 150]],
  2: [[100, 95], [100, 205]],
  3: [[100, 90], [100, 150], [100, 210]],
  4: [[62, 100], [138, 100], [62, 200], [138, 200]],
  5: [[62, 100], [138, 100], [100, 150], [62, 200], [138, 200]],
  6: [[62, 95], [138, 95], [62, 150], [138, 150], [62, 205], [138, 205]],
  7: [[62, 95], [138, 95], [100, 122], [62, 150], [138, 150], [62, 205], [138, 205]],
  8: [[62, 95], [138, 95], [100, 122], [62, 150], [138, 150], [100, 178], [62, 205], [138, 205]],
  9: [[62, 90], [138, 90], [62, 130], [138, 130], [100, 150], [62, 170], [138, 170], [62, 210], [138, 210]],
  10: [[62, 90], [138, 90], [100, 110], [62, 130], [138, 130], [62, 170], [138, 170], [100, 190], [62, 210], [138, 210]],
}
function cardSvg(s, rank) {
  const su = SUITS[s]
  const L = rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : String(rank)
  let body
  if (rank <= 10) body = PIPS[rank].map(([x, y]) => glyph(s, x, y, rank === 1 ? 46 : rank <= 3 ? 22 : 17, '#fff8e6', su.ink)).join('')
  else {
    const crown = rank === 13 ? 'M52 128 L68 92 L100 120 L132 92 L148 128 Z' : rank === 12 ? 'M60 126 L80 96 L100 118 L120 96 L140 126 Z' : 'M70 126 L100 98 L130 126 Z'
    body = `<circle cx="100" cy="150" r="52" fill="#fff8e6" stroke="${su.ink}" stroke-width="4"/><path d="${crown}" fill="${su.a}" stroke="${su.ink}" stroke-width="4" stroke-linejoin="round"/>${glyph(s, 100, 168, 26, su.b, su.ink)}`
  }
  const corner = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><text x="0" y="0" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="800" font-size="34" fill="#fff8e6" stroke="${su.ink}" stroke-width="4" paint-order="stroke">${L}</text>${glyph(s, 0, 20, 11, '#fff8e6', su.ink)}</g>`
  return `<g><rect x="0" y="0" width="200" height="280" fill="url(#g${s})"/>
    <rect x="0" y="0" width="200" height="280" filter="url(#n)" opacity=".5"/>
    <rect x="9" y="9" width="182" height="262" rx="14" fill="none" stroke="#fff8e6" stroke-opacity=".85" stroke-width="3"/>
    ${body}${corner(30, 40, 0)}${corner(170, 240, 180)}</g>`
}
function deck() {
  const cells = []
  for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) cells.push(`<g transform="translate(${(r - 1) * 200} ${s * 280})">${cardSvg(s, r)}</g>`)
  const grads = SUITS.map((su, i) => `<linearGradient id="g${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${su.a}"/><stop offset="1" stop-color="${su.b}"/></linearGradient>`).join('')
  return { w: 2600, h: 1120, svg: `<defs>${grads}${noise('n', 0.9, 3, 0.3)}</defs>${cells.join('')}` }
}

// ── Tiles: 4 x 2, cells 240 x 240 ───────────────────────────────────────────
function tiles() {
  const roads = [
    'M120 0 L120 240',                       // straight
    'M120 240 C120 150 150 120 240 120',     // curve
    'M0 120 L240 120 M120 120 L120 240',     // T
    'M0 120 L240 120 M120 0 L120 240',       // cross
    'M120 0 C140 80 100 160 120 240',        // winding
    'M0 120 L110 120',                       // dead end
    'M240 120 C160 120 120 150 120 240',     // curve2
    '',                                      // meadow
  ]
  const cells = roads.map((d, i) => {
    const x = (i % 4) * 240, y = Math.floor(i / 4) * 240
    const trees = [[40, 44], [200, 60], [52, 196], [196, 200]].map(([tx, ty], k) => (i + k) % 3 === 0 ? '' : `<circle cx="${tx}" cy="${ty}" r="15" fill="#2f7a3c" stroke="#16461f" stroke-width="3"/><circle cx="${tx - 4}" cy="${ty - 5}" r="6" fill="#58ad5f"/>`).join('')
    return `<g transform="translate(${x} ${y})"><rect width="240" height="240" fill="url(#meadow)"/><rect width="240" height="240" filter="url(#n2)" opacity=".6"/>${trees}
      ${d ? `<path d="${d}" fill="none" stroke="#7a5a2c" stroke-width="44" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#e5c98a" stroke-width="34" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#f7e6b8" stroke-width="3" stroke-dasharray="10 12" stroke-linecap="round"/>` : `<ellipse cx="120" cy="120" rx="46" ry="30" fill="#6fb7d8" stroke="#2b6f93" stroke-width="5"/>`}
      <path d="M24 28 L24 8 L48 16 L24 24" fill="#d8362b" stroke="#6b0f0a" stroke-width="2.5" stroke-linejoin="round"/><line x1="24" y1="8" x2="24" y2="48" stroke="#4a3418" stroke-width="3.5"/>
      <rect x="1.5" y="1.5" width="237" height="237" fill="none" stroke="#16461f" stroke-opacity=".6" stroke-width="3"/></g>`
  })
  return { w: 960, h: 480, svg: `<defs><linearGradient id="meadow" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9bd16e"/><stop offset="1" stop-color="#5faa4e"/></linearGradient>${noise('n2', 0.05, 8, 0.5)}</defs>${cells.join('')}` }
}

// ── Icons: 8 x 1, 128 px cells, margin 4, gap 8 ──────────────────────────────
function icons() {
  const M = 4, G = 8, S = 128
  const draw = [
    `<circle cx="64" cy="64" r="50" fill="#f2c230" stroke="#7a5600" stroke-width="7"/><circle cx="64" cy="64" r="33" fill="none" stroke="#b98a0a" stroke-width="6"/><path d="M64 44 V84 M52 54 Q64 44 76 54 M52 74 Q64 84 76 74" stroke="#7a5600" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    `<rect x="18" y="40" width="92" height="48" rx="24" fill="#a9733a" stroke="#4c2e10" stroke-width="7"/><ellipse cx="104" cy="64" rx="12" ry="22" fill="#d9a666" stroke="#4c2e10" stroke-width="6"/><circle cx="104" cy="64" r="6" fill="none" stroke="#4c2e10" stroke-width="4"/>`,
    `<path d="M20 98 L48 36 L72 60 L88 30 L112 98 Z" fill="#7d8aa0" stroke="#2e3646" stroke-width="7" stroke-linejoin="round"/><path d="M48 36 L56 70 L40 98 M88 30 L82 72" stroke="#c6d0e0" stroke-width="5" fill="none"/>`,
    `<path d="M64 108 C14 74 20 30 44 30 C56 30 62 38 64 46 C66 38 72 30 84 30 C108 30 114 74 64 108 Z" fill="#e0344e" stroke="#6b0d1e" stroke-width="7" stroke-linejoin="round"/><path d="M38 48 Q44 40 52 42" stroke="#ff9fb0" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    `<path d="M64 14 L78 48 L114 50 L86 72 L96 108 L64 88 L32 108 L42 72 L14 50 L50 48 Z" fill="#ffd95a" stroke="#8a5d00" stroke-width="7" stroke-linejoin="round"/>`,
    `<path d="M100 14 L112 26 L58 80 L46 68 Z" fill="#cfd8e6" stroke="#2e3646" stroke-width="6" stroke-linejoin="round"/><path d="M40 62 L66 88 M30 96 L52 74" stroke="#6b3d12" stroke-width="12" stroke-linecap="round"/><circle cx="26" cy="102" r="7" fill="#f2c230" stroke="#7a5600" stroke-width="4"/>`,
    `<path d="M64 112 C14 80 30 24 112 18 C112 80 90 100 64 112 Z" fill="#4cae5b" stroke="#17501f" stroke-width="7" stroke-linejoin="round"/><path d="M64 112 C70 80 84 56 104 34" stroke="#17501f" stroke-width="6" fill="none"/>`,
    `<path d="M64 12 C64 12 22 58 22 82 A42 42 0 0 0 106 82 C106 58 64 12 64 12 Z" fill="#46a9e6" stroke="#0f4d78" stroke-width="7" stroke-linejoin="round"/><path d="M42 84 Q44 100 58 104" stroke="#bfe6ff" stroke-width="6" fill="none" stroke-linecap="round"/>`,
  ]
  const w = 2 * M + 7 * G + 8 * S
  const cells = draw.map((d, i) => `<g transform="translate(${M + i * (S + G)} ${M})">${d}</g>`).join('')
  return { w, h: S + 2 * M, svg: `<rect width="${w}" height="${S + 2 * M}" fill="none"/>${cells}` }
}

// ── Painted board 1600 x 1000 ────────────────────────────────────────────────
function board() {
  const W = 1600, H = 1000
  const P = (t) => [t.x * W / 100, t.y * H / 100]
  const by = Object.fromEntries(towns.towns.map(t => [t.id, t]))
  const roads = towns.roads.map(([a, b]) => { const [x1, y1] = P(by[a]); const [x2, y2] = P(by[b]); const mx = (x1 + x2) / 2 + (y2 - y1) * 0.08, my = (y1 + y2) / 2 - (x2 - x1) * 0.08
    return `<path d="M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}" fill="none" stroke="#5c3d1c" stroke-width="22" stroke-linecap="round"/><path d="M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}" fill="none" stroke="#e8cf92" stroke-width="14" stroke-linecap="round"/>` }).join('')
  const sites = towns.towns.map(t => { const [x, y] = P(t); return `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="26" rx="46" ry="12" fill="#000" opacity=".25"/><path d="M-36 20 L-36 -6 L0 -34 L36 -6 L36 20 Z" fill="#c9a36a" stroke="#4a2f12" stroke-width="6" stroke-linejoin="round"/><path d="M-44 -4 L0 -44 L44 -4 Z" fill="#b5442f" stroke="#4a2f12" stroke-width="6" stroke-linejoin="round"/><rect x="-9" y="2" width="18" height="18" fill="#4a2f12"/></g>` }).join('')
  const trees = Array.from({ length: 70 }, (_, i) => { const x = 140 + ((i * 97) % 1320), y = 120 + ((i * 53 + (i % 7) * 40) % 760); return `<g transform="translate(${x} ${y})"><path d="M0 -26 L16 6 L-16 6 Z" fill="#2c6d3b" stroke="#12381c" stroke-width="3"/><path d="M0 -12 L20 22 L-20 22 Z" fill="#3a8a4a" stroke="#12381c" stroke-width="3"/></g>` }).join('')
  return { w: W, h: H, svg: `<defs><linearGradient id="sea" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a79a8"/><stop offset="1" stop-color="#174f78"/></linearGradient><radialGradient id="land" cx=".5" cy=".5" r=".65"><stop offset="0" stop-color="#9ccf6a"/><stop offset=".7" stop-color="#6aa650"/><stop offset="1" stop-color="#d9c48a"/></radialGradient>${noise('n3', 0.012, 4, 0.55)}${noise('n4', 0.3, 2, 0.25)}<filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="9"/><feDisplacementMap in="SourceGraphic" scale="46"/></filter></defs>
    <rect width="${W}" height="${H}" fill="url(#sea)"/><rect width="${W}" height="${H}" filter="url(#n3)"/>
    <g filter="url(#rough)"><ellipse cx="800" cy="520" rx="720" ry="400" fill="#e6d49a"/><ellipse cx="800" cy="510" rx="690" ry="372" fill="url(#land)"/></g>
    <rect width="${W}" height="${H}" filter="url(#n4)" opacity=".6"/>${trees}${roads}${sites}
    <rect x="6" y="6" width="${W - 12}" height="${H - 12}" fill="none" stroke="#3b2a12" stroke-width="12"/><rect x="18" y="18" width="${W - 36}" height="${H - 36}" fill="none" stroke="#d7b46a" stroke-width="3"/>` }
}

function back() {
  let lat = ''
  for (let i = -6; i < 14; i++) lat += `<path d="M${i * 28} 0 L${i * 28 + 280} 280 M${i * 28 + 280} 0 L${i * 28} 280" stroke="#e8c96b" stroke-opacity=".55" stroke-width="3"/>`
  return { w: 200, h: 280, svg: `<defs><linearGradient id="bk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d1f3a"/><stop offset="1" stop-color="#3b0d2a"/></linearGradient></defs><rect width="200" height="280" fill="url(#bk)"/>${lat}<rect x="12" y="12" width="176" height="256" rx="12" fill="none" stroke="#f0d88a" stroke-width="4"/><circle cx="100" cy="140" r="46" fill="#3b0d2a" stroke="#f0d88a" stroke-width="5"/><path d="M100 100 L112 132 L146 134 L119 154 L129 186 L100 168 L71 186 L81 154 L54 134 L88 132 Z" fill="#f0d88a" stroke="#7d5a10" stroke-width="3" stroke-linejoin="round"/>` }
}

function mat() {
  const slots = Array.from({ length: 5 }, (_, i) => `<rect x="${60 + i * 224}" y="80" width="190" height="260" rx="16" fill="#000" fill-opacity=".16" stroke="#f0d88a" stroke-opacity=".7" stroke-width="3" stroke-dasharray="10 8"/>`).join('')
  return { w: 1200, h: 420, svg: `<defs><linearGradient id="felt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2e7d52"/><stop offset="1" stop-color="#175336"/></linearGradient>${noise('n5', 0.8, 5, 0.35)}</defs><rect width="1200" height="420" fill="url(#felt)"/><rect width="1200" height="420" filter="url(#n5)"/><rect x="14" y="14" width="1172" height="392" rx="22" fill="none" stroke="#f0d88a" stroke-width="5"/><rect x="28" y="28" width="1144" height="364" rx="16" fill="none" stroke="#f0d88a" stroke-opacity=".5" stroke-width="2"/>${slots}` }
}

// A busy table picture: planks with knots. Deliberately hard to read text on.
function table() {
  const W = 1600, H = 1000
  let planks = ''
  for (let i = 0; i < 12; i++) planks += `<rect x="0" y="${i * 84}" width="${W}" height="84" fill="${i % 2 ? '#8b5a2b' : '#c58a4a'}" stroke="#3b230d" stroke-width="5"/>`
  const knots = Array.from({ length: 30 }, (_, i) => `<ellipse cx="${(i * 211) % W}" cy="${(i * 137) % H}" rx="${22 + (i % 5) * 6}" ry="${10 + (i % 3) * 4}" fill="#4a2a0c" stroke="#e0b070" stroke-width="3"/>`).join('')
  return { w: W, h: H, svg: `<defs>${noise('n6', 0.02, 11, 0.6)}</defs>${planks}${knots}<rect width="${W}" height="${H}" filter="url(#n6)"/>` }
}

const files = { deck: deck(), tiles: tiles(), icons: icons(), board: board(), back: back(), mat: mat(), table: table() }
;(async () => {
  const b = await chromium.launch()
  for (const [name, a] of Object.entries(files)) {
    const p = await b.newPage({ viewport: { width: a.w, height: a.h } })
    await p.setContent(`<html><body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="${a.w}" height="${a.h}" viewBox="0 0 ${a.w} ${a.h}">${a.svg}</svg></body></html>`)
    await p.screenshot({ path: path.join(out, `${name}.png`), omitBackground: true, clip: { x: 0, y: 0, width: a.w, height: a.h } })
    await p.close()
    console.log(name, a.w, a.h)
  }
  await b.close()
})()
