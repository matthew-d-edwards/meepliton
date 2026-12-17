// Hedgerows: one sheet of landscape tiles (each tile's art shows its real edges, so a turned tile reads correctly) with a
// tile back, and one sheet of warden tokens (six seat colours x four claims).
const path = require('path');
const { artDir, rng, render } = require('./lib.cjs');

const T = 256;
// Same order as the sheet `names` in hedgerows.json: cell n is TILES[n]; cell 16 is "back".
const TILES = [
  ['green', 'lane', 'hedge', 'lane', 'meadow', false],
  ['straightlane', 'lane', 'meadow', 'lane', 'meadow', false],
  ['lanebend', 'lane', 'lane', 'meadow', 'meadow', false],
  ['laneend', 'lane', 'meadow', 'meadow', 'meadow', false],
  ['lanefork', 'lane', 'lane', 'meadow', 'lane', false],
  ['crossroads', 'lane', 'lane', 'lane', 'lane', false],
  ['hedgeside', 'hedge', 'meadow', 'meadow', 'meadow', false],
  ['hedgecorner', 'hedge', 'hedge', 'meadow', 'meadow', false],
  ['hedgerows', 'hedge', 'meadow', 'hedge', 'meadow', false],
  ['paddock', 'hedge', 'hedge', 'hedge', 'meadow', false],
  ['hedgedlane', 'lane', 'hedge', 'lane', 'meadow', false],
  ['sunkenlane', 'lane', 'hedge', 'lane', 'hedge', false],
  ['cornerlane', 'lane', 'lane', 'hedge', 'hedge', false],
  ['stile', 'hedge', 'lane', 'meadow', 'meadow', false],
  ['dewpond', 'meadow', 'meadow', 'meadow', 'meadow', true],
  ['pondlane', 'lane', 'meadow', 'meadow', 'meadow', true],
];
const SEATS = { red: '#c8453b', blue: '#3a6fc4', green: '#3f9150', gold: '#e0a92b', dark: '#3b3b4a', plain: '#d8d2c0' };
const CLAIMS = ['', 'lane', 'hedge', 'pond'];

const defs = `<svg width="0" height="0" style="position:absolute"><defs>
  <linearGradient id="grass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b4da78"/><stop offset="1" stop-color="#8dc05a"/></linearGradient>
  <radialGradient id="bush" cx="0.38" cy="0.32" r="0.75"><stop offset="0" stop-color="#8fcf55"/><stop offset="0.6" stop-color="#4f9a3a"/><stop offset="1" stop-color="#2f6a2b"/></radialGradient>
  <radialGradient id="bush2" cx="0.38" cy="0.32" r="0.75"><stop offset="0" stop-color="#6fb94a"/><stop offset="0.6" stop-color="#3f8433"/><stop offset="1" stop-color="#26562a"/></radialGradient>
  <linearGradient id="sand" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ecd29b"/><stop offset="1" stop-color="#d7b47a"/></linearGradient>
  <radialGradient id="water" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="#a6dcee"/><stop offset="0.6" stop-color="#58a6cf"/><stop offset="1" stop-color="#2f78a8"/></radialGradient>
  <radialGradient id="disc" cx="0.4" cy="0.3" r="0.9"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#e8dcc0"/></radialGradient>
  <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="soft2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.5"/></filter>
  <filter id="mottle" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="3" seed="4"/><feColorMatrix type="matrix" values="0 0 0 0 0.2  0 0 0 0 0.35  0 0 0 0 0.1  0 0 0 0.9 -0.25"/></filter>
</defs></svg>`;

// A side's hedge: a band of overlapping bushes along the edge. `side` 0..3 = n, e, s, w; drawn by rotating a top-edge band.
function hedgeBand(side, r) {
  let g = `<rect x="-10" y="-10" width="${T + 20}" height="58" fill="#1f4a20" opacity="0.5" filter="url(#soft)" transform="translate(0 6)"/>`;
  g += `<rect x="0" y="0" width="${T}" height="38" fill="#2c6128"/>`;
  const bushes = [];
  for (let x = -6; x < T + 12; x += 15) bushes.push([x + r.range(-3, 3), r.range(14, 34), r.range(15, 22)]);
  bushes.sort((a, b) => a[1] - b[1]);
  for (const [x, y, rad] of bushes) {
    g += `<circle cx="${x.toFixed(1)}" cy="${(y + 4).toFixed(1)}" r="${rad.toFixed(1)}" fill="#1f4a20" opacity="0.35"/>`;
    g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(1)}" fill="url(#${r() > 0.5 ? 'bush' : 'bush2'})" stroke="#24521f" stroke-width="1"/>`;
    for (let k = 0; k < 3; k++) g += `<circle cx="${(x + r.range(-rad * 0.5, rad * 0.5)).toFixed(1)}" cy="${(y + r.range(-rad * 0.5, rad * 0.3)).toFixed(1)}" r="${r.range(1.5, 3).toFixed(1)}" fill="#a8e06a" opacity="0.55"/>`;
  }
  for (let k = 0; k < 7; k++) g += `<circle cx="${r.range(6, T - 6).toFixed(1)}" cy="${r.range(14, 36).toFixed(1)}" r="2.6" fill="#d8453a" stroke="#8c1f1a" stroke-width="0.6"/>`;
  const rot = [0, 90, 180, 270][side];
  return `<g transform="rotate(${rot} ${T / 2} ${T / 2})">${g}</g>`;
}

