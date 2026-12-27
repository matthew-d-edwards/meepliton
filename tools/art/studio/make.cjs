// Draws the art of the pinned Studio games: covers, backs, face pictures, board pictures. All of it is original and drawn here in
// code as SVG, photographed by headless Chromium and saved as small WebP files under out/<game>/<name>.webp.
//   node tools/art/studio/make.cjs [game ...]
// The names are the ones each game's look uses (apps/frontend/src/platform/designer/testkit/dressed.ts); push.cjs uploads them.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { rng } = require('../lib.cjs');
const { icon, K } = require('./icons.cjs');
const F = require('./faces.cjs');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const BUILT = path.join(ROOT, 'apps', 'frontend', 'src', 'platform', 'designer', 'studio', '__built__');
const OUT = path.join(__dirname, 'out');
const font = (pkg, weight) => `@font-face{font-family:"${pkg}";font-weight:${weight};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'node_modules', '@fontsource', pkg, 'files', `${pkg}-latin-${weight}-normal.woff2`)).toString('base64')})}`;
const FONTS = [font('oswald', 600), font('zilla-slab', 700), font('cormorant-garamond', 700), font('nunito', 800), font('patrick-hand', 400)].join('');
const FACE = { poster: ['oswald', 600], slab: ['zilla-slab', 700], classic: ['cormorant-garamond', 700], rounded: ['nunito', 800], hand: ['patrick-hand', 400] };

const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
/** Paper grain over a picture, so flat colour reads as print. */
const grain = (w, h, id = 'g', strength = 0.16) => `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${strength} 0"/></filter><rect width="${w}" height="${h}" filter="url(#${id})"/>`;
const mix = (a, b, t) => { const p = (c) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); const [x, y] = [p(a), p(b)]; return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

// ── the pictures ─────────────────────────────────────────────────────────

/** A game's cover: its colours, a ring of its own things, and its name. */
function cover(g) {
  const [w, h] = [640, 400];
  const r = rng(g.name.length * 97 + g.name.charCodeAt(0));
  const [fam, weight] = FACE[g.font] ?? FACE.slab;
  let marks = '';
  for (let i = 0; i < 46; i++) marks += `<circle cx="${r.range(0, w).toFixed(0)}" cy="${r.range(0, h).toFixed(0)}" r="${r.range(8, 46).toFixed(0)}" fill="${r() < .5 ? g.c2 : g.c3}" opacity="${r.range(.05, .16).toFixed(2)}"/>`;
  const n = g.icons.length;
  const things = g.icons.map((name, i) => {
    const x = w / 2 + (i - (n - 1) / 2) * Math.min(150, 520 / n), y = 96 + Math.abs(i - (n - 1) / 2) * 16, s = i === Math.floor((n - 1) / 2) ? 150 : 120;
    return `<ellipse cx="${x}" cy="${y + s * .5 + 62}" rx="${s * .42}" ry="${s * .09}" fill="#000" opacity=".22"/>` + icon(name, x - s / 2, y - s / 2 + 44, s, { rotate: (i - (n - 1) / 2) * 7, tint: g.tints?.[i] ?? g.c3 });
  }).join('');
  const size = Math.min(88, 880 / g.name.length);
  return svg(w, h, `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(g.c1, '#ffffff', .12)}"/><stop offset="1" stop-color="${mix(g.c1, '#000000', .28)}"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#bg)"/>${marks}
    <path d="M0 ${h - 122}C160 ${h - 150} 420 ${h - 96} ${w} ${h - 132}V${h}H0z" fill="${mix(g.c1, '#000000', .45)}" opacity=".55"/>
    ${things}
    <text x="${w / 2}" y="${h - 38}" text-anchor="middle" font-family="${fam}" font-weight="${weight}" font-size="${size}" fill="${g.c3}" stroke="${K}" stroke-width="9" stroke-linejoin="round" paint-order="stroke" letter-spacing="${g.font === 'poster' ? 4 : 1}">${g.font === 'poster' ? g.name.toUpperCase() : g.name}</text>
    <rect x="9" y="9" width="${w - 18}" height="${h - 18}" rx="18" fill="none" stroke="${g.c3}" stroke-width="3" opacity=".7"/>${grain(w, h)}`);
}

