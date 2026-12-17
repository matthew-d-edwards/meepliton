// Ridge Lines: a painted map of the high country (the board picture, spaces sit over it), trail-card art, seat cairns and icons.
// Place positions are copied from ridge-lines.json (percent of the picture, x/y = centre).
const path = require('path');
const { artDir, rng, render } = require('./lib.cjs');

const MW = 1680, MH = 1200;
const PLACES = {
  skerry: [8, 12], oldmill: [30, 9], ravens: [54, 8], tarnhead: [78, 11], eastgate: [93, 30], wether: [16, 35], cloven: [38, 30],
  highmoss: [60, 28], beckfoot: [77, 44], quarry: [7, 62], saddle: [29, 55], lantern: [50, 50], hollin: [66, 67], marsh: [91, 64],
  ferry: [17, 88], thorn: [43, 81], south: [72, 91],
};
const px = ([x, y]) => [(x / 100) * MW, (y / 100) * MH];
const P = Object.fromEntries(Object.entries(PLACES).map(([k, v]) => [k, px(v)]));
const near = (x, y, r) => Object.values(P).some(([a, b]) => Math.hypot((a - x) / 1.0, (b - y) / 1.0) < r);

// A wobbly closed curve around (cx, cy), smoothed through its points.
function blob(r, cx, cy, rx, ry, wobble = 0.18, n = 14) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, k = 1 + r.range(-wobble, wobble);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return smooth(pts, true);
}
function smooth(pts, closed) {
  const n = pts.length, at = (i) => pts[(i + n) % n];
  let d = `M${at(0)[0].toFixed(1)},${at(0)[1].toFixed(1)}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = closed || i > 0 ? at(i - 1) : at(i), p1 = at(i), p2 = at(i + 1), p3 = closed || i + 2 < n ? at(i + 2) : p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d + (closed ? 'Z' : '');
}

const mapDefs = `<defs>
  <linearGradient id="land" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9bb673"/><stop offset="0.5" stop-color="#86a561"/><stop offset="1" stop-color="#7a9a58"/></linearGradient>
  <linearGradient id="hill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c3d393"/><stop offset="0.55" stop-color="#8fae66"/><stop offset="1" stop-color="#5f7e43"/></linearGradient>
  <linearGradient id="rock" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d5d2c8"/><stop offset="1" stop-color="#8e8a86"/></linearGradient>
  <linearGradient id="sea" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f9cc2"/><stop offset="1" stop-color="#2f6f9c"/></linearGradient>
  <radialGradient id="pad" cx="0.4" cy="0.3" r="0.9"><stop offset="0" stop-color="#f6ecd2"/><stop offset="1" stop-color="#cdb98a"/></radialGradient>
  <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.75"><stop offset="0.7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#2a1d0c" stop-opacity="0.55"/></radialGradient>
  <filter id="blur6" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="blur3" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
  <filter id="mottle" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.0045 0.006" numOctaves="4" seed="11"/><feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.42  0 0 0 0 0.18  1.4 0 0 0 -0.35"/></filter>
  <filter id="paper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="3"/><feColorMatrix type="matrix" values="0 0 0 0 0.3  0 0 0 0 0.25  0 0 0 0 0.1  0 0 0 0.16 0"/></filter>
</defs>`;

function map() {
  const r = rng(2024);
  let g = `<rect width="${MW}" height="${MH}" fill="url(#land)"/><rect width="${MW}" height="${MH}" filter="url(#mottle)" opacity="0.8"/>`;

  // Water first, so land features can keep clear of it.
  const water = [];
  const sea = (pts) => `<path d="${smooth(pts.map(px), true)}" fill="url(#sea)" stroke="#e9e1c4" stroke-width="9" stroke-linejoin="round"/>`;
  const seaTL = sea([[-6, -6], [24, -6], [17, 2.5], [11, 4.5], [5.5, 10], [4.4, 17], [2.5, 25], [-6, 32]]);
  const seaBL = sea([[-6, 78], [4, 80], [9, 84], [11, 92], [8, 98], [-6, 106]]);
  const lakes = [
    [px([85, 8]), 64, 38], [px([72, 98]), 150, 60], [px([44, 100]), 80, 30],
  ].map(([c, rx, ry]) => `<path d="${blob(r, c[0], c[1], rx, ry, 0.12)}" fill="url(#sea)" stroke="#e9e1c4" stroke-width="7"/>`);
  g += seaTL + seaBL + lakes.join('');
  // Waves
  for (let i = 0; i < 70; i++) {
    const x = r.range(0, 420), y = r.range(0, 480);
    if (!(x < 250 && y < 160 - x * 0.2) && !(x < 150 && y > 0)) continue;
  }
  for (let i = 0; i < 40; i++) {
    const x = r.range(0, 260), y = r.range(0, 330);
    if (x + y * 0.55 > 250) continue;
    g += `<path d="M${x},${y} q8,-7 16,0 q8,7 16,0" fill="none" stroke="#e8f4f8" stroke-width="2" opacity="0.55" stroke-linecap="round"/>`;
  }
  for (let i = 0; i < 24; i++) {
    const x = r.range(0, 120), y = r.range(960, 1200);
    if (x > 90 - (1200 - y) * 0.12) continue;
    g += `<path d="M${x},${y} q8,-7 16,0 q8,7 16,0" fill="none" stroke="#e8f4f8" stroke-width="2" opacity="0.55" stroke-linecap="round"/>`;
  }

  // Streams: from the high moss south through Hollin Bridge to Southwater, and one past the old mill.
  const stream = (pts, w) => {
    const d = smooth(pts.map(px), false);
    return `<path d="${d}" fill="none" stroke="#e9e1c4" stroke-width="${w + 5}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#4f9cc2" stroke-width="${w}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#bfe3f0" stroke-width="${w * 0.3}" stroke-linecap="round" opacity="0.6"/>`;
  };
  g += stream([[60, 31], [62, 40], [58, 52], [63, 60], [66, 67], [69, 78], [72, 92]], 11);
  g += stream([[29, 0], [28, 8], [30, 14], [25, 22], [24, 30], [20, 40]], 8);
  g += stream([[79, 18], [78, 30], [77, 44], [82, 52], [90, 62]], 7);

  // Marsh near Marsh End
  for (let i = 0; i < 9; i++) {
    const c = [r.range(1450, 1640), r.range(690, 920)];
    g += `<path d="${blob(r, c[0], c[1], r.range(26, 50), r.range(16, 28))}" fill="#5f8f86" stroke="#3f6f66" stroke-width="2" opacity="0.8"/>`;
    for (let k = 0; k < 5; k++) g += `<path d="M${c[0] + r.range(-30, 30)},${c[1] + r.range(-12, 12)} l-2,-12 M${c[0] + r.range(-30, 30)},${c[1] + r.range(-12, 12)} l3,-13" stroke="#2f5a3a" stroke-width="2" stroke-linecap="round"/>`;
  }

  // Heather moor near High Moss
  for (let i = 0; i < 14; i++) {
    const c = [r.range(860, 1180), r.range(260, 480)];
    g += `<path d="${blob(r, c[0], c[1], r.range(40, 90), r.range(24, 50), 0.25)}" fill="#8e78a8" opacity="0.32"/>`;
  }

  // Hills (shaded mounds), kept off the places and the water
  const hills = [];
  for (let i = 0; i < 230; i++) {
    const x = r.range(40, MW - 40), y = r.range(60, MH - 20), s = r.range(26, 62);
    if (near(x, y, 105) || (x < 270 && y < 330 - x * 0.45) || (x < 190 && y > 940) || (Math.hypot(x - 1428, y - 96) < 120) || (Math.hypot(x - 1210, y - 1170) < 210)) continue;
    if (hills.some(([a, b, t]) => Math.hypot(a - x, b - y) < (s + t) * 0.7)) continue;
    hills.push([x, y, s]);
  }
  hills.sort((a, b) => a[1] - b[1]);
  for (const [x, y, s] of hills) {
    const hx = s * 1.5, hy = s * 0.95;
    g += `<ellipse cx="${x + s * 0.3}" cy="${y + s * 0.55}" rx="${hx * 0.95}" ry="${hy * 0.55}" fill="#2f4a28" opacity="0.28" filter="url(#blur3)"/>`;
    g += `<path d="M${x - hx},${y + hy * 0.6} C${x - hx * 0.9},${y - hy * 0.9} ${x + hx * 0.9},${y - hy * 0.9} ${x + hx},${y + hy * 0.6} C${x + hx * 0.4},${y + hy * 0.95} ${x - hx * 0.4},${y + hy * 0.95} ${x - hx},${y + hy * 0.6}Z" fill="url(#hill)" stroke="#4d6a38" stroke-width="1.3" stroke-opacity="0.7"/>`;
    g += `<path d="M${x - hx * 0.55},${y - hy * 0.2} q${hx * 0.5},-${hy * 0.6} ${hx * 1.1},0" fill="none" stroke="#e6efc0" stroke-width="2.2" opacity="0.6" stroke-linecap="round"/>`;
    for (let k = 0; k < 4; k++) g += `<path d="M${(x + hx * (0.1 + k * 0.17)).toFixed(1)},${(y + hy * 0.05).toFixed(1)} l${hx * 0.12},${hy * 0.5}" stroke="#4d6a38" stroke-width="1.3" opacity="0.55" stroke-linecap="round"/>`;
  }

  // Contour rings round a few summits
  for (const [cx, cy] of [[1180, 330], [560, 520], [880, 700], [250, 720], [1330, 420]]) {
    for (let k = 1; k <= 4; k++) g += `<path d="${blob(r, cx, cy, 46 * k, 30 * k, 0.1, 16)}" fill="none" stroke="#3f5c2e" stroke-width="1.4" opacity="${(0.34 - k * 0.04).toFixed(2)}" stroke-dasharray="${k % 2 ? 'none' : '7 5'}"/>`;
  }

  // Woods: broadleaf round crowns and a few pines, thick round Thornwick and the south-west
  const wood = (cx, cy, n, spread, pines = 0.25) => {
    const trees = [];
    for (let i = 0; i < n; i++) trees.push([cx + r.range(-spread, spread) * 1.3, cy + r.range(-spread, spread) * 0.8, r.range(11, 19)]);
    trees.sort((a, b) => a[1] - b[1]);
    return trees.filter(([x, y]) => !near(x, y, 95)).map(([x, y, s]) => (r() < pines
      ? `<ellipse cx="${x + 5}" cy="${y + s * 0.9}" rx="${s * 0.7}" ry="${s * 0.25}" fill="#1c3318" opacity="0.4"/><path d="M${x},${y - s * 1.5} L${x + s * 0.8},${y + s * 0.8} L${x - s * 0.8},${y + s * 0.8}Z" fill="#2f6a3a" stroke="#1e4a28" stroke-width="1"/><path d="M${x},${y - s * 1.5} L${x + s * 0.8},${y + s * 0.8} L${x + s * 0.1},${y + s * 0.8}Z" fill="#23552e" opacity="0.7"/>`
      : `<ellipse cx="${x + 5}" cy="${y + s * 0.8}" rx="${s * 0.9}" ry="${s * 0.3}" fill="#1c3318" opacity="0.4"/><circle cx="${x}" cy="${y}" r="${s}" fill="#3f8a45" stroke="#2a5f2f" stroke-width="1.2"/><circle cx="${x - s * 0.3}" cy="${y - s * 0.35}" r="${s * 0.5}" fill="#6bb860" opacity="0.8"/>`)).join('');
  };
  g += wood(...P.thorn, 34, 120) + wood(P.thorn[0] - 200, P.thorn[1] - 90, 22, 90) + wood(300, 1000, 14, 70, 0.5) + wood(1540, 1060, 18, 70, 0.4) + wood(1160, 570, 12, 70) + wood(700, 150, 14, 80, 0.6) + wood(430, 430, 10, 60);

  // Slate quarry: terraced pale rock
  const q = P.quarry;
  for (let k = 0; k < 6; k++) {
    const x = q[0] - 40 + k * 7, y = q[1] + 40 - k * 17;
    g += `<path d="M${x - 62 + k * 5},${y} L${x - 40 + k * 5},${y - 26} L${x + 62 - k * 5},${y - 26} L${x + 78 - k * 5},${y}Z" fill="url(#rock)" stroke="#6b6764" stroke-width="1.4"/><path d="M${x - 62 + k * 5},${y} L${x + 78 - k * 5},${y}" stroke="#58555a" stroke-width="3" opacity="0.5"/>`;
  }
  // Crags: Lantern Crag, Cloven Stone, Raven's Seat
  const crag = (c, s, split = false) => {
    let t = `<ellipse cx="${c[0] + 8}" cy="${c[1] + s * 0.7}" rx="${s * 1.6}" ry="${s * 0.4}" fill="#2a2a22" opacity="0.3" filter="url(#blur3)"/>`;
    const sh = [[-1.4, 0.6], [-1, -0.5], [-0.4, -1.1], [0.2, -0.7], [0.8, -1.2], [1.4, 0.1], [1.2, 0.7]].map(([a, b]) => [c[0] + a * s, c[1] + b * s]);
    t += `<path d="${sh.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('')}Z" fill="url(#rock)" stroke="#5e5a57" stroke-width="1.6" stroke-linejoin="round"/>`;
    t += `<path d="M${c[0] - s * 0.4},${c[1] - s * 1.0} L${c[0] + s * 0.1},${c[1] + s * 0.6} M${c[0] + s * 0.8},${c[1] - s * 1.1} L${c[0] + s * 0.5},${c[1] + s * 0.5}" stroke="#6e6a66" stroke-width="2" fill="none" opacity="0.7"/>`;
    return split ? t + `<path d="M${c[0]},${c[1] - s * 1.3} L${c[0] + 4},${c[1] + s * 0.9}" stroke="#2b2a28" stroke-width="3"/>` : t;
  };
  g += crag([P.lantern[0] + 130, P.lantern[1] + 75], 44) + crag([P.lantern[0] - 140, P.lantern[1] - 60], 32) + crag([P.cloven[0] + 120, P.cloven[1] + 70], 30, true)
    + crag([P.ravens[0] + 130, P.ravens[1] + 70], 36) + crag([P.ravens[0] - 150, P.ravens[1] + 20], 26);

  // Eastgate: two standing stones either side of a gap; Hollin Bridge: a stone bridge over the stream
  const [ex, ey] = P.eastgate;
  for (const dx of [-86, 86]) g += `<ellipse cx="${ex + dx + 5}" cy="${ey + 48}" rx="22" ry="7" fill="#2a2a22" opacity="0.35"/><path d="M${ex + dx - 16},${ey + 46} L${ex + dx - 12},${ey - 36} L${ex + dx + 10},${ey - 42} L${ex + dx + 17},${ey + 46}Z" fill="url(#rock)" stroke="#5e5a57" stroke-width="1.6"/>`;
  const [hx, hy] = P.hollin;
  g += `<path d="M${hx - 85},${hy + 6} Q${hx},${hy - 34} ${hx + 85},${hy + 6} L${hx + 85},${hy + 32} L${hx - 85},${hy + 32}Z" fill="#c9bfa8" stroke="#5e5a57" stroke-width="2"/><path d="M${hx - 55},${hy + 32} Q${hx - 30},${hy + 4} ${hx - 5},${hy + 32}M${hx + 5},${hy + 32} Q${hx + 30},${hy + 4} ${hx + 55},${hy + 32}" fill="#4f9cc2" stroke="#5e5a57" stroke-width="1.6"/>`;

  // A compass rose in the south and a little ship in the north-west sea
  const [cx, cy] = px([31, 94]);
  g += `<g transform="translate(${cx} ${cy})" opacity="0.92"><circle r="62" fill="#f3e8c8" stroke="#6b4d2a" stroke-width="3" opacity="0.8"/><circle r="52" fill="none" stroke="#6b4d2a" stroke-width="1.2" stroke-dasharray="3 4"/>`;
  g += `<path d="M0,-58 L9,-9 L58,0 L9,9 L0,58 L-9,9 L-58,0 L-9,-9Z" fill="#c8453b" stroke="#6b4d2a" stroke-width="1.6" stroke-linejoin="round"/><path d="M0,-58 L9,-9 L0,0Z M58,0 L9,9 L0,0Z M0,58 L-9,9 L0,0Z M-58,0 L-9,-9 L0,0Z" fill="#7a2a22" opacity="0.55"/><circle r="6" fill="#f3e8c8" stroke="#6b4d2a" stroke-width="1.6"/>`;
  g += `<path d="M0,-72 l-7,12 l14,0Z" fill="#6b4d2a"/></g>`;
  const [sx, sy] = px([3.4, 25]);
  g += `<g transform="translate(${sx} ${sy}) scale(0.9)"><path d="M-26,6 L26,6 L18,22 L-18,22Z" fill="#7a4a24" stroke="#3a2412" stroke-width="2"/><path d="M0,6 V-38" stroke="#3a2412" stroke-width="3"/><path d="M2,-36 Q30,-18 2,2Z" fill="#fbf4de" stroke="#6b4d2a" stroke-width="1.6"/><path d="M-2,-30 Q-22,-14 -2,0Z" fill="#fbf4de" stroke="#6b4d2a" stroke-width="1.6"/><path d="M-34,26 q8,-6 16,0 q8,6 16,0 q8,-6 16,0 q8,6 16,0" fill="none" stroke="#e8f4f8" stroke-width="2.4" opacity="0.8"/></g>`;

  // Place pads: a flat plinth under each place, drawn to the size of the game's own markers (w = h = 7 % of the picture sides)
  for (const [k, [x, y]] of Object.entries(P)) {
    const rx = 0.056 * MW / 2 * 0.95, ry = 0.056 * MH / 2 * 0.95;
    g += `<ellipse cx="${x + 4}" cy="${y + 12}" rx="${rx}" ry="${ry}" fill="#1f2d17" opacity="0.4" filter="url(#blur3)"/>`;
    g += `<ellipse cx="${x}" cy="${y + 6}" rx="${rx}" ry="${ry}" fill="#8a7650" stroke="#4a3c22" stroke-width="2"/>`;
    g += `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#pad)" stroke="#6b5a36" stroke-width="2.5"/>`;
    g += `<ellipse cx="${x}" cy="${y}" rx="${rx * 0.82}" ry="${ry * 0.82}" fill="none" stroke="#8a7650" stroke-width="1.4" stroke-dasharray="5 6" opacity="0.8"/>`;
  }

  // Paper edge: a printed frame, then the dark vignette and fine paper grain
  g += `<rect width="${MW}" height="${MH}" fill="url(#vignette)"/><rect width="${MW}" height="${MH}" filter="url(#paper)"/>`;
  g += `<rect x="14" y="14" width="${MW - 28}" height="${MH - 28}" fill="none" stroke="#f3e8c8" stroke-width="5" opacity="0.9"/><rect x="26" y="26" width="${MW - 52}" height="${MH - 52}" fill="none" stroke="#6b4d2a" stroke-width="2" opacity="0.8"/>`;
  return g;
}

