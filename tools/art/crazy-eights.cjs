// A 52-card deck (one 13 x 4 sheet) and a card back, drawn from scratch: four-colour suits, my own pips and court figures.
// Cell number = suit * 13 + rank, which is the engine's `card.index` for the game's product order (suit, then rank).
const path = require('path');
const { artDir, render } = require('./lib.cjs');

const W = 200, H = 280, R = 14;
const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const INK = { clubs: '#1f7a4d', diamonds: '#2457b5', hearts: '#c0283c', spades: '#252a44' };
const LIGHT = { clubs: '#58b784', diamonds: '#6f9be0', hearts: '#ee6f7c', spades: '#5f6891' };
const HAIR = { clubs: '#6b4423', diamonds: '#d9a441', hearts: '#8c2f1c', spades: '#2b2321' };
const GOLD = '#c9a24a', GOLD_DARK = '#8f6d1f', SKIN = '#f2cfa6';

// Suit shapes in a box of about -1..1, drawn at (x, y) with a given half-size.
function glyph(suit, x, y, s, rot = 0) {
  const paint = `fill="url(#g-${suit})" stroke="${INK[suit]}" stroke-width="${(0.07).toFixed(3)}" stroke-linejoin="round"`;
  let shape;
  if (suit === 'hearts')
    shape = `<path ${paint} d="M0,0.95 C-0.25,0.7 -1,0.15 -1,-0.4 C-1,-0.85 -0.6,-1 -0.3,-1 C-0.1,-1 0,-0.85 0,-0.72 C0,-0.85 0.1,-1 0.3,-1 C0.6,-1 1,-0.85 1,-0.4 C1,0.15 0.25,0.7 0,0.95Z"/>`;
  else if (suit === 'diamonds')
    shape = `<path ${paint} d="M0,-1 C0.12,-0.62 0.55,-0.28 0.78,0 C0.55,0.28 0.12,0.62 0,1 C-0.12,0.62 -0.55,0.28 -0.78,0 C-0.55,-0.28 -0.12,-0.62 0,-1Z"/>`;
  else if (suit === 'spades')
    shape = `<path ${paint} d="M0,-1 C0.15,-0.62 1,-0.28 1,0.28 C1,0.68 0.56,0.78 0.3,0.56 C0.38,0.78 0.44,0.92 0.52,1 L-0.52,1 C-0.44,0.92 -0.38,0.78 -0.3,0.56 C-0.56,0.78 -1,0.68 -1,0.28 C-1,-0.28 -0.15,-0.62 0,-1Z"/>`;
  else
    shape = `<g ${paint}><circle cx="0" cy="-0.52" r="0.43"/><circle cx="-0.52" cy="0.18" r="0.43"/><circle cx="0.52" cy="0.18" r="0.43"/>` +
      `<circle cx="0" cy="-0.05" r="0.36" stroke="none"/><path d="M0,0 C0,0.5 -0.1,0.8 -0.42,1 L0.42,1 C0.1,0.8 0,0.5 0,0Z"/></g>`;
  const shine = `<ellipse cx="-0.3" cy="-0.35" rx="0.22" ry="0.12" transform="rotate(-35 -0.3 -0.35)" fill="#fff" opacity="0.28"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">${shape}${suit === 'clubs' ? '' : shine}</g>`;
}

const PIPS = (() => {
  const L = 70, C = 100, Rr = 130;
  return {
    '2': [[C, 78], [C, 202]], '3': [[C, 78], [C, 140], [C, 202]],
    '4': [[L, 78], [Rr, 78], [L, 202], [Rr, 202]], '5': [[L, 78], [Rr, 78], [C, 140], [L, 202], [Rr, 202]],
    '6': [[L, 78], [Rr, 78], [L, 140], [Rr, 140], [L, 202], [Rr, 202]],
    '7': [[L, 78], [Rr, 78], [C, 109], [L, 140], [Rr, 140], [L, 202], [Rr, 202]],
    '8': [[L, 78], [Rr, 78], [C, 109], [L, 140], [Rr, 140], [C, 171], [L, 202], [Rr, 202]],
    '9': [[L, 78], [Rr, 78], [L, 120], [Rr, 120], [C, 140], [L, 160], [Rr, 160], [L, 202], [Rr, 202]],
    '10': [[L, 78], [Rr, 78], [C, 99], [L, 120], [Rr, 120], [L, 160], [Rr, 160], [C, 181], [L, 202], [Rr, 202]],
  };
})();