/** The back of a piece: a border, a repeat, and the game's emblem in the middle. `round` is a token's back. */
function back(g, { round = false, square = false } = {}) {
  const [w, h] = round || square ? [300, 300] : [300, 420];
  const lite = mix(g.back, '#ffffff', .22), dark = mix(g.back, '#000000', .25);
  const repeat = {
    diamonds: `<pattern id="p" width="36" height="36" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="36" height="36" fill="${g.back}"/><rect x="8" y="8" width="20" height="20" fill="none" stroke="${lite}" stroke-width="3"/></pattern>`,
    rings: `<pattern id="p" width="44" height="44" patternUnits="userSpaceOnUse"><rect width="44" height="44" fill="${g.back}"/><circle cx="22" cy="22" r="15" fill="none" stroke="${lite}" stroke-width="3"/><circle cx="0" cy="0" r="6" fill="${dark}"/><circle cx="44" cy="0" r="6" fill="${dark}"/><circle cx="0" cy="44" r="6" fill="${dark}"/><circle cx="44" cy="44" r="6" fill="${dark}"/></pattern>`,
    stripes: `<pattern id="p" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="28" height="28" fill="${g.back}"/><rect width="10" height="28" fill="${lite}" opacity=".7"/></pattern>`,
    scales: `<pattern id="p" width="40" height="24" patternUnits="userSpaceOnUse"><rect width="40" height="24" fill="${g.back}"/><path d="M0 0a20 20 0 0 0 40 0M-20 12a20 20 0 0 0 40 0M20 12a20 20 0 0 0 40 0" fill="none" stroke="${lite}" stroke-width="2.5"/></pattern>`,
    weave: `<pattern id="p" width="32" height="32" patternUnits="userSpaceOnUse"><rect width="32" height="32" fill="${g.back}"/><rect width="16" height="6" y="5" fill="${lite}"/><rect x="16" width="16" height="6" y="21" fill="${lite}"/><rect x="5" y="16" width="6" height="16" fill="${dark}"/><rect x="21" width="6" height="16" fill="${dark}"/></pattern>`,
  }[g.repeat ?? 'diamonds'];
  const rx = round ? 150 : square ? 26 : 22, m = round ? 62 : 74;
  const frame = round
    ? `<circle cx="150" cy="150" r="148" fill="url(#p)"/><circle cx="150" cy="150" r="138" fill="none" stroke="${g.c3}" stroke-width="5"/>`
    : `<rect width="${w}" height="${h}" rx="${rx}" fill="url(#p)"/><rect x="14" y="14" width="${w - 28}" height="${h - 28}" rx="${rx - 8}" fill="none" stroke="${g.c3}" stroke-width="5"/>`;
  return svg(w, h, `<defs>${repeat}<clipPath id="c">${round ? '<circle cx="150" cy="150" r="148"/>' : `<rect width="${w}" height="${h}" rx="${rx}"/>`}</clipPath></defs><g clip-path="url(#c)">${frame}
    <circle cx="${w / 2}" cy="${h / 2}" r="${m}" fill="${dark}" stroke="${g.c3}" stroke-width="5"/>${icon(g.emblem ?? g.icons[0], w / 2 - m * .72, h / 2 - m * .72, m * 1.44, { tint: g.c3 })}${grain(w, h, 'g', .12)}</g>`);
}

/** One icon alone on nothing, to sit on a face; `tint` paints a plain symbol. */
const picture = (name, tint) => svg(240, 240, icon(name, 12, 12, 216, { tint }));