// ---- cards ----
const CW = 200, CH = 280;
const SUITS = {
  red: ['#8a2130', '#c4444f', '#f4c3c0'], blue: ['#1f4f86', '#3f86c8', '#bfe0f6'], green: ['#2a6a3a', '#56a860', '#cdeccd'], gold: ['#9a6a10', '#e0b030', '#fbeeb0'],
};
const cardDefs = `<svg width="0" height="0" style="position:absolute"><defs>
  <linearGradient id="paper" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#fbf6e9"/><stop offset="1" stop-color="#ece2c6"/></linearGradient>
  <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
  <filter id="mottle2" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="9"/><feColorMatrix type="matrix" values="0 0 0 0 0.5  0 0 0 0 0.42  0 0 0 0 0.25  0 0 0 0.5 -0.08"/></filter>
  ${Object.entries(SUITS).map(([k, [d, m, l]]) => `<linearGradient id="c-${k}" x1="0" y1="0" x2="0.5" y2="1"><stop offset="0" stop-color="${l}"/><stop offset="0.6" stop-color="${m}"/><stop offset="1" stop-color="${d}"/></linearGradient>`).join('')}
</defs></svg>`;

function cardFrame(color, inner) {
  const [d, m] = SUITS[color] || ['#4a3a22', '#8a7650'];
  return `<rect x="0.5" y="0.5" width="${CW - 1}" height="${CH - 1}" rx="14" fill="url(#paper)" stroke="#a99a75" stroke-width="1"/><rect x="0.5" y="0.5" width="${CW - 1}" height="${CH - 1}" rx="14" filter="url(#mottle2)" opacity="0.4"/>` +
    `<rect x="9" y="9" width="${CW - 18}" height="${CH - 18}" rx="9" fill="url(#c-${color in SUITS ? color : 'gold'})" stroke="${d}" stroke-width="2"/>` +
    `<rect x="9" y="9" width="${CW - 18}" height="${CH - 18}" rx="9" filter="url(#mottle2)" opacity="0.35"/>` + inner +
    `<rect x="9" y="9" width="${CW - 18}" height="${CH - 18}" rx="9" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="1"/><rect x="15" y="15" width="${CW - 30}" height="${CH - 30}" rx="6" fill="none" stroke="${m}" stroke-opacity="0.7" stroke-width="1.2" stroke-dasharray="2 4"/>`;
}
const hills = (c, color) => `<path d="M9,230 Q45,160 85,205 Q120,120 160,190 Q185,170 191,200 V${CH - 9} H9Z" fill="${color}" opacity="0.5"/>`;