// One half of a court card, drawn in a box 108 wide and 88 tall (x 46..154, y 52..140), head up.
function courtHalf(rank, suit) {
  const ink = INK[suit], hair = HAIR[suit], light = LIGHT[suit];
  const cx = 100;
  let s = '';
  // tabard / shoulders
  s += `<path d="M60,140 C60,118 76,108 100,108 C124,108 140,118 140,140Z" fill="url(#g-${suit})" stroke="${ink}" stroke-width="1.4"/>`;
  s += `<path d="M84,108 L100,128 L116,108" fill="none" stroke="${GOLD}" stroke-width="3" stroke-linejoin="round"/>`;
  s += `<path d="M62,134 L138,134" stroke="${GOLD}" stroke-width="2" opacity="0.8"/>`;
  s += glyph(suit, 100, 123, 5.5);
  // neck + head
  s += `<rect x="94" y="98" width="12" height="14" rx="4" fill="#dcae80"/>`;
  if (rank === 'Q') {
    s += `<path d="M72,64 C60,86 64,112 74,124 C80,110 82,92 86,78Z" fill="${hair}"/><path d="M128,64 C140,86 136,112 126,124 C120,110 118,92 114,78Z" fill="${hair}"/>`;
  }
  s += `<circle cx="${cx}" cy="86" r="18" fill="url(#g-skin)" stroke="#b98a5f" stroke-width="1"/>`;
  // hair
  if (rank === 'J') s += `<path d="M82,84 C80,66 90,62 100,62 C110,62 120,66 118,84 C112,76 106,72 100,72 C94,72 88,76 82,84Z" fill="${hair}"/><path d="M82,84 C80,96 84,100 86,100 L86,84Z M118,84 C120,96 116,100 114,100 L114,84Z" fill="${hair}"/>`;
  if (rank === 'Q') s += `<path d="M82,86 C82,68 92,66 100,66 C108,66 118,68 118,86 C112,78 106,75 100,75 C94,75 88,78 82,86Z" fill="${hair}"/>`;
  if (rank === 'K') s += `<path d="M82,82 C82,68 90,66 100,66 C110,66 118,68 118,82 C112,74 106,72 100,72 C94,72 88,74 82,82Z" fill="${hair}"/>`;
  // face
  s += `<ellipse cx="92" cy="87" rx="2.2" ry="2.6" fill="#2b2118"/><ellipse cx="108" cy="87" rx="2.2" ry="2.6" fill="#2b2118"/>`;
  s += `<circle cx="87" cy="93" r="3.4" fill="#e58f84" opacity="0.45"/><circle cx="113" cy="93" r="3.4" fill="#e58f84" opacity="0.45"/>`;
  s += `<path d="M95,95 Q100,99 105,95" fill="none" stroke="#8a4a3a" stroke-width="1.4" stroke-linecap="round"/>`;
  if (rank === 'K') {
    s += `<path d="M84,92 C84,110 92,116 100,116 C108,116 116,110 116,92 C112,100 106,103 100,103 C94,103 88,100 84,92Z" fill="${hair}" opacity="0.92"/>`;
    s += `<path d="M93,94 Q100,91 107,94" fill="none" stroke="${hair}" stroke-width="2.6" stroke-linecap="round"/>`;
  }
  // headwear
  if (rank === 'J') {
    s += `<path d="M76,74 C74,56 94,50 110,54 C124,57 128,68 122,76 C114,68 94,66 76,74Z" fill="${ink}" stroke="${GOLD_DARK}" stroke-width="1.2"/>`;
    s += `<path d="M112,56 C128,40 142,48 140,64 C136,54 128,52 118,60Z" fill="${GOLD}" stroke="${GOLD_DARK}" stroke-width="1"/><path d="M118,58 C128,50 134,52 138,60" fill="none" stroke="#fff3c9" stroke-width="1" opacity="0.8"/>`;
  } else {
    const tall = rank === 'K' ? 30 : 22, pts = rank === 'K' ? 5 : 3;
    const x0 = 80, x1 = 120, y0 = 70;
    let d = `M${x0},${y0} L${x0 - 2},${y0 - tall * 0.7}`;
    for (let i = 0; i < pts; i++) {
      const a = x0 - 2 + ((x1 - x0 + 4) * (i + 0.5)) / pts;
      d += ` L${(x0 - 2 + ((x1 - x0 + 4) * i) / pts + (x1 - x0 + 4) / pts / 2).toFixed(1)},${y0 - tall} L${(x0 - 2 + ((x1 - x0 + 4) * (i + 1)) / pts).toFixed(1)},${y0 - tall * 0.62}`;
    }
    d = `M${x0},${y0} L${x0 - 3},${y0 - tall * 0.6}`;
    for (let i = 0; i < pts; i++) {
      const left = x0 - 3 + ((x1 - x0 + 6) * i) / pts, right = x0 - 3 + ((x1 - x0 + 6) * (i + 1)) / pts;
      d += ` L${((left + right) / 2).toFixed(1)},${y0 - tall} L${right.toFixed(1)},${y0 - tall * 0.6}`;
    }
    d += ` L${x1},${y0}Z`;
    s += `<path d="${d}" fill="url(#g-gold)" stroke="${GOLD_DARK}" stroke-width="1.3" stroke-linejoin="round"/>`;
    s += `<rect x="${x0}" y="${y0 - 6}" width="${x1 - x0}" height="7" fill="${ink}" opacity="0.85"/>`;
    for (let i = 0; i < 3; i++) s += `<circle cx="${92 + i * 8}" cy="${y0 - 2.5}" r="2.2" fill="${i === 1 ? '#fff' : light}" stroke="${GOLD_DARK}" stroke-width="0.6"/>`;
    if (rank === 'K') s += `<circle cx="100" cy="${y0 - tall - 4}" r="3.4" fill="${GOLD}" stroke="${GOLD_DARK}" stroke-width="0.8"/>`;
  }
  // what they hold: staff, flower or sceptre
  if (rank === 'J') s += `<path d="M138,138 L142,70" stroke="${GOLD_DARK}" stroke-width="3" stroke-linecap="round"/><path d="M142,70 L136,62 L148,62Z" fill="${GOLD}" stroke="${GOLD_DARK}" stroke-width="1"/>`;
  if (rank === 'Q') s += `<path d="M138,138 C140,112 142,96 140,82" fill="none" stroke="#3d7a4a" stroke-width="2.6" stroke-linecap="round"/><circle cx="140" cy="78" r="7" fill="${light}" stroke="${ink}" stroke-width="1"/><circle cx="140" cy="78" r="2.6" fill="${GOLD}"/>`;
  if (rank === 'K') s += `<path d="M138,138 L142,76" stroke="${GOLD_DARK}" stroke-width="3.2" stroke-linecap="round"/><circle cx="142" cy="70" r="6.5" fill="url(#g-gold)" stroke="${GOLD_DARK}" stroke-width="1"/><path d="M142,60 L142,64 M138,70 L132,70" stroke="${GOLD_DARK}" stroke-width="1.4"/>`;
  return s;
}

