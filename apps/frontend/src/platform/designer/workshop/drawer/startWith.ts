// "Start with" on a place, in one table: what it holds when the game starts. Three ways, one control, always showing the current state and
// able to go back to Nothing: all of a piece type (the type's own start place), or the top n of a pile (a deal to each player for a player's
// place, a move for a shared one). The top-n way writes exactly the lines the pile's "At start…" menu writes (Shuffle, Deal, Move the top).
import type { GameDefinition, Stmt } from '../../../../engine/types'
import * as C from '../commands'
import { addItem } from '../palette/items'
import { call, cmd, isCall, isRef, ref } from '../sentence/ast'
import { dieSets } from '../sentence/dice'
import { zoneLabel } from '../sentence/env'
import { dealFromTop, readDeal, readTop, writeDeal } from '../sentence/patterns'
import { spaced } from '../sentence/words'
import { GAME } from '../model'
import { uniqueId } from '../../fields'
import { isShuffleStmt } from './placeModel'

export interface Source { i: number; pile: string; n: number }

/** The step that gives `place` its top pieces: a deal (player's place) or a move (shared place), as the pile's menu writes it. */
export function readSource(def: GameDefinition, steps: Stmt[], place: string): Source | null {
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]
    const d = readDeal(s, def)
    if (d && d.hand === place && isRef(d.pile) && typeof d.n === 'number') return { i, pile: d.pile.name, n: d.n }
    if (s.op !== 'do' || s.fn !== 'move' || s.args.length !== 2 || !isRef(s.args[1], place)) continue
    const a = s.args[0]
    if (isCall(a, 'last') && a.args.length === 1 && isRef(a.args[0])) return { i, pile: a.args[0].name, n: 1 }
    const t = readTop(a)
    if (t && isRef(t.from) && typeof t.n === 'number') return { i, pile: t.from.name, n: t.n }
  }
  return null
}

const held = (def: GameDefinition, id: string) => def.components.filter(c => c.zone === id && !dieSets(def).some(d => d.id === c.id))

/** A shared place filled from a pile at the start, and not yet topped up again by a rule: what "refill after each take" would keep. */
export function refillFor(def: GameDefinition, place: string): { pile: string; n: number } | null {
  if (def.zones.find(z => z.id === place)?.scope !== 'shared') return null
  const text = typeof def.setup === 'string' ? def.setup : ''
  const m = new RegExp(`move\\(take\\(reverse\\((\\w+)\\), (\\d+)\\), ${place}\\)`).exec(text) ?? new RegExp(`move\\(last\\((\\w+)\\), ${place}\\)`).exec(text)
  const src = m ? { pile: m[1], n: Number(m[2] ?? 1) } : Array.isArray(def.setup) ? readSource(def, def.setup, place) : null
  const has = (def.rules ?? []).some(r => r.on === 'moved' && new RegExp(`from == ${place}\\b|"${place}"`).test(JSON.stringify(r.if ?? '')))
  return src && !has ? { pile: src.pile, n: src.n } : null
}

/** "Keep it topped up": whenever a card leaves the place, it is filled back to as many as it started with. */
export function addRefill(def: GameDefinition, place: string): GameDefinition {
  const r = refillFor(def, place)
  if (!r) return def
  const id = uniqueId(`whenACardLeaves${zoneLabel(def, place).replace(/\W/g, '')}`, (def.rules ?? []).map(x => x.id))
  return { ...def, rules: [...(def.rules ?? []), { id, on: 'moved', if: `from == ${place} and count(${place}) < ${r.n}`, do: `move(take(reverse(${r.pile}), ${r.n} - count(${place})), ${place});` }] }
}

/** The shared places that hold pieces at the start, other than `place`: what it can take from. */
export const sourcesOf = (def: GameDefinition, place: string): string[] => def.zones.filter(z => z.scope === 'shared' && z.id !== place && held(def, z.id).length > 0).map(z => z.id)

/** The pieces of a place by their name: "cards". */
export const noun = (def: GameDefinition, id: string): string => spaced(held(def, id)[0]?.id ?? 'cards').toLowerCase()

export type StartValue = '' | `all:${string}` | `top:${string}` | '$deck'

/** What the place starts with now. */
export function currentStart(def: GameDefinition, steps: Stmt[], place: string): { value: StartValue; n: number } {
  const s = readSource(def, steps, place)
  if (s) return { value: `top:${s.pile}`, n: s.n }
  const mine = held(def, place)
  return mine.length > 0 ? { value: `all:${mine[0].id}`, n: 1 } : { value: '', n: 1 }
}

/** Pieces that start in this place go to another shared place (made when there is none), so the place starts with nothing. */
function emptyOut(def: GameDefinition, place: string): GameDefinition {
  let d = def
  const mine = held(d, place)
  if (mine.length === 0) return d
  let to = d.zones.find(z => z.scope === 'shared' && z.id !== place)?.id
  if (!to) {
    const before = new Set(d.zones.map(z => z.id))
    const r = addItem(d, 'pile')
    if (!r.ok) return d
    d = r.def
    to = d.zones.find(z => !before.has(z.id))?.id
  }
  for (const c of mine) d = to ? C.startHere(d, c.id, to)?.def ?? d : d
  return d
}

