// A game made without the editor (through MCP, say) says everything in the engine's own fields. `builder.studio` is only the
// editor's notes on them, so whatever is missing from it is read back from those fields. A game the editor made is missing
// nothing and comes back untouched.
import type { Scalar } from './ast'
import { askOf, bin, get, isNode, lit, litOf, path, pathOf, ref, same, type Expr } from './ast'
import { boards, places, startPlace } from './boards'
import { here, toSomewhere, type EventName } from './events'
import { FIXED, OWNER, ROW, type KindLook, type ShapeName, type Shown, type SpacesLook } from './looks'
import { allRefs, keyOf, linesOf, rulesetName, sync, type Column, type Def, type ObjRef, type RulesetRef, type Studio } from './objects'
import { readWhen } from '../../options'

/** `redHerring` or `card_2` as a designer would call it: "Red herring". */
const title = (id: string): string => {
  const words = id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase()
  return words ? words[0]!.toUpperCase() + words.slice(1) : id
}

/** Words that repeat among few are a list to pick from; words that differ are typed. */
function column(id: string, values: unknown[]): Column {
  const had = values.filter(v => v !== undefined && v !== null)
  const name = title(id)
  if (had.length && had.every(v => typeof v === 'number')) return { id, name, type: 'number' }
  if (had.length && had.every(v => typeof v === 'boolean')) return { id, name, type: 'yesno' }
  const distinct = [...new Set(had.map(String))]
  return had.length >= 3 && distinct.length < had.length && distinct.length <= 12 ? { id, name, type: 'list', values: distinct } : { id, name, type: 'text' }
}

/** Whether the notes have this id themselves. */
const own = (o: object, id: string) => Object.prototype.hasOwnProperty.call(o, id)

/** The columns the rows use and the notes do not have yet, in the order they appear. */
function columnsOf(rows: Record<string, unknown>[], had: Column[], not: Set<string>): Column[] {
  const known = new Set([...had.map(c => c.id), ...not])
  const ids = [...new Set(rows.flatMap(r => Object.keys(r)))].filter(id => !known.has(id))
  // A word typed into a list column from outside the editor joins the list, or the next edit would take it off the piece.
  let grew = false
  const kept = had.map(c => {
    if (c.type !== 'list') return c
    const more = [...new Set(rows.map(r => r[c.id]).filter((v): v is string => typeof v === 'string' && v !== '' && !c.values?.includes(v)))]
    if (!more.length) return c
    grew = true
    return { ...c, values: [...(c.values ?? []), ...more] }
  })
  return ids.length || grew ? [...kept, ...ids.map(id => column(id, rows.map(r => r[id])))] : had
}

/** The arm of `card.kind == "a" ? … : card.kind == "b" ? … : …` this kind gets. */
function arm(e: unknown, kind: string): Expr | undefined {
  if (e === undefined) return undefined
  if (isNode(e as Expr) && (e as { op: string }).op === 'cond') {
    const c = e as { if: Expr; then: Expr; else: Expr }
    const of = isNode(c.if) && c.if.op === 'binary' && c.if.operator === '==' && pathOf(c.if.left)?.join('.') === 'card.kind' ? litOf(c.if.right) : undefined
    if (of !== undefined) return of === kind ? c.then : arm(c.else, kind)
  }
  return e as Expr
}

const cardProp = (e: unknown): string | undefined => { const p = pathOf(e as Expr); return p?.length === 2 && p[0] === 'card' ? p[1] : undefined }
const callOf = (e: unknown, fn: string): Expr[] | undefined =>
  (isNode(e as Expr) && (e as { op: string }).op === 'call' && (e as { fn: string }).fn === fn ? (e as { args: Expr[] }).args : undefined)
const listed = (e: unknown): Scalar[] | undefined =>
  (isNode(e as Expr) && (e as { op: string }).op === 'list' ? (e as { items: Expr[] }).items.map(x => litOf(x) as Scalar) : undefined)