function trailCard(color) {
  const [d, m, l] = SUITS[color];
  let s = `<ellipse cx="100" cy="150" rx="70" ry="86" fill="#fbf6e9" opacity="0.5"/>` + hills(100, d);
  s += `<circle cx="100" cy="140" r="64" fill="#fbf6e9" stroke="${d}" stroke-width="3" opacity="0.9"/><circle cx="100" cy="140" r="58" fill="none" stroke="${m}" stroke-width="1.2" stroke-dasharray="3 4"/>`;
  if (color === 'red') {
    // heather: arching stems with sprays of small bells
    for (let i = 0; i < 7; i++) {
      const x = 56 + i * 15, lean = (i - 3) * 6, top = 82 + Math.abs(i - 3) * 8;
      s += `<path d="M${x},196 Q${x + lean * 0.4},150 ${x + lean},${top}" fill="none" stroke="#4a6a35" stroke-width="2.4" stroke-linecap="round"/>`;
      for (let k = 0; k < 7; k++) { const t = 0.35 + k * 0.1; s += `<ellipse cx="${(x + lean * t + (k % 2 ? 4 : -4)).toFixed(1)}" cy="${(196 - (196 - top) * t).toFixed(1)}" rx="3.2" ry="4.2" fill="${k % 3 ? '#b6529f' : '#d98bc8'}" stroke="${d}" stroke-width="0.7"/>`; }
    }
  } else if (color === 'blue') {
    s += `<path d="M48,150 L74,108 L90,128 L112,92 L152,150Z" fill="#a9c4dc" stroke="${d}" stroke-width="1.6" stroke-linejoin="round"/><path d="M112,92 L124,114 L118,112 L112,122 L104,110Z" fill="#fff" opacity="0.9"/>`;
    s += `<ellipse cx="100" cy="174" rx="48" ry="26" fill="#4f9cc2" stroke="${d}" stroke-width="2"/>`;
    for (let k = 0; k < 4; k++) s += `<ellipse cx="100" cy="174" rx="${14 + k * 10}" ry="${6 + k * 5}" fill="none" stroke="#e9f6fb" stroke-width="1.6" opacity="${(0.8 - k * 0.15).toFixed(2)}"/>`;
    s += `<path d="M62,150 L74,164 L86,150 L112,164 L130,150" fill="none" stroke="#a9c4dc" stroke-width="2" opacity="0.6"/>`;
  } else if (color === 'green') {
    for (let i = 0; i < 9; i++) {
      const a = (-80 + i * 20) * (Math.PI / 180), len = 58 - Math.abs(i - 4) * 3;
      const ex = 100 + Math.sin(a) * len, ey = 190 - Math.cos(a) * len;
      s += `<path d="M100,192 Q${100 + Math.sin(a) * len * 0.3},${190 - Math.cos(a) * len * 0.7} ${ex.toFixed(1)},${ey.toFixed(1)}" fill="none" stroke="${d}" stroke-width="2.4" stroke-linecap="round"/>`;
      for (let k = 1; k <= 7; k++) {
        const t = k / 8, bx = 100 + (ex - 100) * t * 0.9 + (Math.sin(a) * len * 0.3) * (1 - t) * t, by = 192 - (192 - ey) * t;
        s += `<ellipse cx="${(bx - 5).toFixed(1)}" cy="${by.toFixed(1)}" rx="${(7 * (1 - t) + 2).toFixed(1)}" ry="2" fill="${m}" transform="rotate(${(a * 57 - 30).toFixed(0)} ${(bx - 5).toFixed(1)} ${by.toFixed(1)})"/><ellipse cx="${(bx + 5).toFixed(1)}" cy="${by.toFixed(1)}" rx="${(7 * (1 - t) + 2).toFixed(1)}" ry="2" fill="${m}" transform="rotate(${(a * 57 + 30).toFixed(0)} ${(bx + 5).toFixed(1)} ${by.toFixed(1)})"/>`;
      }
    }
  } else if (color === 'gold') {
    s += `<path d="M52,196 C46,150 70,112 100,110 C132,112 154,150 148,196Z" fill="#4f7a2e" stroke="#2f4a1c" stroke-width="2"/>`;
    for (let i = 0; i < 34; i++) { const a = (i * 137.5) % 360, rr = 8 + ((i * 53) % 44); const x = 100 + Math.cos((a * Math.PI) / 180) * rr * 0.95, y = 160 + Math.sin((a * Math.PI) / 180) * rr * 0.9; s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(3 + (i % 3)).toFixed(1)}" fill="${i % 3 ? '#f6cc3a' : '#ffe27a'}" stroke="#9a6a10" stroke-width="0.7"/>`; }
    for (let i = 0; i < 12; i++) { const x = 60 + i * 7.5; s += `<path d="M${x},194 l${(i % 2 ? 3 : -3)},-14" stroke="#2f4a1c" stroke-width="2" stroke-linecap="round"/>`; }
  }
  return cardFrame(color, s);
}