/** The start steps with the top-pieces step of `place` set to `{pile, n}` or taken out. A shuffle of the pile comes first when there is none. */
function withSource(steps: Stmt[], def: GameDefinition, place: string, src: { pile: string; n: number } | null): Stmt[] {
  const cur = readSource(def, steps, place)
  const rest = cur ? steps.filter((_, i) => i !== cur.i) : steps
  if (!src) return rest
  const z = def.zones.find(x => x.id === place)
  const step: Stmt = z?.scope === 'player' ? writeDeal({ v: 'p', pile: ref(src.pile), hand: place, n: src.n })
    : src.n === 1 ? cmd('move', call('last', ref(src.pile)), ref(place)) : dealFromTop(ref(src.pile), ref(place), src.n)
  const out = cur ? [...rest.slice(0, cur.i), step, ...rest.slice(cur.i)] : [...rest, step]
  return rest.some(s => isShuffleStmt(s, src.pile)) ? out : [{ op: 'do', fn: 'shuffle', args: [ref(src.pile)] }, ...out]
}

/** Set what `place` starts with. `steps` are the game's start steps as read now. A new deck is made when asked for and none holds the pieces. */
export function setStart(def: GameDefinition, steps: Stmt[], place: string, value: StartValue, n: number): GameDefinition {
  let d = def
  let list = steps
  if (value === '$deck') {
    const r = addItem(d, 'deck')
    if (!r.ok) return def
    d = r.def
    // The deck's own shuffle was written into the game's start text or steps; read it back as part of the steps.
    if (Array.isArray(d.setup)) list = d.setup
    value = `top:${sourcesOf(d, place)[0] ?? ''}`
  }
  if (value.startsWith('top:')) {
    const pile = value.slice(4)
    if (!d.zones.some(z => z.id === pile)) return def
    d = emptyOut(d, place)
    return { ...d, setup: withSource(list, d, place, { pile, n: Math.max(1, n) }) }
  }
  // Only a start step that dealt to this place is taken out; the game's other start steps stay as written.
  const gone = readSource(d, list, place) ? { setup: withSource(list, d, place, null) } : {}
  if (value.startsWith('all:')) return { ...(C.startHere(d, value.slice(4), place)?.def ?? d), ...gone }
  return { ...emptyOut(d, place), ...gone }
}

/** The choices of the control: Nothing, what it holds now, and what it could take. */
export function startOptions(def: GameDefinition, place: string, now: StartValue): { value: StartValue; label: string }[] {
  const z = def.zones.find(x => x.id === place)
  const mine = z?.scope === 'player'
  const out: { value: StartValue; label: string }[] = [{ value: '', label: 'Nothing' }]
  const piece = (id: string): string => spaced(id).toLowerCase()
  const all = (id: string): void => { out.push({ value: `all:${id}`, label: `all ${piece(id)}` }) }
  // A place each player has is dealt to; "all of them" is only offered where it already is (so it can be seen and put back).
  for (const c of def.components) {
    if (c.zone === place || dieSets(def).some(d => d.id === c.id)) continue
    if (!mine || now === `all:${c.id}`) all(c.id)
  }
  for (const c of held(def, place)) all(c.id)
  const piles = sourcesOf(def, place)
  for (const p of piles) out.push({ value: `top:${p}`, label: mine ? `${noun(def, p)} from ${zoneLabel(def, p)}` : `top ${noun(def, p).replace(/s$/, '')} of ${zoneLabel(def, p)}` })
  if (piles.length === 0 && !def.components.some(c => c.product !== undefined)) out.push({ value: '$deck', label: 'cards from a new deck' })
  return out.filter((o, i) => out.findIndex(x => x.value === o.value) === i)
}

/** "Deal to each player": the pile's top 5 go to each player's hand (a hand is added when the game has none). Written as the pile's own At start menu writes it. */
export function dealToEach(def: GameDefinition, pile: string): GameDefinition {
  let d = def
  let hand = d.zones.find(z => z.scope === 'player' && z.visibility === 'owner') ?? d.zones.find(z => z.scope === 'player')
  if (!hand) {
    const before = new Set(d.zones.map(z => z.id))
    const r = addItem(d, 'hand')
    if (!r.ok) return def
    d = r.def
    hand = d.zones.find(z => !before.has(z.id))
  }
  if (!hand) return def
  const step = writeDeal({ v: 'p', pile: ref(pile), hand: hand.id, n: 5 })
  const text = `foreach (p in players) {\n  move(take(reverse(${pile}), 5), p.${hand.id});\n}`
  const s = d.setup
  return { ...d, setup: Array.isArray(s) ? [...s, step] : s && s.trim() !== '' ? `${s.trim()}\n${text}` : text }
}

/** "Deal", from any add menu: the line the draw pile's own "At start\u2026" writes. Null when no pile holds cards. */
export function dealAtStart(def: GameDefinition): C.CmdResult | null {
  const pile = def.zones.find(z => z.scope === 'shared' && held(def, z.id).length > 0)
  const next = pile ? dealToEach(def, pile.id) : def
  if (next === def) return null
  return { def: next, message: `Added a deal at the start.${next.zones.length > def.zones.length ? ' Also: Hand for each player.' : ''}`, select: GAME, focus: 'setup' }
}
