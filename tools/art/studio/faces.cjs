// Printed faces and boards for the Studio games' art: playing cards with indices and pips, chips, illustrated tiles, a ring
// of stops to walk round, a table to play on. All original, all drawn here as SVG. make.cjs photographs them.
const { rng } = require('../lib.cjs');
const { icon, K } = require('./icons.cjs');

const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const grain = (w, h, id = 'g', strength = 0.16) => `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${strength} 0"/></filter><rect width="${w}" height="${h}" filter="url(#${id})"/>`;
const mix = (a, b, t) => { const p = (c) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); const [x, y] = [p(a), p(b)]; return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const FACE = { poster: ['oswald', 600], slab: ['zilla-slab', 700], classic: ['cormorant-garamond', 700], rounded: ['nunito', 800], hand: ['patrick-hand', 400] };
const type = (g) => { const [fam, weight] = FACE[g.font] ?? FACE.slab; return `font-family="${fam}" font-weight="${weight}"`; };

/** Where the pips of a card of each count sit: across (0 left, 1 middle, 2 right) and down (0 to 1). */
const PIPS = {
  1: [[1, .5]], 2: [[1, .1], [1, .9]], 3: [[1, .1], [1, .5], [1, .9]], 4: [[0, .1], [2, .1], [0, .9], [2, .9]], 5: [[0, .1], [2, .1], [1, .5], [0, .9], [2, .9]],
  6: [[0, .1], [2, .1], [0, .5], [2, .5], [0, .9], [2, .9]], 7: [[0, .1], [2, .1], [1, .3], [0, .5], [2, .5], [0, .9], [2, .9]],
  8: [[0, .1], [2, .1], [1, .3], [0, .5], [2, .5], [1, .7], [0, .9], [2, .9]],
  9: [[0, .08], [2, .08], [0, .36], [2, .36], [1, .5], [0, .64], [2, .64], [0, .92], [2, .92]],
  10: [[0, .08], [2, .08], [1, .22], [0, .36], [2, .36], [0, .64], [2, .64], [1, .78], [0, .92], [2, .92]],
};

/**
 * A playing card: paper, a ruled border in the suit's colour, its number and suit in two corners, and that many suit marks
 * laid out as cards lay them. `pip` is an icon; `tint` its colour (null keeps the icon's own).
 */
function cardFace(g, { n, pip, tint, ink, paper = '#fbf6e9', title }) {
  const [w, h] = [300, 420];
  const colour = ink ?? tint ?? K;
  const index = `<text x="40" y="66" text-anchor="middle" ${type(g)} font-size="58" fill="${colour}">${n}</text>${icon(pip, 22, 74, 36, { tint })}`;
  const size = n > 8 ? 54 : n > 6 ? 60 : n === 1 ? 150 : 70;
  const [x0, x1, y0, y1] = [106, 194, 92, 328];
  const pips = (PIPS[n] ?? PIPS[1]).map(([cx, cy]) => {
    const [x, y] = [n === 1 ? w / 2 : x0 + (x1 - x0) * cx / 2, y0 + (y1 - y0) * cy];
    return icon(pip, x - size / 2, y - size / 2, size, { tint, rotate: cy > .5 ? 180 : 0 });
  }).join('');
  return svg(w, h, `<defs><clipPath id="c"><rect width="${w}" height="${h}" rx="22"/></clipPath></defs><g clip-path="url(#c)">
    <rect width="${w}" height="${h}" fill="${paper}"/>
    <rect x="11" y="11" width="${w - 22}" height="${h - 22}" rx="15" fill="none" stroke="${colour}" stroke-width="4"/>
    <rect x="19" y="19" width="${w - 38}" height="${h - 38}" rx="10" fill="none" stroke="${colour}" stroke-width="1.5" opacity=".6"/>
    <rect x="70" y="58" width="${w - 140}" height="${h - 116}" rx="14" fill="${mix(paper, colour, .07)}" stroke="${colour}" stroke-width="1.5" opacity=".9"/>
    ${pips}${index}<g transform="rotate(180 ${w / 2} ${h / 2})">${index}</g>
    ${title ? `<text x="${w / 2}" y="${h - 30}" text-anchor="middle" ${type(g)} font-size="24" fill="${colour}" letter-spacing="3">${title}</text>` : ''}
    ${grain(w, h, 'g', .1)}</g>`);
}