function compassCard() {
  let s = `<circle cx="100" cy="140" r="64" fill="#fbf6e9" stroke="#4a3a22" stroke-width="3"/><circle cx="100" cy="140" r="58" fill="none" stroke="#8a7650" stroke-width="1.2" stroke-dasharray="3 4"/>`;
  const cols = ['#b6529f', '#3f86c8', '#56a860', '#e0b030'];
  for (let i = 0; i < 4; i++) {
    const a = i * 90;
    s += `<g transform="rotate(${a} 100 140)"><path d="M100,78 L108,132 L100,140 L92,132Z" fill="${cols[i]}" stroke="#4a3a22" stroke-width="1.4" stroke-linejoin="round"/><path d="M100,78 L108,132 L100,140Z" fill="#000" opacity="0.18"/></g>`;
    s += `<g transform="rotate(${a + 45} 100 140)"><path d="M100,100 L104,132 L100,140 L96,132Z" fill="#e9dcb8" stroke="#4a3a22" stroke-width="1"/></g>`;
  }
  s += `<circle cx="100" cy="140" r="8" fill="#fbf6e9" stroke="#4a3a22" stroke-width="2"/><circle cx="100" cy="140" r="3" fill="#4a3a22"/>`;
  return cardFrame('gold', s).replace('url(#c-gold)', 'url(#c-gold)');
}