/** The ground under a grid of rows x cols squares: every square is a cell of the picture, so pieces sit in drawn places. */
function ground(rows, cols, kind, seed = 5) {
  const u = 160, [w, h] = [cols * u, rows * u], r = rng(seed);
  const looks = {
    wood: { base: '#b98850', cell: (x, y, odd) => `<rect x="${x + 5}" y="${y + 5}" width="${u - 10}" height="${u - 10}" rx="10" fill="${odd ? '#d9b27a' : '#8f6236'}"/><circle cx="${x + u / 2}" cy="${y + u / 2}" r="${u * .3}" fill="#000" opacity=".12"/><circle cx="${x + u / 2}" cy="${y + u / 2 - 3}" r="${u * .3}" fill="${odd ? '#c9a064' : '#7d552d'}"/>` },
    soil: { base: '#6f8f3f', cell: (x, y) => { let rows2 = ''; for (let i = 0; i < 4; i++) rows2 += `<path d="M${x + 22} ${y + 34 + i * 30}h${u - 44}" stroke="#4a2f1b" stroke-width="7" stroke-linecap="round" opacity=".55"/>`; return `<rect x="${x + 8}" y="${y + 8}" width="${u - 16}" height="${u - 16}" rx="16" fill="#7a5230" stroke="#4a2f1b" stroke-width="4"/>${rows2}`; } },
    stone: { base: '#474c59', cell: (x, y) => `<rect x="${x + 4}" y="${y + 4}" width="${u - 8}" height="${u - 8}" rx="${r.int(10, 26)}" fill="${mix('#8b93a3', '#5d6577', r())}" stroke="#2c303a" stroke-width="4"/><path d="M${x + r.int(30, 60)} ${y + r.int(30, 60)}l${r.int(20, 50)} ${r.int(10, 40)}" stroke="#2c303a" stroke-width="2" opacity=".5"/>` },
    meadow: { base: '#6fa64a', cell: (x, y) => { let tufts = ''; for (let i = 0; i < 5; i++) { const [a, b] = [x + r.int(18, u - 18), y + r.int(22, u - 14)]; tufts += `<path d="M${a} ${b}l-5-12M${a} ${b}l0-15M${a} ${b}l5-12" stroke="#3f7a2f" stroke-width="2.5" stroke-linecap="round"/>`; } return `<rect x="${x + 3}" y="${y + 3}" width="${u - 6}" height="${u - 6}" rx="12" fill="${mix('#86bd5c', '#74ad4e', r())}" stroke="#4f8f3a" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>${tufts}`; } },
  }[kind];
  let cells = '';
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) cells += looks.cell(x * u, y * u, (x + y) % 2 === 1);
  return svg(w, h, `<rect width="${w}" height="${h}" fill="${looks.base}"/>${cells}${grain(w, h, 'g', .2)}`);
}