function court(rank, suit) {
  // The figure is drawn a little smaller than its panel half so the tall crowns fit.
  const half = `<g transform="translate(100 140) scale(0.86) translate(-100 -140)">${courtHalf(rank, suit)}</g>`;
  const panel =
    `<rect x="46" y="52" width="108" height="176" rx="8" fill="url(#g-panel-${suit})" stroke="${GOLD}" stroke-width="2.4"/>` +
    `<rect x="50.5" y="56.5" width="99" height="167" rx="5" fill="none" stroke="${GOLD_DARK}" stroke-width="0.8" opacity="0.7"/>`;
  return `<g>${panel}<clipPath id="cp-${rank}-${suit}"><rect x="46" y="52" width="108" height="176" rx="8"/></clipPath>` +
    `<g clip-path="url(#cp-${rank}-${suit})">${half}<g transform="rotate(180 100 140)">${half}</g>` +
    `<path d="M46,140 L154,140" stroke="${GOLD}" stroke-width="1.4" opacity="0.9"/></g></g>`;
}

function ace(suit) {
  let rays = '';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, r1 = 58, r2 = i % 2 ? 64 : 70;
    rays += `<line x1="${(100 + Math.cos(a) * r1).toFixed(1)}" y1="${(140 + Math.sin(a) * r1).toFixed(1)}" x2="${(100 + Math.cos(a) * r2).toFixed(1)}" y2="${(140 + Math.sin(a) * r2).toFixed(1)}" stroke="${GOLD}" stroke-width="${i % 2 ? 1.2 : 2}" stroke-linecap="round"/>`;
  }
  return `<circle cx="100" cy="140" r="52" fill="url(#g-ring-${suit})" stroke="${GOLD}" stroke-width="2"/><circle cx="100" cy="140" r="46" fill="none" stroke="${GOLD_DARK}" stroke-width="0.8" stroke-dasharray="2 4"/>` +
    rays + glyph(suit, 100, 140, 36);
}