/** What is printed on a chip, over whatever colour the chip is: inlays round its rim, a ring, and its number among stars. */
function chipFace(g, n) {
  const c = 120;
  let inlays = '', stars = '';
  for (let i = 0; i < 8; i++) inlays += `<path d="M${c - 15} 3h30l-5 27h-20z" fill="#fff" opacity=".85" stroke="${K}" stroke-width="2.5" stroke-linejoin="round" transform="rotate(${i * 45} ${c} ${c})"/>`;
  for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI - Math.PI / 2; stars += icon('star', c + 62 * Math.cos(a) - 11, c + 62 * Math.sin(a) - 11, 22, { tint: '#ffe08a' }); }
  return svg(240, 240, `${inlays}<circle cx="${c}" cy="${c}" r="84" fill="#000" opacity=".28"/><circle cx="${c}" cy="${c}" r="84" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="2 9" stroke-linecap="round"/>
    <circle cx="${c}" cy="${c}" r="45" fill="#fffaf0" stroke="${K}" stroke-width="4"/>${stars}
    <text x="${c}" y="${c + 23}" text-anchor="middle" ${type(g)} font-size="66" fill="${K}">${n}</text>`);
}

/** A die face: the pips of 1 to 6. */
function dieFace(n, x, y, s, fill = '#fffaf0') {
  const at = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[n] ?? [];
  return `<rect x="${x}" y="${y + s * .06}" width="${s}" height="${s}" rx="${s * .2}" fill="#000" opacity=".3"/><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * .2}" fill="${fill}" stroke="${K}" stroke-width="3.5"/>`
    + at.map(i => `<circle cx="${x + s * (.24 + .26 * (i % 3))}" cy="${y + s * (.24 + .26 * Math.floor(i / 3))}" r="${s * .095}" fill="${K}"/>`).join('');
}

/** A farm plot seen from above: its own crop in rows, a hedge, and the die face that makes it yield. */
function plot(n) {
  const u = 240, r = rng(n * 17 + 3);
  const crop = [null, ['wheat', '#b98a3a', '#8a6238'], ['barley', '#c9a24a', '#7a5a30'], ['oat', '#a9b05a', '#6f7a35'], ['rye', '#b07a4a', '#6f4a2a'], ['corn', '#7fae4a', '#4f7a3a'], ['squash', '#8fb85a', '#5a7f35']][n] ?? ['wheat', '#b98a3a', '#8a6238'];
  let rows = '', plants = '';
  for (let i = 0; i < 5; i++) rows += `<path d="M14 ${40 + i * 40}q53-${10 + n * 2} 106 0t106 0" fill="none" stroke="${crop[2]}" stroke-width="13" stroke-linecap="round" opacity=".8"/>`;
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    if (row === 2 && col === 2) continue;
    plants += icon(crop[0], 14 + col * 74 + r.int(-5, 5), 6 + row * 72 + r.int(-4, 4), 66);
  }
  return svg(u, u, `<rect width="${u}" height="${u}" fill="${crop[1]}"/>${rows}${plants}
    <rect x="5" y="5" width="${u - 10}" height="${u - 10}" rx="12" fill="none" stroke="#3f6b2f" stroke-width="10"/><rect x="5" y="5" width="${u - 10}" height="${u - 10}" rx="12" fill="none" stroke="#7fb556" stroke-width="4" stroke-dasharray="10 7"/>
    <path d="M194 236v-40" stroke="${K}" stroke-width="7" stroke-linecap="round"/>${dieFace(n, 160, 150, 68)}${grain(u, u, 'g', .16)}`);
}