/** `at([out…], indexOf([value…], card.prop))`: which property, and what each of its values stands for. */
function looked(e: unknown): { of: string; map: Record<string, string> } | undefined {
  const at = callOf(e, 'at')
  const index = at && callOf(at[1], 'indexOf')
  const out = at && listed(at[0])
  const values = index && listed(index[0])
  if (!out || !values) return undefined
  const row = isNode(index![1]!) && index![1]!.op === 'binary' && cardProp(index![1]!.left) === 'index'
  const of = row ? ROW : cardProp(index![1])
  return of ? { of, map: Object.fromEntries(values.map((v, i) => [String(v), String(out[i])])) } : undefined
}

/** One entry of `view.card.shows` as the editor's "Face" rows have it; null when the editor has no row for it. */
function shown(at: Shown['at'], as: Shown['as'], value: Expr, image: Expr | undefined): Shown | null {
  const to = { at, as }
  const symbol = typeof litOf(image as Expr) === 'string' ? { symbol: String(litOf(image as Expr)) } : {}
  const seat = callOf(value, 'seatColor')
  if ((seat && as === 'color') || pathOf(value)?.join('.') === 'card.owner.name') return { ...to, of: OWNER }
  const found = looked(value)
  if (found) return as === 'image' ? { ...to, of: found.of, pictures: found.map } : as === 'color' ? { ...to, of: found.of, colours: found.map } : null
  const prop = cardProp(value)
  if (prop) return { ...to, of: prop, ...(as === 'symbols' ? symbol : {}) }
  const v = litOf(value)
  if (v !== undefined && v !== null) {
    return as === 'image' ? { ...to, of: FIXED, picture: String(v) } : as === 'color' ? { ...to, of: FIXED, colour: String(v) }
      : { ...to, of: FIXED, text: String(v), ...(as === 'symbols' ? symbol : {}) }
  }
  // A value written as words ("Cost 2", a yes by its name, a tick).
  const node = value as { op?: string; operator?: string; if?: Expr; left?: Expr; right?: Expr }
  const said = node.op === 'cond' ? cardProp(isNode(node.if!) && node.if!.op === 'binary' ? node.if!.left : node.if) : node.op === 'binary' && node.operator === '+' ? cardProp(node.right) : undefined
  return said ? { ...to, of: said } : null
}

const SHAPE_WORDS: Record<string, ShapeName> = { card: 'card', wide: 'wide', square: 'tile', token: 'token', block: 'block', pawn: 'pawn', die: 'die' }
const SIZE_WORDS = ['s', 'm', 'l', 'xl'] as const

/** Each thing this kind's face shows, as the editor's row for it; null where it has none. */
function faceOf(card: NonNullable<NonNullable<Def['view']>['card']>, kind: string): (Shown | null)[] {
  return (card.shows ?? []).flatMap(e => {
    const value = arm(e.value, kind)
    return value === undefined || value === null || (isNode(value) && value.op === 'lit' && value.value === null) ? [] : [shown(e.at ?? 'center', e.as ?? 'text', value as Expr, arm(e.image, kind))]
  })
}

/** What `view.card` says about this kind's shape, size, back and face. */
function lookFrom(def: Def, kind: string): KindLook | undefined {
  const card = def.view?.card
  if (!card) return undefined
  const str = (e: unknown): string | undefined => { const v = litOf(arm(e, kind) as Expr); return typeof v === 'string' ? v : undefined }
  const shape = SHAPE_WORDS[str(card.shape) ?? '']
  const size = SIZE_WORDS.find(s => s === str(card.size))
  const back = str(card.back)
  // A face reads a row's picture by its place in the pile; the notes keep it under the row's own id.
  const items = def.components.find(c => c.id === kind)?.items ?? []
  const byRow = (e: Shown): Shown => (e.of !== ROW || !e.pictures ? e
    : { ...e, pictures: Object.fromEntries(Object.entries(e.pictures).map(([n, name]) => [items[Number(n) - 1]?.id ?? `r${n}`, name])) })
  const shows = faceOf(card, kind).flatMap(e => e ?? []).map(byRow)
  const look: KindLook = { ...(shape ? { shape } : {}), ...(size ? { size } : {}), ...(back ? { back } : {}), ...(shows?.length ? { shows } : {}) }
  return Object.keys(look).length ? look : undefined
}

