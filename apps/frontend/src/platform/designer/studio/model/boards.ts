// A board is a place made of spaces: a grid of squares. Its spaces have properties like a kind of piece's rows do (`rowsOf`
// and `setRows`), pieces start on them (`items[].at`), and a method may pick one of them as well as its piece.
import type { ActionDef, ComponentSet, ItemDef } from '../../../../engine/types'
import { bin, call, get, isNode, lambda, lambdaBody, list, lit, path, pathOf, ref, same, type Arg, type Expr } from './ast'
import type { Def, Prop, StudioBoard } from './objects'

export const boards = (def: Def): StudioBoard[] => def.boards ?? []
export const boardAt = (def: Def, id: string): StudioBoard | undefined => boards(def).find(b => b.id === id)
export const isBoard = (def: Def, id: string): boolean => boardAt(def, id) !== undefined

/** Where pieces can be: the piles and rows, and the boards. */
export interface Place { id: string; name: string; each: boolean; board: boolean }
export const places = (def: Def): Place[] => [
  ...def.zones.map(z => ({ id: z.id, name: z.label ?? z.id, each: z.scope === 'player', board: false })),
  ...boards(def).map(b => ({ id: b.id, name: b.label ?? b.id, each: b.scope === 'player', board: true })),
]
/** A place as rules name it: by itself, or as one player's own (`me.mat`). */
export const placeOf = (def: Def, id: string, whose: Expr = ref('me')): Expr => (places(def).find(p => p.id === id)?.each ? get(whose, id) : ref(id))
/** The last word of a name: `mat` of `me.mat`. */
const lastWord = (e: unknown): string | undefined => (!isNode(e) ? undefined : e.op === 'get' ? e.prop : e.op === 'ref' ? e.name : undefined)
/** The board a value names as a whole (`map`, a player's `me.mat`); undefined for anything else. */
export const boardNamed = (def: Def, e: unknown): string | undefined => { const id = lastWord(e); return id !== undefined && isBoard(def, id) ? id : undefined }
export const placeName = (def: Def, id: string): string => places(def).find(p => p.id === id)?.name ?? id

/** A board is spaces and links. Its shape says how they are laid out and which directions there are. */
export type Shape = 'square' | 'hex' | 'ring' | 'map'
export const shapeOf = (b: StudioBoard | undefined): Shape =>
  (b?.generate?.kind === 'grid' ? 'square' : b?.generate?.kind === 'hex' ? 'hex' : b?.generate?.kind === 'track' ? 'ring' : 'map')

/** Each direction of a shape: the words for it, and the kind of the links that lead that way. A drawn map's links have no
 *  kind: onwards is along a link from its first space to its second (`spaceAlong`, `model/point.ts`). */
export const WAYS: Record<Shape, Record<string, string>> = {
  square: { up: 'n', down: 's', left: 'w', right: 'e', 'up and left': 'nw', 'up and right': 'ne', 'down and left': 'sw', 'down and right': 'se' },
  hex: { left: 'w', right: 'e', 'up and left': 'nw', 'up and right': 'ne', 'down and left': 'sw', 'down and right': 'se' },
  ring: { onwards: 'next', backwards: 'prev' },
  map: { onwards: 'out', backwards: 'in' },
}
/** A way along a drawn board's links, not a kind of link. */
export const isAlong = (way: unknown): boolean => way === 'out' || way === 'in'
/** True of a link (`x`) that goes to a square beside, not to one that only touches at a corner. */
export const straightLink = (x: string): Expr => call('contains', list(...['n', 'e', 's', 'w'].map(lit)), get(ref(x), 'kind'))
/** The shapes where each player has their own forward. */
export const hasForward = (shape: Shape): boolean => shape === 'square' || shape === 'hex'

/** The ids of a board's spaces, in the order its painted rows are kept. */
export const spaceIds = (b: StudioBoard): string[] => {
  const g = b.generate
  if (!g) return (b.spaces ?? []).map(s => s.id)
  if ('count' in g) return Array.from({ length: g.count }, (_, i) => String(i))
  return Array.from({ length: g.rows * g.cols }, (_, i) => `${Math.floor(i / g.cols)},${i % g.cols}`)
}