/** Goods on a market shelf, dearer ones richer, with a price tag of that many coins. */
function good(g, worth) {
  const [w, h] = [420, 300];
  const [thing, cloth, name] = [null, ['jar', '#3f6f8f', 'PRESERVES'], ['sack', '#7a8f4a', 'GRAIN'], ['vase', '#8f4a6a', 'POTTERY'], ['chest', '#8f6a2a', 'TREASURE']][worth] ?? ['jar', '#3f6f8f', 'GOODS'];
  let coins = '';
  for (let i = 0; i < worth; i++) coins += icon('coin', 318 - (worth - 1) * 13 + i * 26, 196, 46);
  return svg(w, h, `<defs><clipPath id="c"><rect width="${w}" height="${h}" rx="22"/></clipPath><linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(cloth, '#ffffff', .25)}"/><stop offset="1" stop-color="${mix(cloth, '#000000', .2)}"/></linearGradient></defs><g clip-path="url(#c)">
    <rect width="${w}" height="${h}" fill="url(#wall)"/>
    ${[0, 1, 2, 3, 4, 5, 6].map(i => `<path d="M${i * 70 - 20} 0l70 0-18 58q-17 16-34 0z" fill="${i % 2 ? '#fffaf0' : mix(cloth, '#000000', .35)}" stroke="${K}" stroke-width="3" stroke-linejoin="round"/>`).join('')}
    <rect y="226" width="${w}" height="74" fill="#8a5a2b"/><path d="M0 226h${w}" stroke="${K}" stroke-width="4"/><path d="M0 250h${w}M0 276h${w}" stroke="#5f3f1f" stroke-width="3" opacity=".6"/>
    <ellipse cx="150" cy="230" rx="92" ry="12" fill="#000" opacity=".3"/>${icon(thing, 62, 62, 176)}
    <g transform="rotate(-6 340 200)"><path d="M262 150h156v112h-156l-22-56z" fill="#fffaf0" stroke="${K}" stroke-width="4" stroke-linejoin="round"/><circle cx="262" cy="206" r="7" fill="${cloth}" stroke="${K}" stroke-width="3"/>
      <text x="344" y="190" text-anchor="middle" ${type(g)} font-size="30" fill="${K}" letter-spacing="2">WORTH ${worth}</text>${coins}</g>
    <text x="24" y="${h - 20}" ${type(g)} font-size="24" fill="#fff3d6" letter-spacing="3">${name}</text>
    <rect x="7" y="7" width="${w - 14}" height="${h - 14}" rx="16" fill="none" stroke="${K}" stroke-width="4"/>${grain(w, h, 'g', .14)}</g>`);
}

/** A walking card: a path over the hills with that many footprints on it, and the number in two corners. */
function steps(g, n) {
  const [w, h] = [300, 420];
  let feet = '';
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? .5 : i / (n - 1), y = 330 - t * 190, x = 150 + Math.sin(t * Math.PI * 1.6 + .4) * 42 + (i % 2 ? 20 : -20);
    feet += icon('foot', x - 24, y - 24, 48, { rotate: Math.cos(t * Math.PI * 1.6 + .4) * 30 + (i % 2 ? 8 : -8) });
  }
  const index = `<circle cx="44" cy="46" r="29" fill="#fffdf0" stroke="${K}" stroke-width="4"/><text x="44" y="63" text-anchor="middle" ${type(g)} font-size="46" fill="${K}">${n}</text>`;
  return svg(w, h, `<defs><clipPath id="c"><rect width="${w}" height="${h}" rx="22"/></clipPath><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fd3e8"/><stop offset="1" stop-color="#e8f3d0"/></linearGradient></defs><g clip-path="url(#c)">
    <rect width="${w}" height="${h}" fill="url(#sky)"/><circle cx="232" cy="70" r="30" fill="#ffd166" stroke="${K}" stroke-width="3"/>
    <path d="M-10 190l70-74 54 50 46-70 60 62 50-38 40 44v60H-10z" fill="#8fa3a8" stroke="${K}" stroke-width="3.5" stroke-linejoin="round"/><path d="M60 116l-14 26 16-8 12 14zM160 96l-16 28 18-10 14 16z" fill="#fff" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M-10 196q80-36 160-6t160-10v250H-10z" fill="#7fb556" stroke="${K}" stroke-width="3.5"/>
    <path d="M110 430C80 360 240 330 190 270S90 230 150 180" fill="none" stroke="${K}" stroke-width="86" stroke-linecap="round"/><path d="M110 430C80 360 240 330 190 270S90 230 150 180" fill="none" stroke="#e6cf9a" stroke-width="78" stroke-linecap="round"/>
    ${[[40, 250], [262, 300], [250, 220], [36, 350]].map(([x, y]) => `<path d="M${x} ${y - 30}l18 34h-36z" fill="#3f7a3a" stroke="${K}" stroke-width="3" stroke-linejoin="round"/><path d="M${x} ${y + 4}v10" stroke="${K}" stroke-width="4"/>`).join('')}
    ${feet}${index}<g transform="rotate(180 ${w / 2} ${h / 2})">${index}</g>
    <rect x="7" y="7" width="${w - 14}" height="${h - 14}" rx="16" fill="none" stroke="${K}" stroke-width="4"/>${grain(w, h, 'g', .13)}</g>`);
}

/**
 * A board to walk round: `count` stops on a ring, laid exactly where the engine lays a loop's spaces (clockwise from the
 * bottom, the picture 1.6 wide to 1 high), a road through them, and a scene in the middle. `stop(i)` may draw on a stop.
 */