/** Which of a board's values each space is pictured by, and which are not written on it. */
function spacesFrom(def: Def, board: string, columns: Column[]): SpacesLook | undefined {
  const drawn = boards(def).find(b => b.id === board)?.view?.space as { image?: Expr; label?: Expr; name?: Expr } | undefined
  if (!drawn) return undefined
  const at = drawn.image === undefined ? undefined : callOf(drawn.image, 'at')
  const index = at && callOf(at[1], 'indexOf')
  const of = index ? pathOf(index[1]!)?.[1] : undefined
  const pictures = of ? Object.fromEntries((listed(index![0]) ?? []).map((v, i) => [String(v), String(listed(at![0])?.[i])])) : undefined
  const uses = (e: Expr | undefined, id: string) => e !== undefined && JSON.stringify(e).includes(JSON.stringify(get(ref('space'), id)))
  const quiet = drawn.name === undefined ? [] : columns.map(c => c.id).filter(id => uses(drawn.label, id) && !uses(drawn.name, id))
  const look: SpacesLook = { ...(quiet.length ? { quiet } : {}), ...(of ? { picture: { of, pictures: pictures! } } : {}) }
  return Object.keys(look).length ? look : undefined
}

/** The kind a method's `this` is narrowed to: `x.kind == "k"` somewhere in where it comes from. */
function kindIn(e: unknown): string | undefined {
  if (typeof e !== 'object' || e === null) return undefined
  const n = e as { op?: string; operator?: string; left?: Expr; right?: unknown }
  if (n.op === 'binary' && n.operator === '==' && n.left && pathOf(n.left)?.[1] === 'kind') { const k = litOf(n.right as Expr); if (typeof k === 'string') return k }
  for (const v of Object.values(e)) { const found = kindIn(v); if (found) return found }
  return undefined
}

type Entry = Studio['rulesets'][string]
const event = (on: ObjRef, name: EventName): Entry => ({ on: keyOf(on), as: 'event', event: name })
const calls = (script: unknown): string[] => (Array.isArray(script) ? (script as { op: string; fn?: string }[]).filter(s => s.op === 'do').map(s => s.fn!) : [])

/** Where a rule of the engine sits in the editor; null for one the editor has no place for. */
function ruleEntry(def: Def, rule: NonNullable<Def['rules']>[number]): Entry | null {
  const phase = rule.phase
  if (phase !== undefined) {
    const name = rule.on === 'entered' ? 'start' : rule.on === 'resolved' ? 'chosen' : rule.on === 'left' ? 'end' : null
    return name ? event({ on: 'stage', id: phase }, name) : null
  }
  if (rule.on === 'changed' && rule.of !== undefined) {
    const p = pathOf(rule.of)
    if (p?.length === 1) return event({ on: 'game' }, 'changes')
    return p?.length === 2 ? event(p[0] === 'player' ? { on: 'player' } : { on: 'piece', id: p[0]! }, 'changes') : null
  }
  if (rule.on !== 'moved' || rule.if === undefined) return null
  const test = rule.if
  const kindAt = (e: unknown) => (isNode(e as Expr) ? def.components.find(c => same(e as Expr, bin('==', path('piece', 'kind'), lit(c.id))))?.id : undefined)
  if (!isNode(test) || test.op !== 'binary' || test.operator !== '&&' || !kindAt(test.right)) return null
  if (same(test.left, toSomewhere)) return event({ on: 'piece', id: kindAt(test.right)! }, 'moves')
  for (const z of places(def)) {
    for (const [side, name] of [['to', 'arrive'], ['from', 'leave']] as const) if (same(test.left, here(def, z.id, side))) return event({ on: 'place', id: z.id }, name)
  }
  return null
}