/** A map under hand-placed spaces: sea, an island that takes in every space, and a clearing where each one stands. */
function map(spaces, links, g) {
  const s = 1000, P = (p) => [p.x * 10, p.y * 10], r = rng(spaces.length * 13);
  const at = Object.fromEntries(spaces.map(p => [p.id, P(p)]));
  const land = spaces.map(p => `<circle cx="${P(p)[0]}" cy="${P(p)[1]}" r="150"/>`).join('') + links.map(l => `<path d="M${at[l.from]}L${at[l.to]}" stroke-width="170" stroke-linecap="round"/>`).join('');
  let waves = '', trees = '';
  for (let i = 0; i < 60; i++) { const [x, y] = [r.int(0, s), r.int(0, s)]; waves += `<path d="M${x} ${y}q10-9 20 0t20 0" fill="none" stroke="#fff" stroke-width="3" opacity=".3"/>`; }
  for (let i = 0; i < 90; i++) {
    const [x, y] = [r.int(60, s - 60), r.int(60, s - 60)];
    if (spaces.some(p => Math.hypot(P(p)[0] - x, P(p)[1] - y) < 110)) continue;
    if (!spaces.some(p => Math.hypot(P(p)[0] - x, P(p)[1] - y) < 230)) continue;
    trees += r() < .7 ? `<path d="M${x} ${y - 26}l16 30h-32z" fill="${g.tree ?? '#3f7a3a'}" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M${x} ${y + 4}v9" stroke="${K}" stroke-width="3"/>`
      : `<path d="M${x - 28} ${y + 10}l20-34 12 16 10-12 16 30z" fill="${g.hill ?? '#a8a08a'}" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/>`;
  }
  const house = (x, y, c) => `<path d="M${x - 17} ${y}v-18l17-15 17 15v18z" fill="#f3ead3" stroke="${K}" stroke-width="3" stroke-linejoin="round"/><path d="M${x - 22} ${y - 16}l22-20 22 20" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M${x - 22} ${y - 16}l22-20 22 20" fill="none" stroke="${K}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 -5)"/>`;
  const towns = spaces.map((p, i) => { const [x, y] = P(p), out = Math.atan2(y - 500, x - 500); const pin = (v) => Math.max(70, Math.min(930, v)); const [hx, hy] = [pin(x + Math.cos(out) * 124), pin(y + Math.sin(out) * 124)]; return house(hx - 26, hy + 14, g.roof ?? '#c2553f') + house(hx + 22, hy + 22, i % 2 ? '#2f5d8a' : (g.roof ?? '#c2553f')) + (g.port ? `<path d="M${hx - 6} ${hy - 44}v-36l26 12-26 12" fill="#fff" stroke="${K}" stroke-width="3" stroke-linejoin="round"/>` : ''); }).join('');
  const clearings = spaces.map(p => `<circle cx="${P(p)[0]}" cy="${P(p)[1]}" r="96" fill="${g.clear ?? '#e6d3a3'}" stroke="${K}" stroke-width="4" stroke-dasharray="3 10" stroke-linecap="round" opacity=".9"/>`).join('');
  return svg(s, s, `<defs><filter id="soft"><feGaussianBlur stdDeviation="16"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 30 -12"/></filter></defs>
    <rect width="${s}" height="${s}" fill="${g.sea ?? '#3f8fb5'}"/>${waves}
    <g filter="url(#soft)" fill="${K}" stroke="${K}" transform="translate(0 8)" opacity=".5">${land}</g>
    <g filter="url(#soft)" fill="#f0dfae" stroke="#f0dfae" transform="scale(1.03) translate(-15 -15)">${land}</g>
    <g filter="url(#soft)" fill="${g.land ?? '#8fbf6a'}" stroke="${g.land ?? '#8fbf6a'}">${land}</g>
    ${trees}${towns}${clearings}
    <g transform="translate(905 905)">${[0, 90, 180, 270].map(a => `<path d="M0 -62l13 49h-26z" fill="${a ? '#f3ead3' : '#c2553f'}" stroke="${K}" stroke-width="3" stroke-linejoin="round" transform="rotate(${a})"/>`).join('')}<circle r="13" fill="#f3ead3" stroke="${K}" stroke-width="3"/></g>${grain(s, s, 'g', .18)}`);
}

/** Open countryside that repeats without a seam: nothing drawn crosses an edge, and the ground itself is one flat colour. */
function meadow() {
  const s = 480, r = rng(41);
  const at = (m) => [r.int(m, s - m), r.int(m, s - m)];
  let patches = '', tufts = '', flowers = '', stones = '';
  for (let i = 0; i < 14; i++) { const [a, b] = at(70); patches += `<ellipse cx="${a}" cy="${b}" rx="${r.int(34, 66)}" ry="${r.int(20, 40)}" fill="${i % 2 ? '#86b85a' : '#6b9c48'}" opacity=".45"/>`; }
  for (let i = 0; i < 46; i++) { const [a, b] = at(16); tufts += `<path d="M${a} ${b}l-5-9M${a} ${b}l0-13M${a} ${b}l5-9" stroke="#4d7f35" stroke-width="3" stroke-linecap="round" fill="none"/>`; }
  for (let i = 0; i < 16; i++) { const [a, b] = at(14); const c = i % 3 ? '#fff6dc' : '#f2cf5b'; flowers += `<g transform="translate(${a} ${b})">${[0, 72, 144, 216, 288].map(d => `<circle cx="0" cy="-4.5" r="3.4" fill="${c}" transform="rotate(${d})"/>`).join('')}<circle r="2.6" fill="#c4713a"/></g>`; }
  for (let i = 0; i < 6; i++) { const [a, b] = at(20); stones += `<ellipse cx="${a}" cy="${b}" rx="${r.int(6, 10)}" ry="${r.int(4, 6)}" fill="#c9c3ae" stroke="#5c6b45" stroke-width="2"/>`; }
  return svg(s, s, `<rect width="${s}" height="${s}" fill="#79ab51"/>${patches}${tufts}${stones}${flowers}`);
}

