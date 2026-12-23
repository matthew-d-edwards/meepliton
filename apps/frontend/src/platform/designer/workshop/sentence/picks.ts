// What a move's picks are when a rule names them: one thing, several, an order, a walk, amounts, a number, some words.
// Pure functions over the pick as the definition stores it (rule text, or a rule tree) and the game.
import type { Expr, GameDefinition } from '../../../../engine/types'
import { Arg, call, isCall, isGet, isLambda, isLit, isRef, lit, ref } from './ast'

/** One pick as the sentence layer sees it. `from`, `start`, `via` and `next` are kept as stored. */
export interface EnvParam {
  name: string; label: string; numeric?: boolean; kind?: string; max?: Expr
  from?: Expr; start?: Expr; via?: Expr; next?: Expr
}

/** What one item of a pick is: a space, a piece, a player, a number, some words, or not known. */
export type Of = 'space' | 'piece' | 'player' | 'number' | 'text' | 'unknown'

export type PickClass = 'one' | 'many' | 'order' | 'walk' | 'amounts' | 'number' | 'text'

export function pickClass(p: Pick<EnvParam, 'kind' | 'start'>): PickClass {
  switch (p.kind) {
    case 'pickMany': return 'many'
    case 'order': return p.start !== undefined ? 'walk' : 'order'
    case 'amounts': return 'amounts'
    case 'number': return 'number'
    case 'text': return 'text'
    default: return 'one'
  }
}

/** Picks that are a list of things in rules. */
export const isListPick = (p: EnvParam): boolean => ['many', 'order', 'walk'].includes(pickClass(p))

const SPACE_FNS = ['spaces', 'linked', 'ray', 'reachable', 'beside', 'ends']
const KEEP_KIND_FNS = ['filter', 'sortBy', 'reverse', 'take', 'drop', 'distinct', 'without']