export function adopt(def: Def): Def {
  const had = def.builder?.studio
  const kinds: Studio['kinds'] = { ...had?.kinds }
  const rulesets: Studio['rulesets'] = { ...had?.rulesets }
  for (const c of def.components ?? []) {
    // By own key only: an id may be a word every object has (`constructor`).
    const was = own(kinds, c.id) ? kinds[c.id] : undefined
    const named = litOf(arm(def.view?.card?.backLabel, c.id) as Expr)
    const columns = columnsOf((c.items ?? []).map(i => i.props ?? {}), was?.columns ?? [], new Set(['kind', ...(c.vars ?? []).map(v => v.id)]))
    if (was && columns === was.columns) continue
    const look = was?.look ?? (was ? undefined : lookFrom(def, c.id))
    kinds[c.id] = { ...was, name: was?.name ?? (typeof named === 'string' ? named : title(c.id.replace(/\d+$/, '') || c.id)), columns, ...(look ? { look } : {}) }
  }
  // A look the notes have lost (the face was changed outside the editor) is read back from the face.
  for (const c of def.components ?? []) {
    const look = had && own(kinds, c.id) && !kinds[c.id]!.look ? lookFrom(def, c.id) : undefined
    if (look) kinds[c.id] = { ...kinds[c.id]!, look }
  }
  for (const b of boards(def)) {
    const was = own(kinds, b.id) ? kinds[b.id] : undefined
    const columns = columnsOf((b.spaces ?? []).map(s => s.props ?? {}), was?.columns ?? [], new Set((b.vars ?? []).map(v => v.id)))
    const spaces = was?.spaces ?? spacesFrom(def, b.id, columns)
    if (was && columns === was.columns && spaces === was.spaces) continue
    kinds[b.id] = { ...was, name: was?.name ?? b.label ?? title(b.id), columns, ...(spaces ? { spaces } : {}) }
  }
  // Notes on a ruleset the game no longer has go with it.
  for (const at of Object.keys(rulesets)) {
    const [section, id] = at.split('.')
    const all = section === 'actions' ? def.actions : section === 'rules' ? def.rules : def.procedures
    if (!all?.some(x => x.id === id)) delete rulesets[at]
  }
  const add = (at: string, entry: Entry | null) => { if (entry && !rulesets[at]) rulesets[at] = entry }
  for (const a of def.actions ?? []) {
    const piece = a.params?.[0]?.name === 'this' ? (kindIn(a.params[0].from) ?? (startKind(def, a.params[0].from) || def.components[0]?.id)) : undefined
    add(`actions.${a.id}`, { on: piece ? `piece:${piece}` : 'game', as: 'method' })
  }
  const procedures = def.procedures ?? []
  const mine = new Set(procedures.map(p => p.id))
  const turns = new Set((def.rules ?? []).filter(r => r.on === 'turn' || r.on === 'started').flatMap(r => calls(r.do)).filter(fn => mine.has(fn)))
  const listeners = new Set(procedures.filter(p => p.id.startsWith('event_')).flatMap(p => calls(p.body)))
  for (const p of procedures) {
    add(`procedures.${p.id}`, p.id.startsWith('event_') ? { on: 'game', as: 'named', name: title(p.id.slice(6)) }
      : turns.has(p.id) ? event({ on: 'game' }, 'turn') : listeners.has(p.id) ? event({ on: 'game' }, 'happens') : { on: 'game', as: 'ruleset', name: title(p.id) })
  }
  for (const r of def.rules ?? []) add(`rules.${r.id}`, ruleEntry(def, r))
  const off = had?.off ?? Object.fromEntries((def.phases ?? []).map(p => [p.id, (def.actions ?? []).map(a => a.id).filter(id => !(p.actions ?? []).includes(id))] as const).filter(([, l]) => l.length))
  const studio: Studio = { ...had, v: 1, kinds, rulesets, ...(Object.keys(off).length ? { off } : {}) }
  return had && same(studio, had) ? def : { ...def, builder: { ...def.builder, studio } }
}

/** The one kind that starts in the place a method takes its piece from. */
function startKind(def: Def, from: unknown): string {
  const words = JSON.stringify(from) ?? ''
  const at = def.components.filter(c => { const z = startPlace(c); return !!z && (words.includes(`"name":"${z}"`) || words.includes(`"prop":"${z}"`)) })
  return at.length === 1 ? at[0]!.id : ''
}

// ── opening ──────────────────────────────────────────────────────────────

/** What the rules are, however they are drawn: what saving from the editor must not change in a game it did not write. */
function rulesOnly(def: Def): unknown {
  const { builder: _b, view: _v, ...rest } = def
  return {
    ...rest,
    actions: def.actions.map(({ input: _i, params, ...a }) => ({ ...a, params: (params ?? []).map(({ label: _l, ...p }) => p).sort((x, y) => x.name.localeCompare(y.name)) })),
    phases: def.phases.map(p => ({ ...p, actions: [...(p.actions ?? [])].sort() })),
    boards: (def.boards ?? []).map(({ view: _bv, linkPlaces: _lp, ...b }) => b),
    functions: def.functions ?? [],
  }
}