/** What a space is called where it is chosen or painted. */
export const spaceName = (b: StudioBoard, id: string): string => {
  // A space drawn by hand is called what its designer named it; until then it has its number.
  const own = b.generate ? undefined : b.spaces?.find(s => s.id === id)?.label
  if (own && !/^\d+$/.test(own)) return own
  const [row, col] = id.split(',').map(Number)
  return col === undefined ? `space ${spaceIds(b).indexOf(id) + 1}` : `row ${row! + 1}, column ${col + 1}`
}

/** The place a kind of piece starts in: a board when it starts on a space. */
export const startPlace = (set: ComponentSet): string => set.zone.split('@')[0]!

/** What every space of a grid has besides what the designer gave it. */
export const SPACE_BUILTINS: Prop[] = [
  { id: 'row', name: 'row', type: 'number', fixed: true },
  { id: 'col', name: 'column', type: 'number', fixed: true },
]

/** What every link has: what it costs to go along it. */
export const LINK_BUILTINS: Prop[] = [{ id: 'cost', name: 'cost', type: 'number', fixed: true, link: true }]

/** The square each of a piece's players starts it on (one entry for a shared piece). */
export const startsOf = (item: ItemDef): string[] => (item.at === undefined ? [] : [item.at].flat())

/**
 * Every piece that starts on a board has a square: one for each seat when each player has their own. A square that is
 * missing or off the board is the first one; where each starts is the designer's to choose.
 */
export function placed(def: Def): Def {
  if (!boards(def).length && !def.components.some(c => c.items?.some(it => it.at !== undefined))) return def
  /** The one square a piece of a kind kept elsewhere may start on: the first of a board that grows. */
  const middle = (at: ItemDef['at']) => boards(def).some(b => grows(b) && at === middleKey(b.id))
  const components = def.components.map((c): ComponentSet => {
    const b = boardAt(def, startPlace(c))
    if (!b) return c.items?.some(it => it.at !== undefined && !middle(it.at)) ? { ...c, items: c.items.map(({ at, ...it }) => (middle(at) ? { ...it, at } : it)) } : c
    const each = c.scope === 'player'
    const ids = spaceIds(b)
    const valid = new Set(ids.map(id => `${b.id}@${id}`))
    const first = `${b.id}@${ids[0]}`, starts = (c.items ?? []).flatMap(startsOf).filter(k => valid.has(k)), together = starts.length > 1 && new Set(starts).size === 1
    // New pieces of a shared set on a grid take the empty squares in order, unless those there all set out together: then they join them. Elsewhere all may set out together, on the first.
    const free = !each && !together && b.generate && 'rows' in b.generate && !grows(b) ? [...valid].filter(k => !(c.items ?? []).some(it => startsOf(it).includes(k))) : []
    const items = (c.items ?? []).map((it): ItemDef => {
      const old = startsOf(it)
      const at = Array.from({ length: each ? def.meta.maxPlayers : 1 }, (_, seat) => (old[seat] && valid.has(old[seat]) ? old[seat] : free.shift() ?? (together ? starts[0]! : first)))
      // Squares of seats there are no longer are kept, so they are back when the seats are; the engine passes over them.
      const spare = old.slice(at.length)
      const end = spare.findIndex(k => !valid.has(k))
      return { ...it, at: each ? [...at, ...spare.slice(0, end < 0 ? spare.length : end)] : at[0]! }
    })
    return { ...c, zone: first, items }
  })
  return { ...def, components }
}

/** A property as it is written on a face or a square: "Cost 2", "Mud", or a list's own word; `end` goes after what is written. */
export function asWords(p: Prop, value: Expr, end = ''): Expr {
  // A worked-out value can be nothing (its viewer may not be told it), which is not a yes or a no.
  if (p.type === 'yesno') return { op: 'cond', if: p.worked === undefined ? value : bin('==', value, true), then: lit(p.name + end), else: lit('') }
  const words = p.type === 'number' ? bin('+', lit(`${p.name} `), value) : value
  return end ? bin('+', words, lit(end)) : words
}

/** Squares with something painted on them are tinted and say what it is, so it is never told by colour alone. */
const TINTS = ['#6b4e2e', '#2f5d8a', '#3f6b3a', '#7a3d6b', '#8a6d1f', '#5a5a66']

const pick = (test: Expr, then: Expr, other: Expr): Expr => ({ op: 'cond', if: test, then, else: other })

