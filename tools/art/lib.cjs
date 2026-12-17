// Shared helpers for the example-game art generators (see README.md).
// The art is drawn as SVG inside an HTML page and photographed with headless Chromium, so it is reproducible and original.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const artDir = (game) => path.join(ROOT, 'src', 'Meepliton.Engine', 'Examples', 'art', game);

/** A small seeded random generator (mulberry32) so every run draws the same picture. */
function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.int = (lo, hi) => Math.floor(next.range(lo, hi + 1));
  next.pick = (list) => list[Math.floor(next() * list.length)];
  return next;
}

/** Chromium's PNG encoder is fast but loose; this re-deflates the image data at the best level (lossless, same pixels). */
function recompressPng(file) {
  const src = fs.readFileSync(file);
  const chunks = [];
  let pos = 8;
  while (pos < src.length) {
    const length = src.readUInt32BE(pos);
    chunks.push({ type: src.toString('ascii', pos + 4, pos + 8), data: src.subarray(pos + 8, pos + 8 + length) });
    pos += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => c.data)));
  const packed = zlib.deflateSync(raw, { level: 9, memLevel: 9 });
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, 'ascii');
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, tail]);
  };
  const out = [src.subarray(0, 8)];
  let wrote = false;
  for (const c of chunks) {
    if (c.type !== 'IDAT') out.push(chunk(c.type, c.data));
    else if (!wrote) {
      out.push(chunk('IDAT', packed));
      wrote = true;
    }
  }
  fs.writeFileSync(file, Buffer.concat(out));
}

/** Renders an HTML body of the given pixel size to a file. `transparent` leaves the page background out of the picture. */
async function render({ body, width, height, out, type = 'png', quality = 88, transparent = true, scale = 1 }) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(
    `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:${transparent ? 'transparent' : '#fff'}}svg{display:block}</style></head><body>${body}</body></html>`,
  );
  await page.waitForTimeout(150);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const options = { path: out, omitBackground: transparent, clip: { x: 0, y: 0, width, height }, type };
  if (type === 'jpeg') options.quality = quality;
  await page.screenshot(options);
  await browser.close();
  if (type === 'png') recompressPng(out);
  console.log(`${path.relative(ROOT, out)}  ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
}

module.exports = { ROOT, artDir, rng, render };