/** What the items of a list are, from the list as it is written (text or tree). */
export function itemsOf(from: Expr | undefined, def: GameDefinition): Of {
  if (from === undefined || from === '') return 'unknown'
  if (typeof from === 'string') {
    const t = from.trim()
    if (new RegExp(`^(${SPACE_FNS.join('|')})\\s*\\(`).test(t)) return 'space'
    // the spaces some steps away along a line (a shape of patterns.ts): a map of the last space of each ray
    if (/^(filter|map)\(/.test(t) && /\bmap\(.*\bray\(.*\blast\(\w+\)\s*\)/s.test(t)) return 'space'
    // a calculation of the designer's own: what its answer holds
    const uc = /^(\w+)\s*\(/.exec(t)
    const fd = uc ? def.functions?.find(f => f.id === uc[1]) : undefined
    if (fd && typeof fd.body === 'string' && fd.body !== t) return itemsOf(fd.body.trim().replace(/^\w+\s*\?\s*/, ''), def)
    const cut = new RegExp(`^(${KEEP_KIND_FNS.join('|')})\\s*\\((.*)$`, 's').exec(t)
    if (cut) return itemsOf(cut[2].trim(), def)
    if (/^(players|opponents\s*\(|teammates\s*\()/.test(t)) return 'player'
    if (def.zones.some(z => z.id === t) || /^me\.\w+$/.test(t)) return 'piece'
    const m = /^\[(.*)\]$/s.exec(t)
    if (m) { const inner = m[1].trim(); return inner === '' ? 'unknown' : inner.split(',').every(s => /^\s*-?\d+\s*$/.test(s)) ? 'number' : 'text' }
    return 'piece'
  }
  if (typeof from !== 'object' || from === null) return 'unknown'
  if (isCall(from)) {
    if (SPACE_FNS.includes(from.fn)) return 'space'
    const ufd = def.functions?.find(f => f.id === from.fn)
    if (ufd && typeof ufd.body === 'string') return itemsOf(ufd.body, def)
    if ((from.fn === 'map' || from.fn === 'filter') && JSON.stringify(from).includes('"fn":"ray"') && JSON.stringify(from).includes('"fn":"last"')) return 'space'
    if (from.fn === 'opponents' || from.fn === 'teammates') return 'player'
    // A list cut down from another list holds what that one holds: "only the empty spaces of Board" are spaces.
    if (KEEP_KIND_FNS.includes(from.fn) && from.args[0] !== undefined && !isLambda(from.args[0])) return itemsOf(from.args[0] as Expr, def)
    return 'piece'
  }
  if (isRef(from)) return from.name === 'players' || from.name === 'order' ? 'player' : 'piece'
  if (isGet(from)) return 'piece'
  if ((from as { op?: string }).op === 'list') {
    const items = (from as unknown as { items: Arg[] }).items
    return items.length > 0 && items.every(i => typeof i === 'number') ? 'number' : items.length > 0 && items.every(i => isLit(i)) ? 'text' : 'unknown'
  }
  return 'unknown'
}

/** What one pick of a walk reaches: the spaces it lands on (a walk with its own steps) or the links it follows. */
export function walkItems(p: EnvParam): 'link' | 'space' { return p.next !== undefined ? 'space' : 'link' }

/** The kinds an amounts pick offers, when they can be told from how they are written; `by` is the column the kinds are values of. */
export function amountKinds(p: EnvParam, def: GameDefinition): { kinds: string[]; by?: string } | null {
  const f = p.from
  if (f === undefined || f === '') return null
  if (typeof f === 'string') {
    const t = f.trim()
    const list = /^\[(.*)\]$/s.exec(t)
    if (list) return { kinds: splitList(list[1]) }
    const ko = /^kindsOf\(\s*"([^"]*)"\s*,\s*"([^"]*)"\s*\)$/.exec(t)
    if (ko) return { kinds: valuesOfColumn(def, ko[1], ko[2]), by: ko[2] }
    return null
  }
  if (isCall(f, 'kindsOf') && f.args.length === 2 && isLit(f.args[0]) && isLit(f.args[1])) return { kinds: valuesOfColumn(def, f.args[0].value, f.args[1].value), by: f.args[1].value }
  if ((f as { op?: string }).op === 'list') {
    const items = (f as unknown as { items: Arg[] }).items
    if (items.every(i => isLit(i) || typeof i === 'number')) return { kinds: items.map(i => (isLit(i) ? i.value : String(i))) }
  }
  return null
}

function splitList(inner: string): string[] {
  const t = inner.trim()
  if (t === '') return []
  return t.split(',').map(s => s.trim().replace(/^"(.*)"$/, '$1'))
}

function valuesOfColumn(def: GameDefinition, type: string, col: string): string[] {
  const c = def.components.find(x => x.id === type)
  if (!c) return []
  const fromProduct = c.product?.[col]
  if (fromProduct) return fromProduct.map(String)
  const out = new Set<string>()
  const own = c.props?.[col]
  if (own !== undefined) out.add(String(own))
  for (const it of c.items ?? []) { const v = it.props?.[col]; if (v !== undefined) (Array.isArray(v) ? v : [v]).forEach(x => out.add(String(x))) }
  return [...out]
}

/** Where a walk starts, as a rule tree, when it can be told: a name, the space of a name, or a fixed space of a board. */
export function startNode(start: Expr | undefined): Expr | null {
  if (start === undefined || start === '') return null
  if (typeof start === 'object' && start !== null) return start
  if (typeof start !== 'string') return null
  const t = start.trim()
  const so = /^spaceOf\(\s*(\w+)\s*\)$/.exec(t)
  if (so) return call('spaceOf', ref(so[1]))
  if (/^\w+$/.test(t) && t !== 'null') return ref(t)
  const sp = /^space\(\s*(\w+)\s*,\s*"([^"]*)"\s*\)$/.exec(t)
  if (sp) return call('space', ref(sp[1]), lit(sp[2]))
  return null
}

export const singular = (w: string): string => (/ies$/i.test(w) ? w.replace(/ies$/i, 'y') : /(ss|us)$/i.test(w) ? w : w.replace(/s$/i, ''))

/** What a place holds, by the name of the one set that starts there ("card"); the game's general noun when it holds no set or several. */
export function placeNoun(def: GameDefinition, zone: string): string {
  const sets = (def.components ?? []).filter(c => c.zone === zone)
  return sets.length === 1 ? singular(sets[0].id).toLowerCase() : generalNoun(def)
}

/** The plain plural of a noun: "card" to "cards", "piece" to "pieces". */
export const pluralOf = (w: string): string => (/[^aeiou]y$/i.test(w) ? `${w.slice(0, -1)}ies` : /(s|x|ch|sh)$/i.test(w) ? `${w}es` : `${w}s`)

/** The designer's own word for what a place holds, singular and plural; "piece" when it holds a mix or nothing is known. */
export function nounsAt(def: GameDefinition, place?: unknown): { one: string; many: string } {
  const zone = typeof place === 'string' ? place.trim().replace(/^me\./, '') : isRef(place) ? place.name : isGet(place) ? place.prop : ''
  const one = zone !== '' && def.zones.some(z => z.id === zone) ? placeNoun(def, zone) : generalNoun(def)
  return { one, many: pluralOf(one) }
}

/** The noun the game uses for its pieces in general: "card" when every set is cards, the one set's own word ("disc") when there is one, else "piece". */
export function generalNoun(def: GameDefinition): string {
  const sets = def.components ?? []
  if (sets.length > 0 && sets.every(c => /card/i.test(c.id) || Object.keys(c.product ?? {}).some(k => /^(rank|suit)$/i.test(k)))) return 'card'
  // A plural, or a name the designer typed ("Worker").
  if (sets.length === 1 && /^([a-z]{3,}s|[A-Z][A-Za-z]+)$/.test(sets[0].id) && !/(ss|us)$/.test(sets[0].id)) return singular(sets[0].id).toLowerCase()
  return 'piece'
}

/** The word for what a place holds when it holds only counted, alike pieces ("tokens"): a draw from it is a take. Null for a pile of different pieces (cards). */
export function tokensIn(def: GameDefinition, place: Expr): string | null {
  const id = typeof place === 'string' ? place.trim() : isRef(place) ? place.name : ''
  const set = (def.components ?? []).find(c => c.zone === id)
  return set && generalNoun(def) !== 'card' && !set.product && (set.items ?? []).length === 0 && typeof set.count === 'number' ? set.id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase() : null
}

/** A sentence with its general word "piece" turned into the game's own ("cards"), outside quoted text. Left alone when the game's word is "piece". */
export function inNouns(text: string, def: GameDefinition): string {
  const one = generalNoun(def)
  if (one === 'piece') return text
  const swap = (_m: string, c: string, pl: string): string => { const w = pl ? pluralOf(one) : one; return c === 'P' ? w[0].toUpperCase() + w.slice(1) : w }
  return text.split(/(\u201C[^\u201D]*\u201D)/).map((part, k) => (k % 2 === 1 ? part : part.replace(/\b(P|p)iece(s?)\b/g, swap))).join('')
}

/** The name a pick gets from what it picks from: "Card" for a place the cards start in, "Space", "Player", "Number". Null when nothing is known. */
export function nounOfFrom(from: Expr | undefined, def: GameDefinition): string | null {
  const it = itemsOf(from, def)
  if (it === 'space') return 'Space'
  if (it === 'player') return 'Player'
  if (it === 'number') return 'Number'
  if (it === 'text') return 'Word'
  if (it !== 'piece') return null
  const t = typeof from === 'string' ? from.trim().replace(/^me\./, '') : isRef(from) ? from.name : ''
  const set = (def.components ?? []).find(c => c.zone === t)
  const w = set ? singular(set.id) : generalNoun(def)
  return `${w.charAt(0).toUpperCase()}${w.slice(1)}`
}