function cardBack() {
  let s = `<rect x="0.5" y="0.5" width="${CW - 1}" height="${CH - 1}" rx="14" fill="#2e4a34" stroke="#17261b" stroke-width="1"/>`;
  const r = rng(5);
  for (let k = 1; k <= 11; k++) s += `<path d="${blob(r, 100, 140, 9 * k, 12 * k, 0.07, 14)}" fill="none" stroke="#9fc27e" stroke-width="1.4" opacity="${(0.55 - k * 0.03).toFixed(2)}"/>`;
  s += `<rect x="10" y="10" width="${CW - 20}" height="${CH - 20}" rx="8" fill="none" stroke="#d9c58a" stroke-width="2.5"/><rect x="16" y="16" width="${CW - 32}" height="${CH - 32}" rx="5" fill="none" stroke="#d9c58a" stroke-width="0.9" opacity="0.8"/>`;
  s += `<circle cx="100" cy="140" r="40" fill="#233a29" stroke="#d9c58a" stroke-width="3"/>`;
  for (const [dx, dy, rx, ry] of [[0, 18, 22, 9], [0, 2, 16, 8], [0, -12, 10, 7], [0, -22, 5, 5]]) s += `<ellipse cx="${100 + dx}" cy="${140 + dy}" rx="${rx}" ry="${ry}" fill="#cfc8b8" stroke="#5e5a57" stroke-width="1.8"/><ellipse cx="${100 + dx - rx * 0.25}" cy="${140 + dy - ry * 0.3}" rx="${rx * 0.4}" ry="${ry * 0.3}" fill="#fff" opacity="0.4"/>`;
  return s;
}