function loop(count, g, { middle = '', stop = () => '', startWord = 'START' } = {}) {
  const [w, h] = [1600, 1000];
  const side = Math.min(22, 270 / count), [sw, sh] = [side / 1.6 * 16, side * 10];
  const [rx, ry] = [(50 - side / 1.6 / 2 - 1) * 16, (50 - side / 2 - 1) * 10];
  const at = (i) => { const a = Math.PI / 2 + 2 * Math.PI * i / count; return [800 + rx * Math.cos(a), 500 + ry * Math.sin(a), a]; };
  const r = rng(count * 7 + g.name.length);
  let stops = '', arrows = '', specks = '';
  for (let i = 0; i < 260; i++) specks += `<circle cx="${r.int(0, w)}" cy="${r.int(0, h)}" r="${r.int(2, 7)}" fill="${r() < .5 ? g.dark : g.lite}" opacity=".35"/>`;
  for (let i = 0; i < count; i++) {
    const [x, y] = at(i), [nx, ny] = at(i + .5);
    const a2 = Math.atan2(at(i + .51)[1] - at(i + .49)[1], at(i + .51)[0] - at(i + .49)[0]) * 180 / Math.PI;
    stops += `<rect x="${x - sw / 2 + 5}" y="${y - sh / 2 + 13}" width="${sw - 10}" height="${sh - 10}" rx="26" fill="#000" opacity=".3"/>
      <rect x="${x - sw / 2 + 5}" y="${y - sh / 2 + 5}" width="${sw - 10}" height="${sh - 10}" rx="26" fill="${i === 0 ? g.start : i % 2 ? g.stopA : g.stopB}" stroke="${K}" stroke-width="5"/>
      <rect x="${x - sw / 2 + 17}" y="${y - sh / 2 + 17}" width="${sw - 34}" height="${sh - 34}" rx="16" fill="none" stroke="#fff" stroke-width="3" opacity=".45" stroke-dasharray="4 9" stroke-linecap="round"/>
      ${i === 0 ? `<text x="${x}" y="${y - sh / 2 + 52}" text-anchor="middle" ${type(g)} font-size="32" fill="${K}" letter-spacing="3">${startWord}</text>` : ''}${stop(i, x, y, sw, sh)}`;
    if (Math.hypot(at(i + 1)[0] - x, at(i + 1)[1] - y) > Math.hypot(sw, sh) * .78) arrows += `<path d="M-13-15L13 0-13 15z" fill="#fff" stroke="${K}" stroke-width="3.5" stroke-linejoin="round" transform="translate(${nx} ${ny}) rotate(${a2})"/>`;
  }
  return svg(w, h, `<rect width="${w}" height="${h}" fill="${g.ground}"/>${specks}
    <ellipse cx="800" cy="508" rx="${rx}" ry="${ry}" fill="none" stroke="#000" stroke-width="150" opacity=".22"/>
    <ellipse cx="800" cy="500" rx="${rx}" ry="${ry}" fill="none" stroke="${K}" stroke-width="150"/><ellipse cx="800" cy="500" rx="${rx}" ry="${ry}" fill="none" stroke="${g.road}" stroke-width="138"/>
    <ellipse cx="800" cy="500" rx="${rx}" ry="${ry}" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="26 26" opacity=".5"/>
    ${middle}${stops}${arrows}${grain(w, h, 'g', .17)}`);
}

/** The middle of a market ring: a fountain of coins among stalls. */
const marketMiddle = (g) => {
  const stall = (x, y, c) => `<g transform="translate(${x} ${y})"><rect x="-70" y="0" width="140" height="70" fill="#b07a3f" stroke="${K}" stroke-width="4"/>${[0, 1, 2, 3].map(i => `<path d="M${-80 + i * 40} -44h40l-6 44q-14 14-28 0z" fill="${i % 2 ? '#fffaf0' : c}" stroke="${K}" stroke-width="3.5" stroke-linejoin="round"/>`).join('')}</g>`;
  return `<ellipse cx="800" cy="520" rx="330" ry="190" fill="${g.dark}" opacity=".35"/>${stall(560, 430, '#c2553f')}${stall(1040, 430, '#2f6fc2')}${stall(620, 590, '#2f7d41')}${stall(980, 590, '#e3b62f')}
    <ellipse cx="800" cy="560" rx="150" ry="52" fill="#8b93a3" stroke="${K}" stroke-width="5"/><ellipse cx="800" cy="552" rx="126" ry="38" fill="#57a9e0" stroke="${K}" stroke-width="4"/>
    <rect x="786" y="440" width="28" height="112" fill="#b5bec8" stroke="${K}" stroke-width="4"/>${icon('coin', 730, 330, 140)}
    ${icon('coin', 690, 520, 50)}${icon('coin', 860, 528, 44)}${icon('jar', 520, 440, 64)}${icon('sack', 1010, 446, 60)}${icon('vase', 590, 604, 56)}${icon('bell', 950, 600, 56)}`;
};

