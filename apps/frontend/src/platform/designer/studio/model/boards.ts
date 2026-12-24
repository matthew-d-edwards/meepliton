// A board is a place made of spaces: a grid of squares. Its spaces have properties like a kind of piece's rows do (`rowsOf`
// and `setRows`), pieces start on them (`items[].at`), and a method may pick one of them as well as its piece.
import type { ActionDef, ComponentSet, ItemDef } from '../../../../engine/types'
import { bin, call, get, isNode, lit, pathOf, ref, type Expr } from './ast'
import type { Def, Prop, StudioBoard } from './objects'

export const boards = (def: Def): StudioBoard[] => def.boards ?? []
export const boardAt = (def: Def, id: string): StudioBoard | undefined => boards(def).find(b => b.id === id)
export const isBoard = (def: Def, id: string): boolean => boardAt(def, id) !== undefined

/** Where pieces can be: the piles and rows, and the boards. */
export interface Place { id: string; name: string; each: boolean; board: boolean }
export const places = (def: Def): Place[] => [
  ...def.zones.map(z => ({ id: z.id, name: z.label ?? z.id, each: z.scope === 'player', board: false })),
  ...boards(def).map(b => ({ id: b.id, name: b.label ?? b.id, each: false, board: true })),
]
export const placeName = (def: Def, id: string): string => places(def).find(p => p.id === id)?.name ?? id

/** The ids of a board's squares, row by row. */
export const squares = (b: StudioBoard): string[] =>
  Array.from({ length: b.generate.rows * b.generate.cols }, (_, i) => `${Math.floor(i / b.generate.cols)},${i % b.generate.cols}`)

/** The place a kind of piece starts in: a board when it starts on a space. */
export const startPlace = (set: ComponentSet): string => set.zone.split('@')[0]!

/** What every space has besides what the designer gave it. */
export const SPACE_BUILTINS: Prop[] = [
  { id: 'row', name: 'row', type: 'number', fixed: true },
  { id: 'col', name: 'column', type: 'number', fixed: true },
]

/** The square each of a piece's players starts it on (one entry for a shared piece). */
export const startsOf = (item: ItemDef): string[] => (item.at === undefined ? [] : [item.at].flat())

/**
 * Every piece that starts on a board has a square: one for each seat when each player has their own. A square that is
 * missing or off the board becomes a free one, a player's first piece going to a corner.
 */
export function placed(def: Def): Def {
  if (!boards(def).length) return def
  const taken = new Set<string>()
  const on = (set: ComponentSet) => boardAt(def, startPlace(set))
  const keysOf = (b: StudioBoard) => new Set(squares(b).map(id => `${b.id}@${id}`))
  const seatsOf = (c: ComponentSet) => (c.scope === 'player' ? def.meta.maxPlayers : 1)
  for (const c of def.components) {
    const b = on(c)
    if (b) c.items?.forEach(it => startsOf(it).slice(0, seatsOf(c)).forEach(k => { if (keysOf(b).has(k)) taken.add(k) }))
  }
  const components = def.components.map((c): ComponentSet => {
    const b = on(c)
    if (!b) return c.items?.some(it => it.at !== undefined) ? { ...c, items: c.items.map(({ at: _at, ...it }) => it) } : c
    const each = c.scope === 'player'
    const valid = keysOf(b)
    const { rows, cols } = b.generate
    const corners = [[0, 0], [rows - 1, cols - 1], [0, cols - 1], [rows - 1, 0]].map(([r, k]) => `${b.id}@${r},${k}`)
    const free = (seat: number, row: number) => {
      const key = each && row === 0 && corners[seat] && !taken.has(corners[seat]) ? corners[seat]
        : [...valid].find(k => !taken.has(k)) ?? `${b.id}@0,0`
      taken.add(key)
      return key
    }
    const items = (c.items ?? []).map((it, row): ItemDef => {
      const old = startsOf(it)
      const at = Array.from({ length: seatsOf(c) }, (_, seat) => (old[seat] && valid.has(old[seat]) ? old[seat] : free(seat, row)))
      // Squares of seats there are no longer are kept, so they are back when the seats are; the engine passes over them.
      const spare = old.slice(at.length)
      const end = spare.findIndex(k => !valid.has(k))
      return { ...it, at: each ? [...at, ...spare.slice(0, end < 0 ? spare.length : end)] : at[0]! }
    })
    return { ...c, zone: `${b.id}@0,0`, items }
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

export function look(b: StudioBoard, all: Prop[]): StudioBoard {
  const { view: _view, ...board } = b
  // A remembered player or piece is an id, not something to write on a square.
  const props = all.filter(p => !['player', 'piece', 'place'].includes(p.type) && (p.worked === undefined || p.show))
  if (!props.length) return board
  const space = (prop: string) => get(ref('space'), prop)
  const pick = (test: Expr, then: Expr, other: Expr): Expr => ({ op: 'cond', if: test, then, else: other })
  let tint = 0
  const tints: [Expr, string][] = []
  const words = props.map(p => {
    if (p.type === 'yesno') tints.push([p.worked === undefined ? space(p.id) : bin('==', space(p.id), true), TINTS[tint++ % TINTS.length]!])
    if (p.type === 'list') p.values?.forEach(v => tints.push([bin('==', space(p.id), lit(v)), TINTS[tint++ % TINTS.length]!]))
    return asWords(p, space(p.id), ' ')
  })
  const text = words.reduce((all, w) => bin('+', all, w))
  const color = tints.reduceRight<Expr>((rest, [test, c]) => pick(test, lit(c), rest), null)
  return { ...board, view: { space: { label: pick(bin('==', text, lit('')), space('label'), text), ...(tints.length ? { color } : {}) } } }
}

/** What a method picks: its piece (`this`, which makes it a method of a kind) and a space of a board (`target`). */
export const pickOf = (action: ActionDef | undefined, name: 'this' | 'target') => action?.params?.find(p => p.name === name)

/** The board a method picks a space of; '' when it picks none. */
export function toOf(action: ActionDef | undefined): string {
  const from = pickOf(action, 'target')?.from
  if (from === undefined || !isNode(from) || from.op !== 'call') return ''
  const set = (from.fn === 'filter' ? from.args[0] : from) as Expr
  return isNode(set) && set.op === 'call' && set.fn === 'spaces' ? (pathOf(set.args[0]!)?.[0] ?? '') : ''
}

/** A method that picks a space and then never uses it, so nothing goes there: almost always a missing Move. */
export function movesNowhere(action: ActionDef): boolean {
  const used = (v: unknown): boolean => typeof v === 'object' && v !== null && (((v as { op?: string }).op === 'ref' && (v as { name?: string }).name === 'target') || Object.values(v).some(used))
  return !!toOf(action) && !used(action.effect)
}

export const spacesOf = (board: string): Expr => call('spaces', ref(board))
/** The board whose spaces these are, when the set is every space of one. */
export const boardSet = (set: unknown): string | undefined => {
  const e = set as { op?: string; fn?: string; args?: Expr[] } | undefined
  return e?.op === 'call' && e.fn === 'spaces' && e.args?.length === 1 ? pathOf(e.args[0]!)?.[0] : undefined
}