function goalCard() {
  let s = `<rect x="0.5" y="0.5" width="${CW - 1}" height="${CH - 1}" rx="14" fill="url(#paper)" stroke="#a99a75" stroke-width="1"/><rect x="0.5" y="0.5" width="${CW - 1}" height="${CH - 1}" rx="14" filter="url(#mottle2)" opacity="0.45"/>`;
  s += `<rect x="9" y="9" width="${CW - 18}" height="${CH - 18}" rx="9" fill="none" stroke="#7a2a22" stroke-width="2"/><rect x="15" y="15" width="${CW - 30}" height="${CH - 30}" rx="6" fill="none" stroke="#7a2a22" stroke-width="0.9" stroke-dasharray="2 4"/>`;
  s += `<path d="M44,92 C70,40 120,150 150,96" fill="none" stroke="#7a2a22" stroke-width="3.2" stroke-dasharray="2 8" stroke-linecap="round"/>`;
  s += `<circle cx="44" cy="92" r="12" fill="#e8d9ae" stroke="#7a2a22" stroke-width="2.4"/><circle cx="44" cy="92" r="4" fill="#7a2a22"/>`;
  s += `<path d="M150,96 V58" stroke="#4a3a22" stroke-width="3" stroke-linecap="round"/><path d="M150,58 L176,66 L150,76Z" fill="#c8453b" stroke="#7a2a22" stroke-width="1.6" stroke-linejoin="round"/><circle cx="150" cy="98" r="5" fill="#7a2a22"/>`;
  return s;
}

