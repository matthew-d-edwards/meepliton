// Puts the pinned Studio games, with their art, into a running dev server: the look a designer would have made in the editor.
// For each `__built__/<game>.json` it finds the game of the same name owned by the account, uploads (or replaces) every picture
// its `assets` list names from `out/<game>/<name>.<webp|png|jpg>`, writes the real asset ids into the list and saves the game.
//   node tools/art/studio/push.cjs [game ...]        (API on http://localhost:5000, account bob@dev.local unless MEEP_* say otherwise)
const fs = require('fs');
const path = require('path');

const API = process.env.MEEP_API || 'http://localhost:5000';
const EMAIL = process.env.MEEP_EMAIL || 'bob@dev.local';
const PASSWORD = process.env.MEEP_PASSWORD || 'BobPass1';
const BUILT = path.resolve(__dirname, '..', '..', '..', 'apps', 'frontend', 'src', 'platform', 'designer', 'studio', '__built__');
const OUT = path.join(__dirname, 'out');
const TYPES = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' };

let cookie = '';
async function api(method, url, body, form) {
  const res = await fetch(API + url, {
    method,
    headers: { ...(cookie ? { cookie } : {}), ...(body && !form ? { 'content-type': 'application/json' } : {}) },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map(c => c.split(';')[0]).join('; ');
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

function fileOf(game, name) {
  for (const ext of Object.keys(TYPES)) {
    const f = path.join(OUT, game, `${name}.${ext}`);
    if (fs.existsSync(f)) return { f, type: TYPES[ext] };
  }
  return null;
}

(async () => {
  await api('POST', '/api/auth/login', { email: EMAIL, password: PASSWORD });
  const mine = (await api('GET', '/api/designer/definitions')).filter(d => d.isMine);
  const wanted = process.argv.slice(2);
  for (const file of fs.readdirSync(BUILT).filter(f => f.endsWith('.json')).sort()) {
    const game = file.replace(/\.json$/, '');
    if (wanted.length && !wanted.includes(game)) continue;
    const def = JSON.parse(fs.readFileSync(path.join(BUILT, file), 'utf8'));
    if (!def.meta) continue;
    const row = mine.find(d => d.name === def.meta.name);
    if (!row) { console.log(`${game}: no game named "${def.meta.name}" in this account`); continue; }
    const have = await api('GET', `/api/designer/definitions/${row.id}/assets`);
    let sent = 0;
    for (const a of def.assets ?? []) {
      const found = fileOf(game, a.name);
      if (!found) throw new Error(`${game}: no file for the picture "${a.name}"`);
      const bytes = fs.readFileSync(found.f);
      const form = new FormData();
      form.append('file', new Blob([bytes], { type: found.type }), path.basename(found.f));
      const old = have.find(h => h.name === a.name);
      let made;
      if (old) made = old.size === bytes.length ? old : await api('PUT', `/api/designer/definitions/${row.id}/assets/${old.id}`, null, form);
      else { form.append('name', a.name); made = await api('POST', `/api/designer/definitions/${row.id}/assets`, null, form); }
      if (made !== old) sent++;
      a.id = made.id; a.width = made.width; a.height = made.height;
    }
    // Pictures the game no longer names are taken out, so the library shows what the game uses.
    for (const h of have) if (!(def.assets ?? []).some(a => a.name === h.name)) await api('DELETE', `/api/designer/definitions/${row.id}/assets/${h.id}`);
    const { revision } = await api('GET', `/api/designer/definitions/${row.id}`);
    const saved = await api('PUT', `/api/designer/definitions/${row.id}`, { content: def, revision });
    const errors = (saved.diagnostics ?? []).filter(d => d.severity === 'error');
    console.log(`${game}: saved (${(def.assets ?? []).length} pictures, ${sent} sent)${errors.length ? ` WITH ERRORS: ${errors.map(e => `${e.path}: ${e.message}`).join('; ')}` : ''}`);
  }
})().catch(e => { console.error(e.message); process.exit(1); });
