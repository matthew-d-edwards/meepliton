// The one list every rules menu shows, as pure data: nodes in, rows out. Picker.tsx draws it.
//   - Find: typing searches every level at once, rows say their path ("Bank · Deal").
//   - A level of 10 entries or fewer is shown as it is; a longer one is a Here band, one row per kind with its count, one "Work it out" row
//     and at most two "Make" rows, so no level shows more than LEVEL_MAX rows at the top.
import type { MenuEntry } from './menus'
import type { SlotItem } from './sentence/slotTypes'
import { H } from './sentence/slotTypes'
import type { Starter } from './sentence/objectMenu'

export const LEVEL_MAX = 10
/** Here holds at most this many rows. */
export const HERE_MAX = 3
export const WORK_LABEL = 'Work it out'

export interface PickNode<T = unknown> {
  id: string
  label: string
  /** Said after the label: where the thing comes from ("cards ×10"). Searched too. */
  detail?: string
  /** A tooltip. */
  hint?: string
  /** What sort of thing: the heading it sits under when the level is long ("Places"). */
  kind?: string
  /** This move's own things come first. */
  here?: boolean
  /** "Make a pile…" rows go last; "Work out" ways are folded into one row. */
  role?: 'make' | 'work'
  /** Picking it asks for a name first ("New place…"). */
  ask?: { label: string; start?: string }
  children?: PickNode<T>[]
  /** What it opens is listed as it is, without kinds in between ("If…" opens onto the objects). */
  flat?: boolean
  disabled?: string
  /** Listed greyed: the game lacks what it needs, and picking it adds that. */
  ghost?: boolean
  /** With `ghost`: the palette item picking it adds. */
  adds?: string
  /** What picking it would write: Find lists one row for each (the best-placed). */
  same?: string
  value: T
}

export interface PickRow<T = unknown> {
  key: string
  label: string
  detail?: string
  hint?: string
  /** A kind row says how many it holds. */
  count?: number
  band?: 'Here'
  /** Picking it opens this level (a kind, an object, "Work it out"). */
  open?: PickNode<T>[]
  /** The level it opens lists its entries as they are (a kind, "Work it out"), without grouping again. */
  flat?: boolean
  /** Picking it picks this node. */
  node?: PickNode<T>
  disabled?: string
  ghost?: boolean
}

const fold = (s: string): string => s.toLowerCase().replace(/[\u2019\u2018]/g, "'")
const leaves = <T,>(ns: PickNode<T>[]): PickNode<T>[] => ns.flatMap(n => (n.children && n.children.length > 0 ? leaves(n.children) : [n]))
const rowOf = <T,>(n: PickNode<T>, label = n.label): PickRow<T> => (n.children && n.children.length > 0
  ? { key: n.id, label, detail: n.detail, hint: n.hint, open: n.children, flat: n.flat, disabled: n.disabled }
  : { key: n.id, label, detail: n.detail, hint: n.hint, node: n, disabled: n.disabled, ghost: n.ghost })

/** The entries of a level as rows, as they are. */
export const flatRows = <T,>(nodes: PickNode<T>[]): PickRow<T>[] => nodes.map(n => rowOf(n))

/** Every entry whose words (and the words of what it sits under) all contain what was typed; at most LEVEL_MAX, best first. */
export function findRows<T>(nodes: PickNode<T>[], query: string): PickRow<T>[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const hits: { row: PickRow<T>; score: number }[] = []
  const written = new Set<string>()
  const walk = (ns: PickNode<T>[], path: string[]): void => {
    for (const n of ns) {
      const own = fold([n.label, n.detail ?? ''].join(' '))
      const all = `${own} ${fold(path.join(' '))} ${fold(n.kind ?? '')}`
      if (words.every(w => all.includes(w))) {
        if ((!n.children || n.children.length === 0) && !(n.same !== undefined && written.has(n.same))) {
          if (n.same !== undefined) written.add(n.same)
          const label = path.length > 0 ? `${path.join(' \u00B7 ')} \u00B7 ${n.label}` : n.label
          const l = fold(n.label)
          hits.push({ row: { key: n.id, label, detail: n.detail, hint: n.hint, node: n, disabled: n.disabled, ghost: n.ghost }, score: (l === fold(query).trim() ? -2 : l.startsWith(fold(query).trim()) ? -1 : l.startsWith(words[0]) ? 0 : l.includes(words[0]) ? 1 : 2) + path.length * 3 })
        }
      }
      if (n.children) walk(n.children, [...path, n.label])
    }
  }
  walk(nodes, [])
  // An object matched by its own name opens, even though its verbs do not all say the word.
  const objects: PickRow<T>[] = []
  const walkObjects = (ns: PickNode<T>[]): void => {
    for (const n of ns) {
      if (n.children && n.children.length > 0) {
        if (words.every(w => fold(n.label).includes(w)) && !hits.some(h => h.row.node && n.children!.includes(h.row.node))) objects.push(rowOf(n))
        walkObjects(n.children)
      }
    }
  }
  walkObjects(nodes)
  const sorted = hits.sort((a, b) => a.score - b.score).map(h => h.row)
  const found = [...objects, ...sorted]
  return (found.length > 0 ? found : nearest(nodes, words)).slice(0, LEVEL_MAX)
}