// ---- icons and cairns ----
const SEAT = { red: '#c8453b', blue: '#3a6fc4', green: '#3f9150', gold: '#e0a92b', dark: '#3b3b4a', plain: '#d8d2c0' };
const iconDefs = `<svg width="0" height="0" style="position:absolute"><defs><filter id="drop" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.5"/></filter>
  <radialGradient id="badge" cx="0.4" cy="0.3" r="0.9"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#e3d6b6"/></radialGradient></defs></svg>`;
const badge = (inner) => `<ellipse cx="64" cy="112" rx="38" ry="8" fill="#000" opacity="0.28" filter="url(#drop)"/><circle cx="64" cy="60" r="54" fill="#4a3a22"/><circle cx="64" cy="60" r="50" fill="url(#badge)" stroke="#8a7650" stroke-width="2"/>${inner}`;
const stones = (c) => [[0, 22, 30, 12, '#cfc8b8'], [0, 4, 22, 10, '#d9d2c2'], [0, -12, 14, 9, '#e4ddce'], [0, -24, 7, 6, c]].map(([dx, dy, rx, ry, f]) => `<ellipse cx="${64 + dx}" cy="${62 + dy}" rx="${rx}" ry="${ry}" fill="${f}" stroke="#5e5a57" stroke-width="2"/><ellipse cx="${64 + dx - rx * 0.28}" cy="${62 + dy - ry * 0.32}" rx="${rx * 0.4}" ry="${ry * 0.3}" fill="#fff" opacity="0.45"/>`).join('');
const cairnToken = (color) => badge(`<circle cx="64" cy="60" r="44" fill="${SEAT[color]}" opacity="0.28"/>` + stones(SEAT[color]) + `<circle cx="64" cy="60" r="50" fill="none" stroke="${SEAT[color]}" stroke-width="5" opacity="0.9"/>`);
const icons = {
  points: `<path d="M64,18 L74,44 L102,46 L80,63 L88,90 L64,74 L40,90 L48,63 L26,46 L54,44Z" fill="#e0b030" stroke="#8a5a10" stroke-width="3" stroke-linejoin="round"/><path d="M64,26 L71,46 L64,60Z" fill="#fff" opacity="0.4"/>`,
  trail: `<path d="M30,96 C30,70 90,76 70,52 C58,38 80,28 96,28" fill="none" stroke="#8a5a2a" stroke-width="12" stroke-linecap="round"/><path d="M30,96 C30,70 90,76 70,52 C58,38 80,28 96,28" fill="none" stroke="#f1dfae" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 12"/><circle cx="30" cy="96" r="8" fill="#c8453b" stroke="#7a2a22" stroke-width="2"/><path d="M96,28 V10 L112,16 L96,22" fill="#c8453b" stroke="#7a2a22" stroke-width="2" stroke-linejoin="round"/>`,
  cairn: stones('#c8453b'),
};