// A lane is drawn in two passes (all the dark edges, then all the sand) so that where lanes meet they join smoothly.
function lanePath(side, pass) {
  const rot = [0, 90, 180, 270][side], half = pass === 'edge' ? 29 : 25;
  const body = pass === 'edge'
    ? `<rect x="${T / 2 - half}" y="-2" width="${half * 2}" height="${T / 2 + 2 + half}" fill="#a97d48"/>`
    : `<rect x="${T / 2 - half}" y="-2" width="${half * 2}" height="${T / 2 + 2 + half}" fill="#e4c88f"/>` +
      `<path d="M${T / 2 - 9},0 V${T / 2}" stroke="#b78e56" stroke-width="3" opacity="0.7"/><path d="M${T / 2 + 9},0 V${T / 2}" stroke="#b78e56" stroke-width="3" opacity="0.7"/>`;
  return `<g transform="rotate(${rot} ${T / 2} ${T / 2})">${body}</g>`;
}

function tile([name, n, e, s, w, pond], seed) {
  const r = rng(seed);
  const edges = [n, e, s, w];
  let g = `<rect width="${T}" height="${T}" fill="url(#grass)"/>`;
  g += `<rect width="${T}" height="${T}" filter="url(#mottle)" opacity="0.55"/>`;
  for (let i = -2; i < 9; i++) g += `<path d="M${i * 40 - 40},${T} L${i * 40 + 40},0" stroke="#d6f0a0" stroke-width="14" opacity="0.13"/>`;
  for (let i = 0; i < 70; i++) {
    const x = r.range(6, T - 6), y = r.range(6, T - 6), h = r.range(4, 8);
    g += `<path d="M${x.toFixed(1)},${y.toFixed(1)} l-2,-${h.toFixed(1)} M${x.toFixed(1)},${y.toFixed(1)} l1,-${(h + 1).toFixed(1)} M${x.toFixed(1)},${y.toFixed(1)} l3,-${(h - 1).toFixed(1)}" stroke="#5f9a3a" stroke-width="1.3" stroke-linecap="round" opacity="0.6" fill="none"/>`;
  }
  for (let i = 0; i < 9; i++) {
    const x = r.range(30, T - 30), y = r.range(30, T - 30);
    g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="${r.pick(['#fff4c2', '#fbd1e0', '#ffffff', '#ffe08a'])}" opacity="0.95"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1" fill="#e0a92b"/>`;
  }
  const lanes = edges.map((k, i) => (k === 'lane' ? i : -1)).filter((i) => i >= 0);
  const pondY = pond && lanes.length ? 156 : 128;
  // lanes
  for (const side of lanes) g += lanePath(side, 'edge');
  if (lanes.length) g += `<circle cx="${T / 2}" cy="${T / 2}" r="29" fill="#a97d48"/>`;
  for (const side of lanes) g += lanePath(side, 'sand');
  if (lanes.length) {
    g += `<circle cx="${T / 2}" cy="${T / 2}" r="25" fill="#e4c88f"/>`;
    for (let i = 0; i < 14; i++) {
      const side = r.pick(lanes), t = r.range(0.1, 0.9), off = r.range(-18, 18);
      const px = [T / 2 + off, T - t * T / 2, T / 2 + off, t * T / 2][side], py = [t * T / 2, T / 2 + off, T - t * T / 2, T / 2 + off][side];
      g += `<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="${r.range(1.5, 3.2).toFixed(1)}" ry="${r.range(1.2, 2.4).toFixed(1)}" fill="${r.pick(['#a98458', '#f3e2bd', '#c9a56d'])}"/>`;
    }
  }
  if (lanes.length === 1) {
    // a field gate where the lane ends
    const rot = [0, 90, 180, 270][lanes[0]];
    g += `<g transform="rotate(${rot} ${T / 2} ${T / 2})"><rect x="${T / 2 - 30}" y="${T / 2 - 4}" width="60" height="9" rx="3" fill="#7b5430" stroke="#4d3219" stroke-width="1.4"/><rect x="${T / 2 - 30}" y="${T / 2 - 4}" width="60" height="3" fill="#a77a4a"/><rect x="${T / 2 - 32}" y="${T / 2 - 12}" width="7" height="25" rx="2" fill="#6a4624"/><rect x="${T / 2 + 25}" y="${T / 2 - 12}" width="7" height="25" rx="2" fill="#6a4624"/></g>`;
  }
  if (pond) {
    g += `<ellipse cx="${T / 2}" cy="${pondY + 5}" rx="70" ry="52" fill="#1f4a20" opacity="0.35" filter="url(#soft2)"/>`;
    g += `<ellipse cx="${T / 2}" cy="${pondY}" rx="68" ry="50" fill="#d6c58e" stroke="#8a7a45" stroke-width="1.5"/><ellipse cx="${T / 2}" cy="${pondY}" rx="62" ry="45" fill="url(#water)" stroke="#2c6a95" stroke-width="2"/>`;
    g += `<ellipse cx="${T / 2 - 10}" cy="${pondY + 2}" rx="40" ry="26" fill="none" stroke="#fff" stroke-width="1.5" opacity="0.4"/><ellipse cx="${T / 2 + 6}" cy="${pondY + 6}" rx="22" ry="13" fill="none" stroke="#fff" stroke-width="1.2" opacity="0.35"/>`;
    for (const [dx, dy, rad] of [[-24, -8, 11], [22, 14, 9], [-8, 20, 7]]) g += `<circle cx="${T / 2 + dx}" cy="${pondY + dy}" r="${rad}" fill="#5aa64a" stroke="#2f6a2b" stroke-width="1"/><path d="M${T / 2 + dx},${pondY + dy} L${T / 2 + dx + rad},${pondY + dy - 3}" stroke="#2f6a2b" stroke-width="1.5"/>`;
    g += `<circle cx="${T / 2 + 22}" cy="${pondY + 13}" r="3.4" fill="#f6b6cf" stroke="#c9739b" stroke-width="0.8"/>`;
    g += `<ellipse cx="${T / 2 - 26}" cy="${pondY - 20}" rx="14" ry="5" fill="#fff" opacity="0.5" transform="rotate(-18 ${T / 2 - 26} ${pondY - 20})"/>`;
    for (const [dx, dy] of [[-62, 14], [-58, 28], [60, -18], [66, -4], [48, 36]]) g += `<path d="M${T / 2 + dx},${pondY + dy} l-2,-16 M${T / 2 + dx},${pondY + dy} l3,-18 M${T / 2 + dx},${pondY + dy} l-6,-12" stroke="#4a7d34" stroke-width="1.8" stroke-linecap="round"/><ellipse cx="${T / 2 + dx + 3}" cy="${pondY + dy - 18}" rx="1.6" ry="4" fill="#8a5a2a"/>`;
  }
  // hedges go on top so their shadow falls on lanes and meadow
  edges.forEach((k, i) => { if (k === 'hedge') g += hedgeBand(i, rng(seed * 31 + i)); });
  g += `<rect x="1" y="1" width="${T - 2}" height="${T - 2}" fill="none" stroke="#2b3d1a" stroke-opacity="0.45" stroke-width="2"/><rect x="3" y="3" width="${T - 6}" height="${T - 6}" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="1"/>`;
  return g;
}