const textScripts = (def: Def): boolean =>
  [def.setup, ...(def.actions ?? []).map(a => a.effect), ...(def.rules ?? []).map(r => r.do), ...(def.procedures ?? []).map(p => p.body)].some(s => !!s && !Array.isArray(s))

/** Why the editor will not open this game; null when it will. */
function closed(def: Def): string | null {
  if (textScripts(def)) return 'Some rules are written as text, not as trees.'
  if (def.builder?.studio || [def.components, def.zones, def.boards, def.vars, def.actions, def.rules, def.setup].every(x => !x?.length)) return null
  try {
    return same(rulesOnly(def), rulesOnly(sync(adopt(def)))) ? null
      : 'Saving from the editor would change its rules: see "write it the way the editor does" in the format notes.'
  } catch { return 'The editor cannot read it.' }
}

/** The game as the editor works on it; null when the editor will not open it. */
export const opened = (def: Def): Def | null => (closed(def) === null ? adopt(def) : null)

export interface EditorReport {
  opens: boolean
  why?: string
  /** Rules the editor shows as Advanced instead of as sentences. */
  advanced: { where: string; ref: string; code: unknown }[]
  /** Parts of the game that play but have no place on the editor's screens. */
  notShown: string[]
}

function hidden(def: Def): string[] {
  const out: string[] = []
  const entries = def.builder?.studio?.rulesets ?? {}
  const turns = new Set(Object.entries(entries).filter(([, e]) => e.event === 'turn').map(([at]) => at.split('.')[1]))
  for (const r of def.rules ?? []) if (!entries[`rules.${r.id}`] && !calls(r.do).some(fn => turns.has(fn))) out.push(`rule ${r.id}`)
  for (const a of def.actions) for (const p of a.params ?? []) if (p.name !== 'this' && p.name !== 'target' && !askOf(p.name)) out.push(`${a.id}: input ${p.name}`)
  for (const c of def.components) {
    for (const key of ['product', 'count', 'abilities', 'rules', 'modifiers'] as const) if (c[key] !== undefined) out.push(`${c.id}: ${key}`)
    if (c.items?.some(i => i.count !== undefined || i.abilities || i.rules || i.modifiers)) out.push(`${c.id}: items with their own count or rules`)
  }
  // Saving from the editor writes the faces again from its own rows.
  const card = def.view?.card
  if (card) {
    for (const key of Object.keys(card)) if (!['label', 'detail', 'mark', 'backLabel', 'shape', 'size', 'back', 'shows'].includes(key)) out.push(`view.card.${key}: the editor replaces the face`)
    for (const c of def.components) if (faceOf(card, c.id).includes(null)) out.push(`${c.id}: a face entry in view.card.shows`)
  }
  const shownPhase = new Set(['id', 'label', 'active', 'mode', 'prompt', 'actions'])
  for (const p of def.phases) for (const key of Object.keys(p)) if (!shownPhase.has(key)) out.push(`stage ${p.id}: ${key}`)
  return out
}

export function editorReport(def: Def): EditorReport {
  const why = closed(def)
  if (why !== null) return { opens: false, why, advanced: [], notShown: [] }
  const read = adopt(def)
  const advanced: EditorReport['advanced'] = []
  const custom = (where: string, ref: string, when: unknown) => { if (readWhen(when as Expr | undefined, read.options ?? []).kind === 'custom') advanced.push({ where: `${where}: only when`, ref, code: when }) }
  try {
    for (const at of allRefs(read) as RulesetRef[]) {
      for (const l of linesOf(read, at)) if (l.kind === 'raw') advanced.push({ where: rulesetName(read, at), ref: at, code: l.code })
    }
    for (const a of read.actions) custom(a.label, `actions.${a.id}`, a.when)
    for (const z of [...read.zones, ...(read.boards ?? [])]) custom(z.label ?? z.id, z.id, z.when)
    for (const r of read.rules ?? []) custom(r.id, `rules.${r.id}`, r.when)
    return { opens: true, advanced, notShown: hidden(read) }
  } catch {
    return { opens: false, why: 'The editor cannot read it.', advanced, notShown: [] }
  }
}