const SMALL = new Set(['a', 'an', 'the', 'to', 'of', 'on', 'in', 'their', 'and', 'or'])
/** Nothing says all of it: the entries that say the most of its words that tell something. */
function nearest<T>(nodes: PickNode<T>[], words: string[]): PickRow<T>[] {
  const telling = words.filter(w => !SMALL.has(w))
  const all = leaves(nodes).map(n => { const own = fold(`${n.label} ${n.detail ?? ''} ${n.kind ?? ''}`); return { n, score: telling.filter(w => own.includes(w)).length } })
  return all.filter(x => x.score > 0).sort((a, b) => b.score - a.score).map(x => rowOf(x.n))
}

/** The rows of one level with nothing typed. */
export function levelRows<T>(nodes: PickNode<T>[], top = false): PickRow<T>[] {
  const flat = (): PickRow<T>[] => nodes.map(n => rowOf(n))
  // Small and nested: every verb on one row ("Pile · Shuffle").
  if (top && nodes.some(n => n.children?.length) && leaves(nodes).length <= LEVEL_MAX) {
    // A move listed at the top is not listed again under its thing.
    const listed = new Set(nodes.flatMap(n => (n.same !== undefined && !n.children?.length ? [n.same] : [])))
    return nodes.flatMap(n => (n.children && n.children.length > 0 ? n.children.filter(c => c.same === undefined || !listed.has(c.same)).map(c => ({ ...rowOf(c, `${n.label} \u00B7 ${c.label}`), key: `${n.id}/${c.id}` })) : [rowOf(n)]))
  }
  if (nodes.length <= LEVEL_MAX) return flat()

  const here: PickNode<T>[] = []
  const makes: PickNode<T>[] = []
  const works: PickNode<T>[] = []
  const kinds = new Map<string, PickNode<T>[]>()
  const bare: PickNode<T>[] = []
  for (const n of nodes) {
    if (n.role === 'make') makes.push(n)
    else if (n.role === 'work') works.push(n)
    else if (n.here) here.push(n)
    else if (n.kind) kinds.set(n.kind, [...(kinds.get(n.kind) ?? []), n])
    else bare.push(n)
  }
  // One kind, nothing else: the kind is the level (the spaces of a board); it scrolls and Find narrows it.
  if (here.length === 0 && makes.length === 0 && works.length === 0 && bare.length === 0 && kinds.size <= 1) return flat()
  // A here object with a few things in it shows those things; with many, it stays one row.
  const hereRows: PickRow<T>[] = []
  for (const h of here) {
    const kids = h.children ?? []
    if (kids.length > 0 && kids.length <= HERE_MAX - hereRows.length) hereRows.push(...kids.map(k => ({ ...rowOf(k), band: 'Here' as const })))
    else hereRows.push({ ...rowOf(h), band: 'Here' as const })
  }
  const hereBand = hereRows.length <= HERE_MAX ? hereRows : [{ key: 'here', label: here[0]?.kind ?? here[0]?.label ?? 'Here', open: here, band: 'Here' as const, flat: true } as PickRow<T>]
  const tail: PickRow<T>[] = []
  if (works.length > 0) tail.push({ key: 'work', label: WORK_LABEL, open: works, flat: true })
  if (makes.length <= 2) tail.push(...makes.map(m => rowOf(m)))
  else tail.push({ key: 'make', label: 'Make\u2026', open: makes, flat: true })

  // Every kind is one row; the smallest kinds (generic steps first) are spread into their own rows while the level still fits.
  const fixed = hereBand.length + tail.length + bare.length
  const order = [...kinds].sort((x, y) => x[1].length - y[1].length || (x[0] === 'Steps' ? -1 : 0) - (y[0] === 'Steps' ? -1 : 0))
  let room = LEVEL_MAX - fixed - kinds.size
  const spread = new Set<string>()
  for (const [k, ns] of order) if (ns.length - 1 <= room) { spread.add(k); room -= ns.length - 1 }
  let body: PickRow<T>[] = []
  for (const [k, ns] of kinds) body.push(...(spread.has(k) ? ns.map(n => rowOf(n)) : [{ key: `kind:${k}`, label: k, count: ns.length, open: ns, flat: true } as PickRow<T>]))
  body.push(...bare.map(n => rowOf(n)))
  // Still too long: the smallest kinds join one row.
  while (hereBand.length + body.length + tail.length > LEVEL_MAX && body.length > 2) {
    const small = body.filter(r => r.open).sort((a, b) => (a.count ?? 0) - (b.count ?? 0)).slice(0, 2)
    if (small.length < 2) break
    const merged: PickNode<T>[] = small.flatMap(r => r.open ?? [])
    body = [...body.filter(r => !small.includes(r)), { key: 'kind:Game', label: 'Game', count: merged.length, open: merged, flat: true }]
  }
  return [...hereBand, ...body, ...tail]
}