function tileBack() {
  let g = `<rect width="${T}" height="${T}" fill="#3e6b2f"/><rect width="${T}" height="${T}" filter="url(#mottle)" opacity="0.6"/>`;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) g += `<path d="M${x * 32 + 16},${y * 32 + 4} q10,12 0,24 q-10,-12 0,-24Z" fill="#6fa14b" opacity="${(x + y) % 2 ? 0.45 : 0.25}"/>`;
  g += `<circle cx="${T / 2}" cy="${T / 2}" r="64" fill="#2f5a25" stroke="#d9c07a" stroke-width="4"/><circle cx="${T / 2}" cy="${T / 2}" r="54" fill="none" stroke="#d9c07a" stroke-width="1.2" stroke-dasharray="3 5"/>`;
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; g += `<circle cx="${(T / 2 + Math.cos(a) * 28).toFixed(1)}" cy="${(T / 2 + Math.sin(a) * 28).toFixed(1)}" r="17" fill="url(#bush)" stroke="#24521f"/>`; }
  g += `<circle cx="${T / 2}" cy="${T / 2}" r="20" fill="url(#bush2)" stroke="#24521f"/>`;
  g += `<rect x="1" y="1" width="${T - 2}" height="${T - 2}" fill="none" stroke="#1d2f12" stroke-opacity="0.55" stroke-width="2"/>`;
  return g;
}

function claimEmblem(kind, cx, cy) {
  const inner = claimShape(kind);
  return inner && `<g transform="translate(${cx} ${cy}) scale(1.35)">${inner}</g>`;
}