function face(suit, rank) {
  const ink = INK[suit];
  let s = `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${R}" fill="url(#g-paper)" stroke="#b9ab88" stroke-width="1"/>`;
  s += `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${R}" filter="url(#grain)" opacity="0.5"/>`;
  s += `<rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="9" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.5"/>`;
  s += `<rect x="11" y="11" width="${W - 22}" height="${H - 22}" rx="7" fill="none" stroke="${GOLD}" stroke-width="0.8" opacity="0.8"/>`;
  const index = (rot) =>
    `<g transform="${rot ? `rotate(180 ${W / 2} ${H / 2})` : ''}"><text x="26" y="${rank === '10' ? 40 : 41}" text-anchor="middle" font-family="Georgia, 'DejaVu Serif', serif" font-weight="700" font-size="${rank === '10' ? 25 : 30}" fill="${ink}" letter-spacing="${rank === '10' ? -2 : 0}">${rank}</text>${glyph(suit, 26, 58, 9)}</g>`;
  s += index(false) + index(true);
  if (rank === 'A') s += ace(suit);
  else if (['J', 'Q', 'K'].includes(rank)) {
    s += court(rank, suit);
  } else
    for (const [x, y] of PIPS[rank]) s += glyph(suit, x, y, 18, y > 140 ? 180 : 0);
  return s;
}