/** How many entries a picker can reach, and the most clicks it takes to reach one. */
export function reach<T>(nodes: PickNode<T>[]): { entries: number; clicks: number; top: number } {
  const walk = (rows: PickRow<T>[], depth: number): { entries: number; clicks: number } => {
    let entries = 0
    let clicks = depth
    for (const r of rows) {
      if (r.node) { entries += 1; clicks = Math.max(clicks, depth) } else if (r.open) {
        const sub = walk(r.flat ? flatRows(r.open) : levelRows(r.open), depth + 1)
        entries += sub.entries; clicks = Math.max(clicks, sub.clicks)
      }
    }
    return { entries, clicks }
  }
  const top = levelRows(nodes, true)
  return { ...walk(top, 1), top: top.length }
}

// ── What each menu hands the Picker ──────────────────────────────────────────

const WORK_KINDS = new Set<string>([H.work, 'Work out'])

/** An "Add step" / "Add condition" tree: the object the move is about comes first, "Make" rows last, "Work out" folded. */
export function fromStarters<T>(list: Starter<T>[]): PickNode<Starter<T>>[] {
  const node = (s: Starter<T>): PickNode<Starter<T>> => ({
    id: s.id, label: s.label, detail: s.detail, hint: s.description, kind: s.heading || undefined,
    here: s.here || s.id.startsWith('obj-this-') || undefined, flat: s.flat, ghost: s.adds ? true : undefined, adds: s.adds,
    role: s.heading === 'Make' ? 'make' : s.heading && WORK_KINDS.has(s.heading) ? 'work' : undefined,
    children: s.children?.map(node), value: s,
  })
  return list.map(node)
}

/** A menu of plain entries, or one with a second level (an object and what it raises). */
export function fromEntries(list: MenuEntry[]): PickNode<MenuEntry>[] {
  const node = (e: MenuEntry): PickNode<MenuEntry> => ({
    id: e.id, label: e.label, detail: e.detail, hint: e.description, kind: e.heading || undefined, disabled: e.disabled && !e.fix ? e.disabled : undefined, ghost: e.fix ? true : undefined,
    children: e.children?.map(node), value: e,
  })
  return list.map(node)
}

/** The short list of a slot: its own picks first (Here), then each kind of thing, then ways to work something out and to make one. */
const HERE_GROUPS = new Set<string>([H.same, H.picks, H.steps, H.inputs])
export function fromSlotItems(items: SlotItem[]): PickNode<SlotItem>[] {
  return items.map(i => ({
    id: i.id, label: i.short ?? i.label, detail: i.detail,
    kind: i.group || undefined,
    here: HERE_GROUPS.has(i.group) || undefined,
    role: i.group === H.make ? 'make' : i.group === H.work ? 'work' : undefined,
    ask: i.make && i.make.kind !== 'total' ? { label: `Name of the new ${i.make.kind === 'value' ? 'value' : i.make.kind === 'calc' ? 'calculation' : i.make.kind}`, start: i.make.start } : undefined,
    value: i,
  }))
}

/** On a slot that takes a number, a number typed into Find is a row of its own: "Use 7". */
export function typedNumber(items: SlotItem[]): ((query: string) => PickNode<SlotItem> | null) | undefined {
  const numberItem = items.find(i => i.op === 'num')
  if (!numberItem) return undefined
  return q => (/^-?\d+(\.\d+)?$/.test(q) ? { id: `use-${q}`, label: `Use ${q}`, value: { ...numberItem, id: `use-${q}`, label: `Use ${q}`, node: Number(q) } } : null)
}