/** A square of land with a road to each side that has one, and a shrine in the middle if it has one. */
function tile(t) {
  const u = 240, c = u / 2, r = rng(JSON.stringify(t).length * 31 + Object.values(t).join('').length);
  const ends = { up: [c, 0], down: [c, u], left: [0, c], right: [u, c] };
  const roads = Object.keys(ends).filter(k => t[k] === 'Road');
  const d = roads.map(k => `M${c} ${c}L${ends[k]}`).join('');
  let tufts = '';
  for (let i = 0; i < 9; i++) { const [a, b] = [r.int(16, u - 16), r.int(20, u - 12)]; if (Math.abs(a - c) < 40 || Math.abs(b - c) < 40) continue; tufts += `<path d="M${a} ${b}l-5-12M${a} ${b}l0-15M${a} ${b}l5-12" stroke="#3f7a2f" stroke-width="3" stroke-linecap="round"/>`; }
  return svg(u, u, `<rect width="${u}" height="${u}" fill="#7fb556"/><rect x="5" y="5" width="${u - 10}" height="${u - 10}" rx="10" fill="none" stroke="#5c9a45" stroke-width="5"/>${tufts}
    ${d ? `<path d="${d}" stroke="${K}" stroke-width="62" stroke-linecap="${roads.length === 1 ? 'round' : 'butt'}" fill="none"/><path d="${d}" stroke="#d9c08a" stroke-width="52" stroke-linecap="${roads.length === 1 ? 'round' : 'butt'}" fill="none"/>${roads.length > 1 ? `<circle cx="${c}" cy="${c}" r="26" fill="#d9c08a"/>` : ''}<path d="${d}" stroke="#b39a63" stroke-width="4" stroke-dasharray="10 14" fill="none"/>` : ''}
    ${t.shrine ? icon('shrine', c - 62, c - 66, 124) : ''}${grain(u, u, 'g', .16)}`);
}

/** A piece of farmland for a face: furrows under whatever is written on it. */
const field = () => svg(240, 240, `<rect width="240" height="240" fill="#8a6238"/>${[0, 1, 2, 3, 4, 5].map(i => `<path d="M-10 ${28 + i * 40}q65-22 130 0t130 0" fill="none" stroke="#5f3f22" stroke-width="12" stroke-linecap="round"/>`).join('')}<rect x="6" y="6" width="228" height="228" rx="14" fill="none" stroke="#5c9a45" stroke-width="12"/>${grain(240, 240, 'g', .2)}`);

// ── the games ────────────────────────────────────────────────────────────

const built = (game) => JSON.parse(fs.readFileSync(path.join(BUILT, `${game}.json`), 'utf8'));
const rows = (game, kind) => built(game).components.find(c => c.id === kind).items.map(i => i.props);
const named = (game, kind) => Object.fromEntries(rows(game, kind).map(p => [p.name.toLowerCase(), picture(p.name.toLowerCase())]));
const suits = (tint) => ({ red: picture('flame', tint ?? '#c23b33'), blue: picture('drop', tint ?? '#2f6fc2'), green: picture('leaf', tint ?? '#2f7d41') });
const tiles = (game) => Object.fromEntries(rows(game, 'tile').map((t, i) => [`tile-${i + 1}`, tile(t)]));
const theMap = (game, look) => { const b = built(game).boards[0]; return map(b.spaces, b.links, look); };