function back() {
  let s = `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${R}" fill="url(#g-back)" stroke="#3d0b16" stroke-width="1"/>`;
  s += `<rect x="9" y="9" width="${W - 18}" height="${H - 18}" rx="8" fill="url(#p-lattice)" stroke="${GOLD}" stroke-width="2"/>`;
  s += `<rect x="15" y="15" width="${W - 30}" height="${H - 30}" rx="5" fill="none" stroke="${GOLD}" stroke-width="0.8" opacity="0.8"/>`;
  s += `<rect x="9" y="9" width="${W - 18}" height="${H - 18}" rx="8" filter="url(#grain)" opacity="0.35"/>`;
  let star = '';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 24 : 44;
    star += `${i ? 'L' : 'M'}${(100 + Math.cos(a) * r).toFixed(1)},${(140 + Math.sin(a) * r).toFixed(1)}`;
  }
  s += `<circle cx="100" cy="140" r="58" fill="#5a1220" stroke="${GOLD}" stroke-width="3"/><circle cx="100" cy="140" r="52" fill="none" stroke="${GOLD}" stroke-width="1" stroke-dasharray="3 4"/>`;
  s += `<path d="${star}Z" fill="url(#g-gold)" stroke="${GOLD_DARK}" stroke-width="1.2" stroke-linejoin="round"/>`;
  s += `<circle cx="100" cy="140" r="15" fill="#7a1f2b" stroke="${GOLD_DARK}" stroke-width="1.5"/><text x="100" y="149" text-anchor="middle" font-family="Georgia, 'DejaVu Serif', serif" font-weight="700" font-size="26" fill="${GOLD}">8</text>`;
  for (const [x, y] of [[40, 40], [160, 40], [40, 240], [160, 240]]) s += `<circle cx="${x}" cy="${y}" r="9" fill="#5a1220" stroke="${GOLD}" stroke-width="1.5"/><path d="M${x - 5},${y} L${x},${y - 5} L${x + 5},${y} L${x},${y + 5}Z" fill="${GOLD}"/>`;
  return s;
}

const defs = `<svg width="0" height="0" style="position:absolute"><defs>
  <linearGradient id="g-paper" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset="1" stop-color="#f1e6cb"/></linearGradient>
  <linearGradient id="g-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4dc8c"/><stop offset="0.55" stop-color="#cfa646"/><stop offset="1" stop-color="#9a7421"/></linearGradient>
  <radialGradient id="g-skin" cx="0.38" cy="0.35" r="0.8"><stop offset="0" stop-color="#fbe3c4"/><stop offset="1" stop-color="#e3b988"/></radialGradient>
  <radialGradient id="g-back" cx="0.5" cy="0.4" r="0.8"><stop offset="0" stop-color="#9a2a3c"/><stop offset="1" stop-color="#561020"/></radialGradient>
  ${SUITS.map((s) => `<linearGradient id="g-${s}" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="${LIGHT[s]}"/><stop offset="0.5" stop-color="${INK[s]}"/><stop offset="1" stop-color="${INK[s]}"/></linearGradient>
  <linearGradient id="g-panel-${s}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${LIGHT[s]}" stop-opacity="0.42"/><stop offset="0.5" stop-color="#fff8e6"/><stop offset="1" stop-color="${LIGHT[s]}" stop-opacity="0.42"/></linearGradient>
  <radialGradient id="g-ring-${s}" cx="0.5" cy="0.45" r="0.6"><stop offset="0" stop-color="#fffdf2"/><stop offset="1" stop-color="${LIGHT[s]}" stop-opacity="0.45"/></radialGradient>`).join('\n')}
  <pattern id="p-lattice" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="22" height="22" fill="#6e1828"/><path d="M0,11 H22 M11,0 V22" stroke="${GOLD}" stroke-width="1" opacity="0.55"/><circle cx="11" cy="11" r="2.4" fill="${GOLD}" opacity="0.7"/></pattern>
  <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="7" result="n"/><feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.25  0 0 0 0.5 0"/></filter>
</defs></svg>`;

const cell = (inner, i, cols) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="position:absolute;left:${(i % cols) * W}px;top:${Math.floor(i / cols) * H}px">${inner}</svg>`;

(async () => {
  const out = artDir('crazy-eights');
  const cards = [];
  SUITS.forEach((suit, si) => RANKS.forEach((rank, ri) => cards.push(cell(face(suit, rank), si * 13 + ri, 13))));
  await render({ body: `${defs}<div style="position:relative;width:${13 * W}px;height:${4 * H}px">${cards.join('')}</div>`, width: 13 * W, height: 4 * H, out: path.join(out, 'deck.png') });
  await render({ body: `${defs}${cell(back(), 0, 1)}`, width: W, height: H, out: path.join(out, 'back.png') });
})();