function claimShape(kind) {
  const cx = 0, cy = 0;
  if (kind === 'lane') return `<g><circle r="12" fill="#e7cf9b" stroke="#7b5430" stroke-width="2"/><path d="M-3,9 L-1,-9 L1,-9 L3,9Z" fill="#b78e56"/><path d="M0,7 V4 M0,0 V-3" stroke="#fff" stroke-width="1.2"/></g>`;
  if (kind === 'hedge') return `<g><circle r="12" fill="#6fb94a" stroke="#24521f" stroke-width="2"/><circle cx="-4" cy="1" r="5" fill="#2f6a2b"/><circle cx="4" cy="1" r="5" fill="#2f6a2b"/><circle cx="0" cy="-3" r="5" fill="#4f9a3a"/><circle cx="-3" cy="-4" r="1.2" fill="#d8453a"/></g>`;
  if (kind === 'pond') return `<g><circle r="12" fill="#a6dcee" stroke="#2c6a95" stroke-width="2"/><path d="M0,-7 C5,0 6,2 6,4 A6,6 0 0 1 -6,4 C-6,2 -5,0 0,-7Z" fill="#3a86b5"/><ellipse cx="-2" cy="3" rx="1.4" ry="2.2" fill="#fff" opacity="0.7"/></g>`;
  return '';
}

function warden(color, claim) {
  const c = SEATS[color];
  const dark = color === 'plain' ? '#8f866c' : c;
  let g = `<ellipse cx="64" cy="112" rx="42" ry="9" fill="#000" opacity="0.28" filter="url(#soft2)"/>`;
  g += `<circle cx="64" cy="60" r="56" fill="${c}" stroke="#2b2b2b" stroke-opacity="0.55" stroke-width="2"/><circle cx="64" cy="60" r="56" fill="url(#disc)" opacity="0.18"/>`;
  g += `<circle cx="64" cy="60" r="47" fill="url(#disc)" stroke="${dark}" stroke-width="2.5"/>`;
  g += `<clipPath id="wc-${color}-${claim || 'none'}"><circle cx="64" cy="60" r="46"/></clipPath><g clip-path="url(#wc-${color}-${claim || 'none'})">`;
  g += `<path d="M24,110 C26,84 44,76 64,76 C84,76 102,84 104,110Z" fill="${c}" stroke="#2b2b2b" stroke-opacity="0.5" stroke-width="1.4"/><path d="M52,77 L64,92 L76,77" fill="none" stroke="#fff6dc" stroke-width="3" stroke-linejoin="round"/>`;
  g += `<rect x="58" y="66" width="12" height="12" rx="4" fill="#d8aa7c"/><circle cx="64" cy="56" r="15" fill="#f2cfa6" stroke="#b98a5f" stroke-width="1.2"/>`;
  g += `<circle cx="58.5" cy="57" r="1.9" fill="#2b2118"/><circle cx="69.5" cy="57" r="1.9" fill="#2b2118"/><path d="M59,63 Q64,67 69,63" stroke="#8a4a3a" stroke-width="1.5" fill="none" stroke-linecap="round"/>`;
  g += `<ellipse cx="64" cy="44" rx="30" ry="7" fill="${dark}" stroke="#2b2b2b" stroke-opacity="0.5" stroke-width="1.2"/><path d="M47,44 C47,22 81,22 81,44Z" fill="${c}" stroke="#2b2b2b" stroke-opacity="0.5" stroke-width="1.2"/><path d="M47,41 H81" stroke="#fff6dc" stroke-width="3" opacity="0.8"/>`;
  g += `<path d="M78,32 C92,26 98,34 94,44 C92,38 86,35 80,37Z" fill="#fff6dc" stroke="#2b2b2b" stroke-opacity="0.4" stroke-width="1"/></g>`;
  g += claimEmblem(claim, 64, 101);
  return g;
}

const cell = (inner, w, h, i, cols) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="position:absolute;left:${(i % cols) * w}px;top:${Math.floor(i / cols) * h}px">${inner}</svg>`;

(async () => {
  const out = artDir('hedgerows');
  const tiles = TILES.map((t, i) => cell(tile(t, 100 + i * 7), T, T, i, 4)).concat([cell(tileBack(), T, T, 16, 4)]);
  await render({ body: `${defs}<div style="position:relative;width:${4 * T}px;height:${5 * T}px">${tiles.join('')}</div>`, width: 4 * T, height: 5 * T, out: path.join(out, 'tiles.png') });
  const wardens = [];
  let i = 0;
  for (const claim of CLAIMS) for (const color of Object.keys(SEATS)) wardens.push(cell(warden(color, claim), 128, 128, i++, 6));
  await render({ body: `${defs}<div style="position:relative;width:${6 * 128}px;height:${4 * 128}px">${wardens.join('')}</div>`, width: 6 * 128, height: 4 * 128, out: path.join(out, 'wardens.png') });
})();