/** Each game: its colours (c1 ground, c2 second, c3 light), its back, and every picture it has beyond the cover. */
const GAMES = {
  'coin-or-power': { name: 'Coin or Power', font: 'poster', c1: '#6b2f24', c2: '#e3b62f', c3: '#ffe9b0', back: '#1e3d59', repeat: 'diamonds', icons: ['bell', 'coin', 'ember'], emblem: 'coin', more: g => ({ back: back(g), ...named('coin-or-power', 'item') }) },
  relay: { name: 'Relay', font: 'rounded', c1: '#16425b', c2: '#ffb454', c3: '#eaf4f8', back: '#d9513c', repeat: 'rings', icons: ['flame', 'drop', 'leaf'], tints: ['#e2552c', '#57a9e0', '#6fbf5a'], emblem: 'flag', more: g => ({ back: back(g, { round: true }), ...suits('#ffffff') }) },
  'gem-dash': { name: 'Gem Dash', font: 'poster', c1: '#2a2140', c2: '#43b5a0', c3: '#f1ecfb', back: '#3a2f57', icons: ['gem', 'gem', 'gem'], more: () => ({ gem: picture('gem'), field: ground(5, 5, 'stone') }) },
  tally: { name: 'Tally', font: 'slab', c1: '#2b3340', c2: '#c2553f', c3: '#eef1f5', back: '#c2553f', repeat: 'stripes', icons: ['flame', 'crown', 'drop'], tints: ['#e2552c', null, '#57a9e0'], emblem: 'crown', more: g => ({ back: back(g), ...Object.fromEntries(rows('tally', 'card2').map((c, i) => [`card-${i + 1}`, F.cardFace(g, { n: c.points, pip: c.colour === 'Red' ? 'flame' : 'drop', tint: c.colour === 'Red' ? '#c23b33' : '#2f6fc2' })])) }) },
  harvest: { name: 'Harvest', font: 'slab', c1: '#4f7a3a', c2: '#e3b62f', c3: '#fff7df', back: '#8a5a2b', repeat: 'weave', icons: ['carrot', 'squash', 'corn', 'wheat'], emblem: 'sack', more: g => ({ back: back(g, { square: true }), garden: ground(4, 4, 'soil'), ...named('harvest', 'crop') }) },
  hop: { name: 'Hop', font: 'rounded', c1: '#7a4a24', c2: '#e3b62f', c3: '#fff1d6', back: '#7a4a24', icons: ['stone', 'stone'], tints: ['#c23b33', '#2f6fc2'], more: () => ({ mat: ground(6, 6, 'wood') }) },
  lead: { name: 'Lead', font: 'classic', c1: '#1f5a41', c2: '#f0c75e', c3: '#f4efe0', back: '#8c2f39', repeat: 'diamonds', icons: ['flame', 'drop', 'leaf'], tints: ['#e2552c', '#57a9e0', '#8fd46a'], emblem: 'crown', more: g => ({ back: back(g), ...suits() }) },
  keeper: { name: 'Keeper', font: 'poster', c1: '#39424f', c2: '#7fd1c7', c3: '#eef1f5', back: '#39424f', icons: ['shield', 'chest', 'shield'], tints: ['#7fd1c7', null, '#c2553f'], more: g => ({ table: F.table({ name: g.name, wood: '#4a3526', rug: '#2f4a5a', trim: '#7fd1c7' }), hoard: F.table({ name: 'hoard', wood: '#5a3a22', rug: '#7a2e3a', trim: '#e3b62f' }) }) },
  offer: { name: 'Offer', font: 'classic', c1: '#7a5a3a', c2: '#8a3b1c', c3: '#f6eddb', back: '#5b3a29', repeat: 'scales', icons: ['vase', 'clock', 'globe'], emblem: 'hammer', more: g => ({ back: back(g), coin: picture('coin'), ...named('offer', 'item') }) },
  ring: { name: 'Ring', font: 'rounded', c1: '#b65f3c', c2: '#ffe08a', c3: '#fff5ea', back: '#2f4858', icons: ['coin', 'wheel', 'coin'], more: g => ({ board: F.loop(10, { name: g.name, font: g.font, ground: '#c9774f', dark: '#8f4426', lite: '#e39a6f', road: '#ecd9a8', start: '#ffe08a', stopA: '#f3e2c0', stopB: '#e6c79a' }, { middle: F.marketMiddle({ dark: '#8f4426' }) }), coin: picture('coin'), 'loop-1': F.coins(1), 'loop-2': F.coins(2), 'loop-3': F.coins(3) }) },
  reveal: { name: 'Reveal', font: 'poster', c1: '#3b1f1a', c2: '#ffb347', c3: '#fbeee0', back: '#1e3d59', repeat: 'rings', icons: ['moon', 'star', 'sun'], emblem: 'star', more: g => ({ back: back(g, { round: true }), ...Object.fromEntries([1, 2, 3, 4, 5].map(n => [`chip-${n}`, F.chipFace(g, n)])) }) },
  swap: { name: 'Swap', font: 'rounded', c1: '#2f6f6a', c2: '#f0c75e', c3: '#eef6e8', back: '#7a2e52', repeat: 'weave', icons: ['flame', 'leaf', 'drop'], tints: ['#e2552c', '#8fd46a', '#57a9e0'], emblem: 'sack', more: g => ({ back: back(g, { square: true }), ...suits('#ffffff') }) },
  mill: { name: 'Mill', font: 'slab', c1: '#8a6238', c2: '#e3b62f', c3: '#fff3d6', back: '#4f7a3a', repeat: 'weave', icons: ['wheat', 'wheel', 'barley'], emblem: 'wheat', more: g => ({ back: back(g, { square: true }), grain: picture('sack'), coin: picture('coin'), ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(n => [`plot-${n}`, F.plot(n)])) }) },
  reach: { name: 'Reach', font: 'classic', c1: '#2f5d8a', c2: '#e3b62f', c3: '#f6eddb', back: '#2f5d8a', icons: ['flag', 'wheel', 'flag'], tints: ['#c23b33', null, '#2f7d41'], more: () => ({ map: theMap('reach', {}), coin: picture('coin') }) },
  rounds: { name: 'Rounds', font: 'poster', c1: '#2b3340', c2: '#e3b62f', c3: '#f3f5f7', back: '#7a2e52', repeat: 'scales', icons: ['coin', 'jar', 'coin'], emblem: 'coin', more: g => ({ back: back(g), coin: picture('coin'), ...Object.fromEntries([1, 2, 3, 4].map(n => [`good-${n}`, F.good(g, n)])) }) },
  patch: { name: 'Patch', font: 'hand', c1: '#4f8f3a', c2: '#d9c08a', c3: '#fffdf6', back: '#4f7a3a', repeat: 'weave', icons: ['shrine', 'flag', 'shrine'], tints: [null, '#c23b33', null], emblem: 'shrine', more: g => ({ back: back(g, { square: true }), land: ground(5, 5, 'meadow', 9), ...tiles('patch') }) },
  pairs: { name: 'Pairs', font: 'classic', c1: '#2a2140', c2: '#f6a5c0', c3: '#f8f5ff', back: '#e0683f', repeat: 'stripes', icons: ['star', 'star'], emblem: 'star', more: g => ({ back: back(g), ...Object.fromEntries([['sun', '#d9762b', '#b3541a'], ['moon', '#6a7fd0', '#3f4f9a'], ['star', '#d9a520', '#9a6f10'], ['gem', null, '#2b8f8f'], ['crown', null, '#8a5a10'], ['flame', '#c23b33', '#9a2a24']].map(([pip, tint, ink], i) => [`card-${i + 1}`, F.cardFace(g, { n: i + 1, pip, tint, ink })])) }) },
  trail: { name: 'Trail', font: 'hand', c1: '#5c7a35', c2: '#e3b62f', c3: '#fffdf0', back: '#7a5230', repeat: 'scales', icons: ['foot', 'flag', 'foot'], tints: [null, '#c23b33', null], emblem: 'foot', more: g => ({ back: back(g), board: F.loop(12, { name: g.name, font: g.font, ground: '#6f9a45', dark: '#4d6a2c', lite: '#9fc56a', road: '#e6cf9a', start: '#ffd166', stopA: '#f3ead3', stopB: '#dfe8c0' }, { middle: F.trailMiddle() }), ...Object.fromEntries([1, 2, 3, 4, 5].map(n => [`card-${n}`, F.steps(g, n)])) }) },
  snatch: { name: 'Snatch', font: 'rounded', c1: '#1f2d5a', c2: '#f5c542', c3: '#eef1ff', back: '#1f2d5a', repeat: 'rings', icons: ['sun', 'moon', 'star'], emblem: 'star', more: g => ({ back: back(g, { square: true }), sun: picture('sun'), moon: picture('moon'), star: picture('star') }) },
  plots: { name: 'Plots', font: 'slab', c1: '#7a5230', c2: '#8fce5a', c3: '#fff7e6', back: '#4f7a3a', repeat: 'weave', icons: ['corn', 'root', 'bean'], emblem: 'sack', more: g => ({ back: back(g, { round: true }), corn: picture('corn'), bean: picture('bean'), root: picture('root'), plot: ground(3, 3, 'soil', 11) }) },
  lines: { name: 'Lines', font: 'poster', c1: '#16425b', c2: '#ffb454', c3: '#eaf4f8', back: '#16425b', icons: ['wheel', 'flag', 'wheel'], tints: [null, '#ffb454', null], more: () => ({ map: theMap('lines', { sea: '#2f6f8f', land: '#c9b877', tree: '#7a8f4a', clear: '#f3e6c0', port: true, roof: '#16425b' }), coin: picture('coin'), 'map-1': F.coins(1), 'map-2': F.coins(2) }) },
  spread: { name: 'Spread', font: 'hand', c1: '#3f7a5a', c2: '#d9c08a', c3: '#fffdf6', back: '#7a5230', repeat: 'diamonds', icons: ['flag', 'wheel', 'flag'], tints: ['#2f6fc2', null, '#c23b33'], emblem: 'wheel', more: g => ({ back: back(g, { square: true }), meadow: meadow(), ...tiles('spread') }) },
};

