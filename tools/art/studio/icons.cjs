// Original flat icons for the Studio games' art, each drawn in a 100 x 100 box. Nothing here is traced from or modelled on a published game.
const K = '#2b2118'; // the ink every icon is outlined in
const o = `stroke="${K}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"`;
const thin = `stroke="${K}" stroke-width="2.2" stroke-linecap="round" fill="none"`;
const shine = (d) => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>`;

/** A stalk of grain: `n` pairs of kernels up a stem; `awn` adds whiskers. */
function grain(fill, n, { awn = false, round = false, lean = 0 } = {}) {
  let s = `<g transform="rotate(${lean} 50 92)"><path d="M50 94V30" ${thin}/><path d="M50 78c-9-2-14-8-16-15M50 84c8-2 13-7 15-13" ${thin} stroke="#4f7a3a"/>`;
  for (let i = 0; i < n; i++) {
    const y = 58 - i * (44 / n), r = round ? 5.5 : 4.2, h = round ? 6.5 : 8.5;
    s += `<ellipse cx="${50 - 6.5}" cy="${y}" rx="${r}" ry="${h}" transform="rotate(-28 ${50 - 6.5} ${y})" fill="${fill}" ${o} stroke-width="2.4"/>`
      + `<ellipse cx="${50 + 6.5}" cy="${y}" rx="${r}" ry="${h}" transform="rotate(28 ${50 + 6.5} ${y})" fill="${fill}" ${o} stroke-width="2.4"/>`;
    if (awn) s += `<path d="M${50 - 9} ${y - 6}l-7-12M${50 + 9} ${y - 6}l7-12" ${thin} stroke-width="1.5"/>`;
  }
  return s + `<ellipse cx="50" cy="${12 + (round ? 2 : 0)}" rx="4.4" ry="8" fill="${fill}" ${o} stroke-width="2.4"/></g>`;
}
function gear() {
  let teeth = '';
  for (let i = 0; i < 8; i++) teeth += `<rect x="43" y="6" width="14" height="18" rx="2.5" transform="rotate(${i * 45} 50 50)" fill="#9aa3ad" ${o}/>`;
  return `${teeth}<circle cx="50" cy="50" r="30" fill="#b5bec8" ${o}/><circle cx="50" cy="50" r="11" fill="#5d6670" ${o}/>${shine('M30 40a22 22 0 0 1 14-12')}`;
}
function star(points, R, r, fill) {
  let d = '';
  for (let i = 0; i < points * 2; i++) { const a = (Math.PI * i) / points - Math.PI / 2, q = i % 2 ? r : R; d += `${i ? 'L' : 'M'}${(50 + q * Math.cos(a)).toFixed(1)} ${(50 + q * Math.sin(a)).toFixed(1)}`; }
  return `<path d="${d}Z" fill="${fill}" ${o}/>`;
}

const ICONS = {
  acorn: `<path d="M27 46c0 26 12 42 23 46 11-4 23-20 23-46z" fill="#c58a45" ${o}/><path d="M22 46c0-15 12-24 28-24s28 9 28 24z" fill="#7a5230" ${o}/><path d="M50 22c0-7 3-11 8-13" ${thin} stroke-width="3.2"/><path d="M32 36h36M28 42h44" ${thin} stroke-width="1.6" stroke-opacity=".5"/>${shine('M36 56c1 12 5 20 10 26')}`,
  bell: `<path d="M50 14c-17 0-24 14-24 31 0 12-4 19-10 25h68c-6-6-10-13-10-25 0-17-7-31-24-31z" fill="#e3b62f" ${o}/><circle cx="50" cy="80" r="8" fill="#b9861c" ${o}/><circle cx="50" cy="12" r="5" fill="#b9861c" ${o}/><path d="M22 62h56" ${thin}/>${shine('M36 30c-3 6-4 13-4 20')}`,
  candle: `<rect x="36" y="42" width="28" height="46" rx="4" fill="#f3ead3" ${o}/><path d="M36 52c7 5 9-3 14 2s8 2 14-2" ${thin}/><path d="M50 42v-8" ${thin} stroke-width="3"/><path d="M50 8c9 10 12 16 8 23-3 5-13 5-16 0-4-7 0-13 8-23z" fill="#f29a2e" ${o}/><path d="M50 20c4 5 4 8 2 11-1 2-5 2-6 0-2-3 0-6 4-11z" fill="#ffe07a"/><rect x="28" y="86" width="44" height="8" rx="3" fill="#8a6d3b" ${o}/>`,
  drum: `<path d="M18 34v36c0 9 14 16 32 16s32-7 32-16V34z" fill="#c2553f" ${o}/><ellipse cx="50" cy="34" rx="32" ry="14" fill="#f3e3c2" ${o}/><path d="M18 40l16 34 16-30 16 30 16-34" ${thin}/><path d="M62 10l-16 22M80 14l-20 18" ${thin} stroke-width="4"/>`,
  ember: `<path d="M50 6c4 16 24 26 24 50 0 18-11 32-24 32S26 74 26 56c0-12 6-18 10-28 3 8 6 10 9 12 0-12 1-22 5-34z" fill="#e2552c" ${o}/><path d="M50 46c2 8 11 13 11 24 0 8-5 14-11 14s-11-6-11-14c0-9 8-12 11-24z" fill="#ffc94a" ${o} stroke-width="2.4"/>`,
  flask: `<path d="M40 10h20v26l18 34c5 10-2 20-12 20H34c-10 0-17-10-12-20l18-34z" fill="#dff1f4" ${o}/><path d="M29 62h42l7 13c3 7-2 13-9 13H31c-7 0-12-6-9-13z" fill="#57b8a5" ${o} stroke-width="2.4"/><rect x="36" y="6" width="28" height="8" rx="3" fill="#b5bec8" ${o}/><circle cx="44" cy="74" r="3" fill="#fff" fill-opacity=".7"/><circle cx="56" cy="80" r="2" fill="#fff" fill-opacity=".7"/>`,
  gear: gear(),
  harp: `<path d="M26 90V20c0-8 8-12 14-8 14 9 30 12 38 6-2 22-10 50-34 72z" fill="none" stroke="${K}" stroke-width="13" stroke-linejoin="round"/><path d="M26 90V20c0-8 8-12 14-8 14 9 30 12 38 6-2 22-10 50-34 72z" fill="none" stroke="#d9a520" stroke-width="7" stroke-linejoin="round"/><path d="M36 24v58M46 28v46M56 30v34M66 30v20" ${thin} stroke-width="1.8"/>`,
  ink: `<path d="M26 54h40v28c0 5-4 8-8 8H34c-4 0-8-3-8-8z" fill="#31506e" ${o}/><rect x="34" y="42" width="24" height="12" rx="2" fill="#5d7fa3" ${o}/><path d="M88 8C70 14 58 28 50 50l6 3C68 38 80 26 88 8z" fill="#f3ead3" ${o}/><path d="M50 50l-4 12" ${thin} stroke-width="3"/>${shine('M32 62v16')}`,
  jar: `<path d="M26 34c-4 6-6 12-6 22 0 22 8 34 30 34s30-12 30-34c0-10-2-16-6-22z" fill="#c9e2e8" ${o}/><rect x="28" y="20" width="44" height="14" rx="4" fill="#b07a3f" ${o}/><rect x="34" y="10" width="32" height="12" rx="4" fill="#c58a45" ${o}/><path d="M22 58h56" ${thin} stroke-opacity=".4"/>${shine('M30 46c-2 8-2 18 1 26')}`,
  kite: `<path d="M50 6l28 34-28 44-28-44z" fill="#d9513c" ${o}/><path d="M50 6v78M22 40h56" ${thin}/><path d="M50 6l28 34H50z" fill="#f0c75e" ${o} stroke-width="2.2"/><path d="M50 84c-6 4 6 6 0 10" ${thin}/><path d="M44 90l12 2" ${thin} stroke="#2f6fc2" stroke-width="4"/>`,
  lamp: `<path d="M34 34h32l6 44H28z" fill="#ffe08a" ${o}/><path d="M38 34c0-10 5-16 12-16s12 6 12 16z" fill="#5d6670" ${o}/><rect x="24" y="78" width="52" height="12" rx="3" fill="#5d6670" ${o}/><path d="M50 18c0-8 10-8 10-2" ${thin} stroke-width="3"/><path d="M50 44c5 7 7 11 4 16-2 3-6 3-8 0-3-5 0-9 4-16z" fill="#f29a2e" ${o} stroke-width="2.2"/><path d="M34 34l-6 44M66 34l6 44M50 34v44" ${thin} stroke-opacity=".35"/>`,
  wheat: grain('#e3b62f', 5, { awn: true }),
  barley: grain('#d9c06a', 6, { awn: true, lean: 8 }),
  oat: grain('#e8d9a0', 4, { round: true, lean: -8 }),
  rye: grain('#b08a4a', 7),
  corn: `<path d="M50 8c12 0 18 22 18 44S60 90 50 90 32 74 32 52 38 8 50 8z" fill="#f0c33c" ${o}/><path d="M40 20v60M50 12v76M60 20v60M34 34h32M33 48h34M34 62h32M38 76h24" ${thin} stroke-width="1.6" stroke-opacity=".55"/><path d="M50 94C30 90 22 70 24 46c8 10 14 22 14 40zM50 94c20-4 28-24 26-48-8 10-14 22-14 40z" fill="#5c9a45" ${o}/>`,
  bean: `<path d="M30 20c16-8 30 6 26 22-2 8-10 10-10 20 0 12-10 22-22 18S8 60 14 46c3-8 6-20 16-26z" fill="#9c4a3a" ${o} transform="translate(8 0)"/><path d="M62 30c14-2 22 10 18 24-2 7-8 9-9 17-1 10-10 16-19 12" fill="#c2705c" ${o}/>${shine('M30 36c-6 8-8 18-6 28')}`,
  squash: `<path d="M50 28c-26 0-38 14-38 32s14 30 38 30 38-12 38-30-12-32-38-32z" fill="#e58a2b" ${o}/><path d="M50 28c-12 6-16 20-16 32s4 24 16 30M50 28c12 6 16 20 16 32s-4 24-16 30" ${thin}/><path d="M46 28c0-8 2-14 8-18l6 4c-4 4-5 8-5 14z" fill="#5c7a35" ${o}/>${shine('M22 50c-2 8-1 16 3 22')}`,
  pea: `<path d="M8 40c20 34 56 40 84 14-10 30-64 36-84-14z" fill="#4f8f3a" ${o}/><path d="M10 42c22 22 54 26 80 12" fill="none" ${o}/><circle cx="32" cy="56" r="9" fill="#8fce5a" ${o}/><circle cx="52" cy="62" r="10" fill="#8fce5a" ${o}/><circle cx="72" cy="58" r="9" fill="#8fce5a" ${o}/><path d="M8 40c-2-8 2-14 8-16" ${thin} stroke-width="3"/>`,
  leek: `<path d="M42 92h16V44H42z" fill="#f4f1e2" ${o}/><path d="M42 48c-2-18-12-28-22-36 16 2 26 12 30 30zM58 48c2-18 12-28 22-36-16 2-26 12-30 30z" fill="#5c9a45" ${o}/><path d="M50 46V10" stroke="${K}" stroke-width="10" stroke-linecap="round"/><path d="M50 46V10" stroke="#7fb85a" stroke-width="5" stroke-linecap="round"/><path d="M44 92c-2 4-4 4-6 6M50 92v6M56 92c2 4 4 4 6 6" ${thin} stroke-width="1.8"/>`,
  carrot: `<path d="M34 36c10-8 24-8 32 0-2 22-8 42-16 58-8-16-14-36-16-58z" fill="#ee7f2d" ${o}/><path d="M40 50h12M44 64h10M46 76h6" ${thin} stroke-width="1.8"/><path d="M50 34c-2-12-10-20-18-24 0 10 4 18 12 24zM50 34c2-12 10-20 18-24 0 10-4 18-12 24zM50 34V8" fill="#4f8f3a" ${o}/>`,
  vase: `<path d="M38 10h24v10c0 8 16 18 16 38 0 18-12 32-28 32S22 76 22 58c0-20 16-30 16-38z" fill="#3f7fa8" ${o}/><path d="M26 50c8 6 40 6 48 0M24 64c10 6 42 6 52 0" ${thin} stroke="#f3ead3" stroke-width="3"/><rect x="34" y="6" width="32" height="8" rx="3" fill="#2f5d8a" ${o}/>${shine('M32 44c-3 8-3 18 0 28')}`,
  clock: `<circle cx="50" cy="52" r="36" fill="#f3ead3" ${o}/><circle cx="50" cy="52" r="36" fill="none" stroke="#b9861c" stroke-width="8"/><circle cx="50" cy="52" r="40" fill="none" ${o}/><path d="M50 52V28M50 52l16 10" ${thin} stroke-width="4"/><circle cx="50" cy="52" r="4" fill="${K}"/><path d="M50 20v5M50 79v5M18 52h5M77 52h5" ${thin}/><path d="M30 10l-10 8M70 10l10 8" ${thin} stroke-width="5"/>`,
  chair: `<path d="M28 8h10v44H28zM62 8h10v44H62z" fill="#9c6b3a" ${o}/><rect x="28" y="14" width="44" height="10" rx="2" fill="#b07a3f" ${o}/><rect x="28" y="32" width="44" height="8" rx="2" fill="#b07a3f" ${o}/><path d="M22 52h56v12H22z" fill="#c2553f" ${o}/><path d="M26 64h9v28h-9zM65 64h9v28h-9z" fill="#9c6b3a" ${o}/>`,
  globe: `<circle cx="50" cy="44" r="30" fill="#4a90c2" ${o}/><path d="M34 26c8 2 12 8 8 14-4 5-12 2-14 10M58 18c-4 8 4 10 10 12s4 12-2 16 0 12 6 12" fill="none" stroke="#5c9a45" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="44" r="30" fill="none" ${o}/><path d="M22 66c14 14 42 14 56 0" ${thin} stroke-width="4" stroke="#b9861c"/><path d="M50 76v10" ${thin} stroke-width="5"/><rect x="30" y="86" width="40" height="8" rx="3" fill="#8a6d3b" ${o}/>`,
  chest: `<path d="M14 46c0-18 10-28 36-28s36 10 36 28z" fill="#9c6b3a" ${o}/><rect x="14" y="46" width="72" height="40" rx="4" fill="#b07a3f" ${o}/><path d="M30 20v66M70 20v66" stroke="#e3b62f" stroke-width="7"/><path d="M30 20v66M70 20v66" ${thin} stroke-width="1.2" stroke-opacity=".5"/><rect x="42" y="40" width="16" height="18" rx="3" fill="#e3b62f" ${o}/><circle cx="50" cy="48" r="2.6" fill="${K}"/>`,
  mirror: `<ellipse cx="50" cy="38" rx="28" ry="32" fill="#b9861c" ${o}/><ellipse cx="50" cy="38" rx="20" ry="24" fill="#cfe7ee" ${o}/><path d="M44 70h12l4 24H40z" fill="#b9861c" ${o}/>${shine('M40 26c-4 6-5 12-4 18')}${shine('M48 22c-2 2-3 4-4 6')}`,
  sun: `${star(12, 46, 30, '#f0a52b')}<circle cx="50" cy="50" r="22" fill="#ffd34d" ${o}/>${shine('M38 42a14 14 0 0 1 10-8')}`,
  moon: `<path d="M62 8a44 44 0 1 0 28 62A36 36 0 0 1 62 8z" fill="#dfe6f2" ${o}/><circle cx="40" cy="56" r="5" fill="#b9c4d8"/><circle cx="54" cy="74" r="3.5" fill="#b9c4d8"/><circle cx="32" cy="38" r="3" fill="#b9c4d8"/>`,
  star: `${star(5, 46, 19, '#f5c542')}${shine('M40 36l6-14')}`,
  gem: `<path d="M26 14h48l20 26-44 52L6 40z" fill="#43b5a0" ${o}/><path d="M6 40h88M26 14l10 26 14 52 14-52 10-26M36 40l14-26 14 26" ${thin} stroke-width="2"/><path d="M26 14l10 26H6z" fill="#8fe0cf" ${o} stroke-width="2"/><path d="M64 40l10-26 20 26z" fill="#2b8f7d" ${o} stroke-width="2"/>`,
  root: `<path d="M50 34c22 0 32 12 30 28-2 14-14 22-26 26l-4 8-4-8c-12-4-24-12-26-26-2-16 8-28 30-28z" fill="#b8406a" ${o}/><path d="M50 34c-4-12-12-18-20-22 0 10 6 18 14 22zM50 34c4-12 12-18 20-22 0 10-6 18-14 22zM50 34V8" fill="#5c9a45" ${o}/><path d="M32 58h14M56 66h12" ${thin} stroke-width="1.8" stroke-opacity=".6"/>${shine('M28 54c0 8 4 14 10 18')}`,
  coin: `<circle cx="50" cy="50" r="40" fill="#e3b62f" ${o}/><circle cx="50" cy="50" r="30" fill="#f5d463" ${o} stroke-width="2.2"/>${star(5, 20, 9, '#e3b62f')}${shine('M24 40a28 28 0 0 1 14-16')}`,
  foot: `<path d="M50 34c16 0 22 14 20 30S60 94 50 94 32 80 30 64s4-30 20-30z" fill="#7a5230" ${o}/><ellipse cx="28" cy="26" rx="6" ry="8" fill="#7a5230" ${o}/><ellipse cx="42" cy="16" rx="6" ry="8" fill="#7a5230" ${o}/><ellipse cx="58" cy="16" rx="6" ry="8" fill="#7a5230" ${o}/><ellipse cx="72" cy="26" rx="6" ry="8" fill="#7a5230" ${o}/>`,
  flame: `<path d="M50 6c6 18 28 28 28 54 0 18-13 32-28 32S22 78 22 60c0-14 8-20 12-32 4 8 7 12 10 14 0-12 2-24 6-36z" fill="#fff" ${o}/>`,
  drop: `<path d="M50 6c14 22 30 36 30 56a30 30 0 0 1-60 0c0-20 16-34 30-56z" fill="#fff" ${o}/>`,
  leaf: `<path d="M50 6c26 14 36 36 30 58-4 16-16 26-30 30-14-4-26-14-30-30C14 42 24 20 50 6z" fill="#fff" ${o}/><path d="M50 20v72M50 44l-16-12M50 44l16-12M50 64l-18-12M50 64l18-12" ${thin}/>`,
  sack: `<path d="M30 30c-14 14-20 30-18 44 2 12 12 18 38 18s36-6 38-18c2-14-4-30-18-44z" fill="#c9a66b" ${o}/><path d="M32 30c4-6 4-12 0-20 6 3 12 3 18 0 6 3 12 3 18 0-4 8-4 14 0 20z" fill="#b08a4a" ${o}/><path d="M30 30h40" ${thin} stroke-width="4" stroke="#7a5230"/>${shine('M24 56c-2 8-2 16 2 22')}`,
  hammer: `<path d="M46 34h10v58H46z" fill="#9c6b3a" ${o}/><path d="M22 14h46c8 0 14 8 14 20H22z" fill="#8f98a3" ${o}/>${shine('M30 20h30')}`,
  flag: `<path d="M26 8v86" ${thin} stroke-width="5"/><path d="M26 12c16-8 28 8 50 0v36c-22 8-34-8-50 0z" fill="#fff" ${o}/>`,
  shrine: `<path d="M20 44h60L50 14z" fill="#c2553f" ${o}/><rect x="28" y="44" width="44" height="40" fill="#f3ead3" ${o}/><path d="M42 84V62a8 8 0 0 1 16 0v22z" fill="#7a5230" ${o}/><rect x="20" y="84" width="60" height="8" rx="2" fill="#b5bec8" ${o}/>`,
  wheel: `<circle cx="50" cy="50" r="38" fill="#b07a3f" ${o}/><circle cx="50" cy="50" r="28" fill="#f3ead3" ${o}/><path d="M50 22v56M22 50h56M30 30l40 40M70 30L30 70" ${thin} stroke-width="4"/><circle cx="50" cy="50" r="8" fill="#7a5230" ${o}/>`,
  shield: `<path d="M50 6l36 12v28c0 24-16 40-36 48C30 86 14 70 14 46V18z" fill="#fff" ${o}/><path d="M50 6v88M14 42h72" ${thin} stroke-opacity=".5"/>`,
  crown: `<path d="M12 78l-4-46 22 20 20-34 20 34 22-20-4 46z" fill="#e3b62f" ${o}/><rect x="12" y="76" width="76" height="12" rx="3" fill="#b9861c" ${o}/><circle cx="50" cy="18" r="5" fill="#d9513c" ${o} stroke-width="2"/><circle cx="8" cy="32" r="4" fill="#d9513c" ${o} stroke-width="2"/><circle cx="92" cy="32" r="4" fill="#d9513c" ${o} stroke-width="2"/>`,
  stone: `<ellipse cx="50" cy="54" rx="40" ry="34" fill="#fff" ${o}/>${shine('M22 44c4-10 12-16 22-18')}`,
};

/** An icon as an SVG group placed at x, y with the given size; `tint` recolours the white of the plain symbols. */
function icon(name, x, y, size, { tint, rotate = 0, opacity = 1 } = {}) {
  let body = ICONS[name];
  if (!body) throw new Error(`no icon "${name}"`);
  if (tint) body = body.replace(/fill="#fff"/g, `fill="${tint}"`);
  return `<g transform="translate(${x} ${y}) scale(${size / 100}) rotate(${rotate} 50 50)" opacity="${opacity}">${body}</g>`;
}
module.exports = { ICONS, icon, K };