/** The middle of a country trail: a lake, hills, a camp. */
const trailMiddle = () => {
  const tree = (x, y, s = 1) => `<path d="M${x} ${y - 46 * s}l${26 * s} ${50 * s}h${-52 * s}z" fill="#3f7a3a" stroke="${K}" stroke-width="4" stroke-linejoin="round"/><path d="M${x} ${y + 4 * s}v${14 * s}" stroke="${K}" stroke-width="5"/>`;
  return `<path d="M450 560L610 350l70 80 60-110 90 120 60-60 190 180z" fill="#8fa3a8" stroke="${K}" stroke-width="5" stroke-linejoin="round"/><path d="M610 350l-22 40 24-12 20 22zM740 320l-22 40 24-12 20 22z" fill="#fff" stroke="${K}" stroke-width="3.5" stroke-linejoin="round"/>
    <ellipse cx="800" cy="610" rx="230" ry="74" fill="#57a9e0" stroke="${K}" stroke-width="5"/><path d="M680 600q14-10 28 0t28 0M820 630q14-10 28 0t28 0M760 584q14-10 28 0t28 0" fill="none" stroke="#fff" stroke-width="4" opacity=".7"/>
    ${[[470, 560], [520, 640], [1090, 520], [1140, 610], [1060, 680], [560, 700], [1010, 420]].map(([x, y], i) => tree(x, y, 1 + (i % 3) * .15)).join('')}
    <path d="M900 470l44 70h-88z" fill="#e0683f" stroke="${K}" stroke-width="4" stroke-linejoin="round"/><path d="M900 470v70" stroke="${K}" stroke-width="3"/>${icon('flame', 962, 500, 44, { tint: '#f5a83a' })}${icon('flag', 760, 250, 90, { tint: '#c23b33' })}`;
};

/** Coins lying on the lower part of a square, to mark what a space pays. */
function coins(n) {
  let s = '';
  for (let i = 0; i < n; i++) s += icon('coin', 120 - (n * 44 + 8) / 2 + i * 44, 158 - (i % 2) * 8, 60);
  return svg(240, 240, `<ellipse cx="120" cy="214" rx="${22 + n * 22}" ry="9" fill="#000" opacity=".28"/>${s}`);
}

/** A table to play on: boards of dark wood, a rug of the game's colour with a border, and lamplight in the middle. */
function table(g) {
  const [w, h] = [1600, 1000], r = rng(g.name.length * 11);
  let planks = '';
  for (let i = 0; i < 9; i++) { const y = i * 112; planks += `<rect y="${y}" width="${w}" height="110" fill="${mix(g.wood, '#000000', r.range(0, .18))}"/><path d="M${r.int(100, 1500)} ${y}v110" stroke="#000" stroke-width="3" opacity=".35"/><path d="M0 ${y + r.int(30, 80)}q400-${r.int(4, 18)} 800 0t800 0" fill="none" stroke="#000" stroke-width="2" opacity=".15"/>`; }
  return svg(w, h, `<defs><radialGradient id="lamp" cx=".5" cy=".45" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient></defs>
    ${planks}<rect x="70" y="60" width="${w - 140}" height="${h - 120}" rx="34" fill="#000" opacity=".35" transform="translate(0 10)"/>
    <rect x="70" y="60" width="${w - 140}" height="${h - 120}" rx="34" fill="${g.rug}" stroke="${K}" stroke-width="5"/>
    <rect x="96" y="86" width="${w - 192}" height="${h - 172}" rx="22" fill="none" stroke="${g.trim}" stroke-width="8"/><rect x="114" y="104" width="${w - 228}" height="${h - 208}" rx="14" fill="none" stroke="${g.trim}" stroke-width="2.5" stroke-dasharray="14 10"/>
    ${[[130, 120], [w - 130, 120], [130, h - 120], [w - 130, h - 120]].map(([x, y]) => `<path d="M${x} ${y - 20}l20 20-20 20-20-20z" fill="${g.trim}" stroke="${K}" stroke-width="3" stroke-linejoin="round"/>`).join('')}
    <rect width="${w}" height="${h}" fill="url(#lamp)"/>${grain(w, h, 'g', .2)}`);
}

module.exports = { cardFace, chipFace, plot, good, steps, loop, marketMiddle, trailMiddle, coins, table, dieFace };