(async () => {
  const wanted = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><style>${FONTS}html,body{margin:0;background:transparent}</style><body></body>`);
  await page.evaluate(() => document.fonts.ready);
  for (const [game, g] of Object.entries(GAMES)) {
    if (wanted.length && !wanted.includes(game)) continue;
    const pictures = { cover: cover(g), ...g.more(g) };
    fs.mkdirSync(path.join(OUT, game), { recursive: true });
    let total = 0;
    for (const [name, source] of Object.entries(pictures)) {
      // The SVG is laid out in the page (so the bundled typefaces are used), photographed, then packed as WebP.
      const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(source);
      await page.setViewportSize({ width: +w, height: +h });
      await page.evaluate((s) => { document.body.innerHTML = s; }, source);
      await page.evaluate(() => Promise.all([...document.fonts].map(f => f.load())));
      const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: +w, height: +h } });
      const webp = await page.evaluate(async ([data, q]) => {
        const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
        return c.toDataURL('image/webp', q).split(',')[1];
      }, [png.toString('base64'), +w > 600 ? 0.72 : 0.82]);
      const bytes = Buffer.from(webp, 'base64');
      fs.writeFileSync(path.join(OUT, game, `${name}.webp`), bytes);
      total += bytes.length;
    }
    console.log(`${game}: ${Object.keys(pictures).length} pictures, ${(total / 1024).toFixed(0)} KB`);
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