/** How a space or a link is drawn from what it has: its words, a tint, and the seat colour of a player it remembers. */
function drawn(of: 'space' | 'link', all: Prop[], had: Expr | null, named = false, quiet: ReadonlySet<string> = new Set()): { label: Expr; color?: Expr; name?: Expr } | undefined {
  // A remembered piece or place is an id, not something to write on a square.
  const props = all.filter(p => !!p.link === (of === 'link') && !['piece', 'place'].includes(p.type) && (p.worked === undefined || p.show) && (p.type !== 'player' || p.show))
  if (!props.length) return undefined
  const value = (prop: string) => get(ref(of), prop)
  let tint = 0
  const tints: [Expr, Expr][] = []
  const words = props.map(p => {
    if (p.type === 'player') { tints.unshift([bin('!=', value(p.id), null), call('seatColor', value(p.id))]); return pick(bin('==', value(p.id), null), lit(''), bin('+', get(value(p.id), 'name'), lit(' '))) }
    if (p.type === 'yesno') tints.push([p.worked === undefined && of === 'space' ? value(p.id) : bin('==', value(p.id), true), lit(TINTS[tint++ % TINTS.length]!)])
    if (p.type === 'list') p.values?.forEach(v => tints.push([bin('==', value(p.id), lit(v)), lit(TINTS[tint++ % TINTS.length]!)]))
    // Every board's links are drawn by one look, so a link is asked only for what it has.
    return of === 'link' && p.type !== 'yesno' ? pick(bin('==', value(p.id), null), lit(''), asWords(p, value(p.id), ' ')) : asWords({ ...p, ...(of === 'link' ? { worked: p.worked ?? true } : {}) }, value(p.id), ' ')
  })
  const joined = (list: Expr[]) => list.slice(1).reduce((all, w) => bin('+', all, w), list[0]!)
  // A space drawn by hand keeps its name in front of what it has: only the name tells two such spaces apart.
  const said = (list: Expr[]): Expr => (!list.length ? value('label') : named ? bin('+', bin('+', value('label'), lit(' ')), joined(list)) : pick(bin('==', joined(list), lit('')), value('label'), joined(list)))
  const color = tints.reduceRight<Expr>((rest, [test, c]) => pick(test, c, rest), null)
  const written = words.filter((_, i) => !quiet.has(props[i]!.id))
  return { label: had === null ? said(words) : words.reduce((all, w) => bin('+', all, w), had), ...(tints.length ? { color } : {}), ...(had === null && written.length < words.length ? { name: said(written) } : {}) }
}

/** A board with its spaces drawn from what they have: `quiet` properties are said but not written, and `image` is each space's picture. */
export function look(b: StudioBoard, all: Prop[], { quiet, image }: { quiet?: ReadonlySet<string>; image?: Expr } = {}): StudioBoard {
  const { view: _view, ...board } = b
  const space = drawn('space', all, null, !b.generate, quiet)
  return space || image ? { ...board, view: { space: { ...space, ...(image ? { image } : {}) } } } : board
}

/** Where a board's spaces lie and how big each is, in percent of the board: the engine's own layout (format reference 7, 12.1). */
export function laidOut(b: StudioBoard): { id: string; x: number; y: number; w: number; h: number }[] {
  const g = b.generate
  const ids = spaceIds(b)
  if (!g) return (b.spaces ?? []).map(s => ({ id: s.id, x: s.x ?? 50, y: s.y ?? 50, w: s.w ?? 12, h: s.h ?? 12 }))
  if (g.kind === 'track') {
    const side = Math.min(22, 270 / g.count)
    const [w, h] = [side / 1.6, side]
    return ids.map((id, i) => { const a = Math.PI / 2 + (2 * Math.PI * i) / g.count; return { id, x: 50 + (50 - w / 2 - 1) * Math.cos(a), y: 50 + (50 - h / 2 - 1) * Math.sin(a), w, h } })
  }
  if (g.kind === 'hex') {
    const high = 1.1547005383792515, step = 0.75 * high
    const [tw, th] = [g.cols + 0.5, step * (g.rows - 1) + high]
    return ids.map((id, i) => { const [r, c] = [Math.floor(i / g.cols), i % g.cols]; return { id, x: ((c + 0.5 + (r % 2 ? 0.5 : 0)) / tw) * 100, y: ((high / 2 + r * step) / th) * 100, w: 100 / tw, h: (high / th) * 100 } })
  }
  return ids.map((id, i) => { const [r, c] = [Math.floor(i / g.cols), i % g.cols]; return { id, x: ((c + 0.5) / g.cols) * 100, y: ((r + 0.5) / g.rows) * 100, w: 100 / g.cols, h: 100 / g.rows } })
}
/** Width over height of a board with no picture. */
export function shapeAspect(b: StudioBoard): number {
  const g = b.generate
  if (!g) return (b as { aspect?: number }).aspect ?? 1.5
  if (g.kind === 'track') return 1.6
  if (g.kind === 'hex') return (g.cols + 0.5) / (0.75 * 1.1547005383792515 * (g.rows - 1) + 1.1547005383792515)
  return g.cols / g.rows
}