const cell = (inner, w, h, i, cols) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="position:absolute;left:${(i % cols) * w}px;top:${Math.floor(i / cols) * h}px">${inner}</svg>`;

(async () => {
  const out = artDir('ridge-lines');
  await render({ body: `<svg xmlns="http://www.w3.org/2000/svg" width="${MW}" height="${MH}" viewBox="0 0 ${MW} ${MH}">${mapDefs}${map()}</svg>`, width: MW, height: MH, out: path.join(out, 'map.jpg'), type: 'jpeg', quality: 86, transparent: false });
  // cards sheet cells: red, blue, green, gold, wild, back, goal
  const cards = [trailCard('red'), trailCard('blue'), trailCard('green'), trailCard('gold'), compassCard(), cardBack(), goalCard()].map((c, i) => cell(c, CW, CH, i, 7));
  await render({ body: `${cardDefs}<div style="position:relative;width:${7 * CW}px;height:${CH}px">${cards.join('')}</div>`, width: 7 * CW, height: CH, out: path.join(out, 'cards.png') });
  const cairns = Object.keys(SEAT).map((c, i) => cell(cairnToken(c), 128, 128, i, 6));
  await render({ body: `${iconDefs}<div style="position:relative;width:${6 * 128}px;height:128px">${cairns.join('')}</div>`, width: 6 * 128, height: 128, out: path.join(out, 'cairns.png') });
  const ic = Object.values(icons).map((c, i) => cell(badge(c), 128, 128, i, 3));
  await render({ body: `${iconDefs}<div style="position:relative;width:${3 * 128}px;height:128px">${ic.join('')}</div>`, width: 3 * 128, height: 128, out: path.join(out, 'icons.png') });
})();