/** How links are drawn, on whichever board: what one costs (once links differ in it), then what it has. */
export function linkLook(all: Prop[], costs: boolean): { label: Expr; color?: Expr } | undefined {
  const cost = get(ref('link'), 'cost')
  return drawn('link', all, costs ? pick(bin('==', cost, null), lit(''), bin('+', call('str', cost), lit(' '))) : lit(''))
}

/** What a method picks: its piece (`this`, which makes it a method of a kind) and a space of a board (`target`). */
export const pickOf = (action: ActionDef | undefined, name: 'this' | 'target') => action?.params?.find(p => p.name === name)

/** The board a method picks a space of; '' when it picks none. */
export function toOf(action: ActionDef | undefined): string {
  const from = pickOf(action, 'target')?.from
  if (from === undefined || !isNode(from) || from.op !== 'call') return ''
  return boardSet(from.fn === 'filter' ? from.args[0] : from) ?? ''
}

/** What a method picks on a board: one of its spaces or of its links, and whose board when each player has one. */
export function targetOf(action: ActionDef | undefined): { board: string; of: Expr; links: boolean } | undefined {
  const from = pickOf(action, 'target')?.from
  if (from === undefined || !isNode(from) || from.op !== 'call') return undefined
  const set = from.fn === 'filter' ? from.args[0] : from
  const of = boardOfSet(set)
  return of === undefined ? undefined : { board: boardSet(set)!, of, links: isLinks(set) }
}

/** A board that gets a new space wherever a piece is put on its edge. */
export const grows = (b: StudioBoard | undefined): boolean => !!b?.generate && 'grows' in b.generate && !!b.generate.grows
/** Where a growing board begins. */
export const middleKey = (board: string): string => `${board}@0,0`

/** A method that picks a space and then never uses it, so nothing goes there: almost always a missing Move. */
export function movesNowhere(action: ActionDef): boolean {
  const used = (v: unknown): boolean => typeof v === 'object' && v !== null && (((v as { op?: string }).op === 'ref' && (v as { name?: string }).name === 'target') || Object.values(v).some(used))
  return !!toOf(action) && !used(action.effect)
}

export const spacesOf = (board: Expr): Expr => call('spaces', board)
/** The different values a board's spaces have of one property: its rows, its columns, what is painted on it. */
export const groupsOf = (board: Expr, prop: string): Expr => call('distinct', call('map', spacesOf(board), lambda('x', path('x', prop))))
type Called = { op?: string; fn?: string; args?: Arg[] } | undefined
export function groupsIn(set: unknown): { board: Expr; prop: string } | undefined {
  const map = (set as Called)?.fn === 'distinct' ? ((set as Called)!.args![0] as Called) : undefined
  const board = map?.fn === 'map' ? boardOfSet(map.args![0]) : undefined
  const body = board && lambdaBody(map!.args![1])
  const prop = body === undefined ? undefined : pathOf(body as Expr)?.[1]
  return board && prop && same(groupsOf(board, prop), set as Expr) ? { board, prop } : undefined
}
/** The board, as it is named, whose spaces (or links) these all are. */
export const boardOfSet = (set: unknown): Expr | undefined => {
  const e = set as { op?: string; fn?: string; args?: Expr[] } | undefined
  return e?.op === 'call' && (e.fn === 'spaces' || e.fn === 'links') && e.args?.length === 1 && lastWord(e.args[0]) !== undefined ? e.args[0] : undefined
}
/** Its id. */
export const boardSet = (set: unknown): string | undefined => lastWord(boardOfSet(set))
/** The set is a board's links, not its spaces. */
export const isLinks = (set: unknown): boolean => boardOfSet(set) !== undefined && (set as { fn: string }).fn === 'links'
