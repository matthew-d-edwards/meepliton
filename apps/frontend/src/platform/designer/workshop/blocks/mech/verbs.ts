// "Can do" verbs: Move, Play, Draw and Promote. Each one is a block that writes whole actions, functions, values and rules.
// Plan: docs/ui-plans/workshop-make-by-doing.md, 3.1 to 3.3. The generated text reads like the example games (checkers, crazy-eights).
import type { BoardDef, ComponentSet, GameDefinition, Json, ZoneDef } from '../../../../../engine/types'
import { isToggleValue } from '../../../../../engine/values'
import type { Question } from '../types'
import { tokensIn } from '../../sentence/picks'
import { spaced } from '../../sentence/words'
import { readSheet } from '../../sheet/sheetModel'
import { validBlocks } from '../blockRead'
import type { BlockKind, GenCtx, Output, Settings } from '../types'
import { PASS_TURN } from '../turn'
import { generateTrack, trackControls, trackLine, trackOf } from './trackMove'

const text = (s: string): string => JSON.stringify(s)
const num = (s: Settings, k: string, d: number): number => { const v = Number(s[k]); return Number.isFinite(v) ? Math.trunc(v) : d }
const str = (s: Settings, k: string, d = ''): string => (typeof s[k] === 'string' ? (s[k] as string) : d)
const bool = (s: Settings, k: string, d: boolean): boolean => (typeof s[k] === 'boolean' ? (s[k] as boolean) : d)
const strs = (s: Settings, k: string): string[] => (Array.isArray(s[k]) ? (s[k] as Json[]).filter((x): x is string => typeof x === 'string') : [])
const opts = (list: { id: string; label?: string }[]): { value: string; label: string }[] => list.map(x => ({ value: x.id, label: x.label || x.id }))
const yesno = (id: string, label: string, s: Settings, d: boolean): Question => ({ id, label, kind: 'yesno', default: bool(s, id, d) })

// ── What the definition has ──────────────────────────────────────────────────

export type Cell = [number, number]
export type BoardKind = 'grid' | 'hex'
export const HEX_DIRS = ['nw', 'ne', 'w', 'e', 'sw', 'se']

export const boardKindOf = (b: BoardDef): BoardKind | null => (b.generate?.kind === 'grid' || b.generate?.kind === 'hex' ? b.generate.kind : null)
export const stepBoards = (d: GameDefinition): BoardDef[] => (d.boards ?? []).filter(b => boardKindOf(b) !== null)
const shared = (d: GameDefinition): ZoneDef[] => (d.zones ?? []).filter(z => z.scope === 'shared')
/** The first shared place that is not the built-in table and not `not`, so a default lands on something the designer made. */
const pickShared = (d: GameDefinition, not: string): ZoneDef | undefined => shared(d).find(z => z.id !== not && z.id !== 'table') ?? shared(d).find(z => z.id !== not)
const mine = (d: GameDefinition): ZoneDef[] => (d.zones ?? []).filter(z => z.scope === 'player')

/** Yes/no values a piece type carries (`state`): what Promote sets and Move can key a second pattern on. */
export function togglesOf(set: ComponentSet | undefined): string[] {
  return (set?.vars ?? []).filter(isToggleValue).map(v => v.id)
}

/** The value columns of a piece type (suit, rank...). */
export function propsOf(set: ComponentSet | undefined): string[] {
  if (!set) return []
  const m = readSheet(set)
  const cols = m ? m.columns : Object.keys(set.product ?? {})
  return [...new Set([...cols, ...Object.keys(set.props ?? {})])]
}

export function valuesOf(set: ComponentSet | undefined, prop: string): string[] {
  if (!set) return []
  const out: string[] = []
  const add = (v: unknown): void => { if (v !== undefined && !Array.isArray(v)) { const t = String(v); if (!out.includes(t)) out.push(t) } }
  for (const v of set.product?.[prop] ?? []) add(v)
  for (const it of set.items ?? []) add(it.props?.[prop])
  add(set.props?.[prop])
  return out
}

/** A test that picks this piece type out from the others on a board, when a fixed value tells them apart. */
function kindTest(def: GameDefinition, comp: ComponentSet, v: string): string {
  if ((def.components ?? []).length < 2) return ''
  for (const [k, val] of Object.entries(comp.props ?? {})) {
    if ((def.components ?? []).every(o => o === comp || o.props?.[k] === undefined || o.props[k] !== val)) return ` and ${v}.${k} == ${JSON.stringify(val)}`
  }
  return ''
}

const compOf = (d: GameDefinition, id: string): ComponentSet | undefined => (d.components ?? []).find(c => c.id === id)
const boardOf = (d: GameDefinition, id: string): BoardDef | undefined => (d.boards ?? []).find(b => b.id === id)

// ── Move ─────────────────────────────────────────────────────────────────────

export type Offset = Cell | string
export interface MoveSet {
  piece: string; board: string
  /** Squares the piece may go to, as (row, column) from the piece with up as -1; on a hex board, the link names. */
  offs: Offset[]
  flag: string; flagOffs: Offset[]
  /** Slides along each painted direction, as far as it can go (`range` 0) or at most `range` squares. */
  slide: boolean; range: number; onto: 'empty' | 'foe'; capture: 'none' | 'jump'
  must: boolean; chain: boolean; taken: string; endsTurn: boolean; mirror: boolean
}

const asOffs = (v: Json | undefined): Offset[] => (Array.isArray(v) ? v.flatMap((x): Offset[] => (typeof x === 'string' ? [x] : Array.isArray(x) && x.length === 2 && typeof x[0] === 'number' && typeof x[1] === 'number' ? [[x[0], x[1]] as Cell] : [])) : [])

export function readMove(s: Settings): MoveSet {
  return {
    piece: str(s, 'piece'), board: str(s, 'board'), offs: asOffs(s.offs), flag: str(s, 'flag'), flagOffs: asOffs(s.flagOffs),
    slide: s.mode === 'slide', range: s.mode === 'slide' && typeof s.range === 'number' && s.range >= 2 ? Math.floor(s.range) : 0, onto: s.onto === 'foe' ? 'foe' : 'empty', capture: s.capture === 'jump' ? 'jump' : 'none',
    must: bool(s, 'must', true), chain: bool(s, 'chain', true), taken: str(s, 'taken'), endsTurn: bool(s, 'endsTurn', true), mirror: bool(s, 'mirror', true),
  }
}

const offLit = (o: Offset): string => (typeof o === 'string' ? text(o) : `[${o[0]}, ${o[1]}]`)
const listLit = (l: Offset[]): string => `[${l.map(offLit).join(', ')}]`

function generateMove(ctx: GenCtx, s: Settings): Output | { error: string } {
  if (trackOf(ctx.def, str(s, 'board'))) return generateTrack(ctx, s)
  const m = readMove(s)
  const def = ctx.def
  const comp = compOf(def, m.piece)
  const board = boardOf(def, m.board)
  if (!comp) return { error: 'That piece is not here any more.' }
  if (!board || !boardKindOf(board)) return { error: 'Pick a grid or hex board.' }
  const hex = boardKindOf(board) === 'hex'
  if (m.offs.length === 0) return { error: 'Paint at least one square.' }
  const owned = comp.scope === 'player'
  const jump = m.capture === 'jump' && owned && !m.slide
  const foe = m.onto === 'foe' && owned
  const takes = jump || foe
  if (takes && !(def.zones ?? []).some(z => z.id === m.taken)) return { error: 'Pick where captured pieces go.' }
  const chain = jump && m.chain && m.endsTurn
  const must = jump && m.must
  const flagOn = m.flag !== '' && togglesOf(comp).includes(m.flag) && m.flagOffs.length > 0
  const p = comp.id
  const f = (n: string): string => ctx.id('functions', `${p}${n}`)
  const [offs, dirs, nb, line, own, steps, foes] = [f('Offsets'), f('Dirs'), f('Next'), f('Line'), f('Mine'), f('Steps'), f('Foe')]
  const [cut, run, land, canJump, jumps, anyJump] = [f('Cut'), f('Run'), f('Land'), f('CanJump'), f('Jumps'), f('AnyJump')]
  const functions: { id: string; params: string[]; body: string }[] = []
  const fn = (id: string, params: string[], body: string): void => { functions.push({ id, params, body }) }

  fn(offs, ['c'], flagOn ? `c.${m.flag} ? ${listLit(m.flagOffs)} : ${listLit(m.offs)}` : listLit(m.offs))
  const faces = m.mirror && owned
  fn(dirs, ['c'], !faces ? `${offs}(c)`
    : hex ? `map(${offs}(c), d => c.owner == at(players, 0) ? d : d == "ne" ? "se" : d == "se" ? "ne" : d == "nw" ? "sw" : d == "sw" ? "nw" : d)`
      : `map(${offs}(c), d => [at(d, 0) * (c.owner == at(players, 0) ? 1 : -1), at(d, 1)])`)
  fn(nb, ['s', 'd'], hex ? 'go(s, d)' : 'space(s.board, s.row + at(d, 0), s.col + at(d, 1))')
  fn(foes, ['c', 's'], 'count(s) > 0 and last(s).owner != c.owner')
  fn(own, ['pl'], `map(filter(spaces(${board.id}), s => count(s) > 0${owned ? ' and last(s).owner == pl' : ''}${kindTest(def, comp, 'last(s)')}), s => last(s))`)
  if (m.slide) {
    const ln = `${line}(c, d)`
    fn(line, ['c', 'd'], hex ? 'ray(spaceOf(c), d)' : 'ray(spaceOf(c), x => space(x.board, x.row + at(d, 0), x.col + at(d, 1)))')
    fn(cut, ['c', 'd'], `indexOf(map(${ln}, s => count(s) == 0 ? 0 : 1), 1) < 0 ? count(${ln}) : indexOf(map(${ln}, s => count(s) == 0 ? 0 : 1), 1)`)
    // With a range, only the first `range` squares count: the blocked square is reachable (to take) only when it is within reach.
    const reach = m.range > 0 ? `min(${cut}(c, d), ${m.range})` : `${cut}(c, d)`
    const within = m.range > 0 ? ` and ${cut}(c, d) < ${m.range}` : ''
    fn(run, ['c', 'd'], foe
      ? `flatten([take(${ln}, ${reach}), ${cut}(c, d) < count(${ln})${within} and ${foes}(c, at(${ln}, ${cut}(c, d))) ? [at(${ln}, ${cut}(c, d))] : []])`
      : `take(${ln}, ${reach})`)
    fn(steps, ['c'], `flatten(map(${dirs}(c), d => ${run}(c, d)))`)
  } else {
    fn(steps, ['c'], `filter(map(${dirs}(c), d => ${nb}(spaceOf(c), d)), s => s != null and (count(s) == 0${foe ? ` or ${foes}(c, s)` : ''}))`)
  }
  if (jump) {
    fn(land, ['c', 'd'], `${nb}(spaceOf(c), d) == null ? null : ${nb}(${nb}(spaceOf(c), d), d)`)
    fn(canJump, ['c', 'd'], `${nb}(spaceOf(c), d) != null and ${foes}(c, ${nb}(spaceOf(c), d)) and ${land}(c, d) != null and count(${land}(c, d)) == 0`)
    fn(jumps, ['c'], `map(filter(${dirs}(c), d => ${canJump}(c, d)), d => ${land}(c, d))`)
    fn(anyJump, ['pl'], `any(${own}(pl), c => count(${jumps}(c)) > 0)`)
  }

  const vars = chain ? [{ id: ctx.id('vars', `${p}Chain`), scope: 'shared' as const, initial: null, type: 'piece' as const, kind: comp.id, label: `${p} that must keep jumping`, show: false }] : []
  const chainId = vars[0]?.id ?? ''
  const moveId = ctx.id('actions', `${p}Move`)
  const jumpId = jump ? ctx.id('actions', `${p}Jump`) : ''
  const word = (ctx.def.actions ?? []).some(a => a.id !== moveId && a.label === 'Move') ? `Move ${p}` : 'Move'
  const pass = m.endsTurn ? `\n${PASS_TURN}` : ''
  const drag = { drag: { piece: 'piece', to: 'to' } }

  const stepFrom = must ? `${anyJump}(me) ? [] : filter(${own}(me), c => count(${steps}(c)) > 0)`
    : chain ? `${chainId} != null ? [] : filter(${own}(me), c => count(${steps}(c)) > 0)`
      : `filter(${own}(me), c => count(${steps}(c)) > 0)`
  const grab = foe ? `if (count(to) > 0) {\n  move(last(to), ${m.taken});\n  log(me.name + " captures a piece.");\n}\n` : ''
  const actions = [{
    id: moveId, label: word,
    params: [{ name: 'piece', label: 'Piece', from: stepFrom }, { name: 'to', label: 'Move to', from: `${steps}(piece)` }],
    input: drag, require: [],
    effect: `${grab}move(piece, to);\nlog(me.name + " moves to " + to.label + ".");${pass}`,
  }]
  if (jump) {
    const after = chain
      ? `\nif (count(${jumps}(piece)) > 0) {\n  ${chainId} = piece;\n  log(me.name + " must jump again.");\n} else {\n  ${chainId} = null;\n  ${PASS_TURN}\n}`
      : pass
    actions.push({
      id: jumpId, label: `Jump`,
      params: [
        { name: 'piece', label: 'Piece', from: chain ? `${chainId} != null ? [${chainId}] : filter(${own}(me), c => count(${jumps}(c)) > 0)` : `filter(${own}(me), c => count(${jumps}(c)) > 0)` },
        { name: 'to', label: 'Land on', from: `${jumps}(piece)` },
      ],
      input: drag, require: [],
      effect: `var start = spaceOf(piece);\nvar dir = first(filter(${dirs}(piece), d => ${land}(piece, d) == to));\nmove(last(${nb}(start, dir)), ${m.taken});\nmove(piece, to);\nlog(me.name + " jumps to " + to.label + " and captures a piece.");${after}`,
    })
  }
  return { functions, vars, actions }
}

export const moveKind: BlockKind = {
  kind: 'verb.move', group: 'verb', title: 'Move', icon: '\u2197', tip: 'Paint where a piece may go', derived: true,
  line: (d, s) => (trackOf(d, str(s, 'board')) ? trackLine(d, s) : null),
  // A move along a track is asked first (OfferPrompt), so the tile's own starting point is a grid or hex board.
  start(d) {
    const board = stepBoards(d)[0] ?? (d.boards ?? []).find(b => b.generate?.kind === 'track')
    if (!board) return { reason: 'Add a board first' }
    const comp = (d.components ?? []).find(c => c.scope === 'player') ?? (d.components ?? [])[0]
    if (!comp) return { reason: 'Add a piece first' }
    const hex = boardKindOf(board) === 'hex'
    return { set: { piece: comp.id, board: board.id, offs: hex ? ['nw', 'ne'] : [[-1, 0]], flag: '', flagOffs: [], mode: 'step', onto: 'empty', capture: 'none', must: true, chain: true, taken: pickShared(d, comp.zone)?.id ?? '', endsTurn: true, mirror: comp.scope === 'player' } }
  },
  controls(d, s) {
    if (trackOf(d, str(s, 'board'))) return [...trackControls(d, s), yesno('endsTurn', 'Ends turn', s, true)]
    const m = readMove(s)
    const comp = compOf(d, m.piece)
    const owned = comp?.scope === 'player'
    const q: Question[] = [
      { id: 'piece', label: 'Piece', kind: 'choice', options: opts(d.components ?? []), default: m.piece },
      { id: 'board', label: 'Board', kind: 'choice', options: opts(stepBoards(d)), default: m.board },
    ]
    if (owned) {
      q.push({ id: 'onto', label: 'Onto', kind: 'choice', options: [{ value: 'empty', label: 'Empty' }, { value: 'foe', label: 'Empty or opponent (takes it)' }], default: m.onto })
      if (!m.slide) q.push({ id: 'capture', label: 'Capture', kind: 'choice', options: [{ value: 'none', label: 'None' }, { value: 'jump', label: 'Jump over' }], default: m.capture })
      if (m.onto === 'foe' || (m.capture === 'jump' && !m.slide)) q.push({ id: 'taken', label: 'Taken go to', kind: 'choice', options: opts(shared(d)), default: m.taken })
      if (m.capture === 'jump' && !m.slide) {
        q.push(yesno('must', 'Must', s, true))
        if (m.endsTurn) q.push(yesno('chain', 'Keep going', s, true))
      }
      q.push(yesno('mirror', 'Flip for seat 2', s, true))
    }
    const tg = togglesOf(comp)
    if (tg.length > 0) q.push({ id: 'flag', label: 'Second pattern when', kind: 'choice', options: [{ value: '', label: 'Never' }, ...tg.map(t => ({ value: t, label: t }))], default: m.flag })
    q.push(yesno('endsTurn', 'Ends turn', s, true))
    return q
  },
  generate: generateMove,
}

// ── Promote ──────────────────────────────────────────────────────────────────

export const promoteKind: BlockKind = {
  kind: 'verb.promote', group: 'verb', title: 'Promote', icon: '\u265B', tip: 'A piece that reaches the far row gets a yes/no value switched on',
  start(d) {
    const board = stepBoards(d)[0]
    const comp = (d.components ?? []).find(c => c.scope === 'player' && togglesOf(c).length > 0)
    if (!board) return { reason: 'Add a grid or hex board first' }
    if (!comp) return { reason: 'Give a player piece a yes/no value first' }
    return { set: { piece: comp.id, board: board.id, flag: togglesOf(comp)[0] } }
  },
  controls(d, s) {
    const comp = compOf(d, str(s, 'piece'))
    return [
      { id: 'piece', label: 'Piece', kind: 'choice', options: opts((d.components ?? []).filter(c => c.scope === 'player')), default: str(s, 'piece') },
      { id: 'board', label: 'Board', kind: 'choice', options: opts(stepBoards(d)), default: str(s, 'board') },
      { id: 'flag', label: 'Reaching the far row sets', kind: 'choice', options: togglesOf(comp).map(t => ({ value: t, label: t })), default: str(s, 'flag') },
    ]
  },
  generate(ctx, s) {
    const comp = compOf(ctx.def, str(s, 'piece'))
    const board = boardOf(ctx.def, str(s, 'board'))
    const flag = str(s, 'flag')
    if (!comp || comp.scope !== 'player') return { error: 'Pick a piece that belongs to a player.' }
    if (!board || !boardKindOf(board)) return { error: 'Pick a grid or hex board.' }
    if (!togglesOf(comp).includes(flag)) return { error: 'Pick a yes/no value of the piece.' }
    const far = `piece.owner == at(players, 0) ? 0 : rows(${board.id}) - 1`
    return {
      rules: [{
        id: ctx.id('rules', `${comp.id}Promote`), on: 'moved',
        if: `spaceOf(piece) != null${kindTest(ctx.def, comp, 'piece')} and not piece.${flag} and spaceOf(piece).row == (${far})`,
        do: `piece.${flag} = true;\nlog(piece.owner.name + " promotes a piece.");`,
      }],
    }
  },
}

// ── Play a card ──────────────────────────────────────────────────────────────

export interface PlaySet { piece: string; from: string; onto: string; match: string[]; any: boolean; /** Which card there to match: the first one (the led card) or the last one (the top). */ at: 'first' | 'last'; /** Only required of a player who holds such a card (follow suit). */ ifCan: boolean; wildProp: string; wildIs: string; names: string; endsTurn: boolean }
export function readPlay(s: Settings): PlaySet {
  return { piece: str(s, 'piece'), from: str(s, 'from'), onto: str(s, 'onto'), match: strs(s, 'match'), any: s.any !== 'all', at: s.at === 'first' ? 'first' : 'last', ifCan: bool(s, 'ifCan', false), wildProp: str(s, 'wildProp'), wildIs: str(s, 'wildIs'), names: str(s, 'names'), endsTurn: bool(s, 'endsTurn', true) }
}

/** The settings of the Play block that plays from this hand, so Draw can ask "is anything playable?". */
export function playFor(def: GameDefinition, hand: string): { play: PlaySet; named: string } | null {
  for (const b of validBlocks(def)) if (b.kind === 'verb.play' && b.set.from === hand) return { play: readPlay(b.set), named: b.owns.vars?.[0] ?? '' }
  return null
}

/**
 * "This card may go there", in the engine's own words and with no helper: the place is empty, or the card has the same value as the first (or
 * last) card there in one (or every) chosen column, or it is the always-allowed card, or (only if they can) no card in the hand does. `v` is the
 * name the card goes by in the rule that asks.
 */
export function playTest(def: GameDefinition, p: PlaySet, v: string, named: string): string {
  const comp = compOf(def, p.piece)
  const props = propsOf(comp)
  const match = p.match.filter(k => props.includes(k))
  if (match.length === 0) return 'true'
  const wild = p.wildProp !== '' && props.includes(p.wildProp) && p.wildIs !== ''
  const names = wild && p.names !== '' && props.includes(p.names) ? p.names : ''
  const top = `${p.at}(${p.onto})`
  const same = (c: string) => (k: string): string => `${c}.${k} == ${k === names ? `(${named} == "" ? ${top}.${k} : ${named})` : `${top}.${k}`}`
  const all = (c: string): string => (match.length > 1 && !p.any ? `(${match.map(same(c)).join(' and ')})` : match.map(same(c)).join(' or '))
  return [
    `count(${p.onto}) == 0`,
    ...(wild ? [`str(${v}.${p.wildProp}) == ${text(p.wildIs)}`] : []),
    all(v),
    ...(p.ifCan ? [`not any(me.${p.from}, h => ${all('h')})`] : []),
  ].join(' or ')
}

export const playKind: BlockKind = {
  kind: 'verb.play', group: 'verb', title: 'Play', icon: '\u25B6', tip: 'Put a card from a hand onto a pile',
  start(d) {
    if (mine(d).length === 0 || shared(d).length === 0) return { reason: 'Add a hand and a pile first' }
    const comp = (d.components ?? []).find(c => c.scope !== 'player' && propsOf(c).length > 0) ?? (d.components ?? []).find(c => c.scope !== 'player') ?? (d.components ?? [])[0]
    if (!comp) return { reason: 'Add pieces first' }
    const pile = pickShared(d, comp.zone) ?? shared(d)[0]
    const props = propsOf(comp)
    return { set: { piece: comp.id, from: (mine(d).find(z => /hand/i.test(z.id)) ?? mine(d)[0]).id, onto: pile.id, match: props.slice(0, 2), any: 'any', wildProp: '', wildIs: '', names: '', endsTurn: true } }
  },
  controls(d, s) {
    const p = readPlay(s)
    const comp = compOf(d, p.piece)
    const props = propsOf(comp)
    const q: Question[] = [
      { id: 'piece', label: 'Piece', kind: 'choice', options: opts(d.components ?? []), default: p.piece },
      { id: 'from', label: 'From', kind: 'choice', options: opts(mine(d)), default: p.from },
      { id: 'onto', label: 'Onto', kind: 'choice', options: opts(shared(d)), default: p.onto },
    ]
    if (props.length > 0) {
      q.push({ id: 'match', label: 'Must match', kind: 'multi', options: props.map(k => ({ value: k, label: k })), default: p.match })
      if (p.match.length > 0) q.push({ id: 'at', label: 'of', kind: 'choice', options: [{ value: 'first', label: 'The first card there' }, { value: 'last', label: 'The last card there' }], default: p.at }, yesno('ifCan', 'Only if they can', s, false))
      if (p.match.length > 1) q.push({ id: 'any', label: 'Match', kind: 'choice', options: [{ value: 'any', label: 'Any one' }, { value: 'all', label: 'All' }], default: p.any ? 'any' : 'all' })
      q.push({ id: 'wildProp', label: 'Always allowed', kind: 'choice', options: [{ value: '', label: 'No wild card' }, ...props.map(k => ({ value: k, label: k }))], default: p.wildProp })
      if (p.wildProp !== '') {
        q.push({ id: 'wildIs', label: 'Equal to', kind: 'choice', options: valuesOf(comp, p.wildProp).map(v => ({ value: v, label: v })), default: p.wildIs })
        q.push({ id: 'names', label: 'Player then names a', kind: 'choice', options: [{ value: '', label: 'Nothing' }, ...props.map(k => ({ value: k, label: k }))], default: p.names })
      }
    }
    q.push(yesno('endsTurn', 'Ends turn', s, true))
    return q
  },
  generate(ctx, s) {
    const p = readPlay(s)
    const def = ctx.def
    const comp = compOf(def, p.piece)
    if (!comp) return { error: 'That piece is not here any more.' }
    const from = (def.zones ?? []).find(z => z.id === p.from && z.scope === 'player')
    const onto = (def.zones ?? []).find(z => z.id === p.onto)
    if (!from) return { error: 'Pick a hand.' }
    if (!onto) return { error: 'Pick a pile.' }
    const props = propsOf(comp)
    const match = p.match.filter(k => props.includes(k))
    const wild = p.wildProp !== '' && props.includes(p.wildProp) && p.wildIs !== ''
    const names = wild && p.names !== '' && props.includes(p.names) ? p.names : ''
    const id = comp.id
    const named = names ? ctx.id('vars', `${id}Named`) : ''
    const wildTest = (v: string): string => `str(${v}.${p.wildProp}) == ${text(p.wildIs)}`
    const label = [...new Set([...match, ...props])].slice(0, 2).map(k => `str(card.${k})`).join(' + " " + ') || '"a card"'
    const pass = p.endsTurn ? `\n${PASS_TURN}` : ''
    const msg = match.length > 0 ? `It must match the ${match.join(p.any ? ' or ' : ' and ')} of the ${p.at === 'first' ? 'first' : 'last'} card there${p.ifCan ? ' if you can' : ''}${wild ? `, or be ${p.wildIs}` : ''}.` : 'That card cannot be played.'
    const remember = names ? `${named} = card.${names};\n` : ''
    const playId = ctx.id('actions', `${id}Play`)
    const actions = [{
      id: playId, label: 'Play',
      params: [{ name: 'card', label: 'Card', from: wild && names ? `filter(me.${from.id}, c => not (${wildTest('c')}))` : `me.${from.id}` }],
      input: { drag: { piece: 'card', to: onto.id }, gesture: 'doubleClick' as const },
      require: match.length > 0 ? [{ when: playTest(def, { ...p, onto: onto.id }, 'card', named), message: msg }] : [],
      effect: `move(card, ${onto.id});\n${remember}log(me.name + " plays " + ${label} + ".");${pass}`,
    }]
    const vars = names ? [{ id: named, scope: 'shared' as const, initial: '', type: 'text' as const, label: `${names} to match`, show: false }] : []
    if (wild && names) {
      const wid = ctx.id('actions', `${id}PlayWild`)
      actions.push({
        id: wid, label: `Play ${p.wildIs}`,
        params: [
          { name: 'card', label: 'Card', from: `filter(me.${from.id}, c => ${wildTest('c')})` },
          { name: 'named', label: `New ${names}`, from: `[${valuesOf(comp, names).map(text).join(', ')}]` },
        ],
        input: { drag: { piece: 'card', to: onto.id }, gesture: 'doubleClick' as const },
        require: [],
        effect: `move(card, ${onto.id});\n${named} = named;\nlog(me.name + " plays " + ${label} + " and names " + named + ".");${pass}`,
      })
    }
    return { vars, actions }
  },
}

// ── Draw ─────────────────────────────────────────────────────────────────────

/** Which of the place's pieces a take moves. */
export const WHICH = [{ value: 'top', label: 'the top one' }, { value: 'pick', label: 'one they choose' }, { value: 'all', label: 'all' }]

/** "When empty": the draw stops being a move. */
export const NO_MORE = 'stop'

export const drawKind: BlockKind = {
  kind: 'verb.draw', group: 'verb', title: 'Draw', icon: '\u25BC', tip: 'Take the top piece of a place into a hand', derived: true,
  start(d) {
    if (mine(d).length === 0 || shared(d).length === 0) return { reason: 'Add a hand and a pile first' }
    const stock = (d.components ?? []).find(c => c.scope !== 'player' && shared(d).some(z => z.id === c.zone))?.zone ?? shared(d)[0].id
    const hand = (mine(d).find(z => /hand/i.test(z.id)) ?? mine(d)[0]).id
    // Draw does what its name says; "Only if nothing can be played" and "Shuffle back in" are the designer's to switch on.
    return { set: { from: stock, to: hand, endsTurn: true, onlyStuck: false, refill: '' } }
  },
  controls(d, s) {
    const to = str(s, 'to')
    const q: Question[] = [
      { id: 'from', label: 'From', kind: 'choice', options: opts(shared(d)), default: str(s, 'from') },
      { id: 'to', label: 'Into', kind: 'choice', options: opts(mine(d)), default: to },
    ]
    q.push({ id: 'which', label: 'Which', kind: 'choice', options: WHICH, default: str(s, 'which', 'top') })
    if (str(s, 'which', 'top') === 'top') q.push({ id: 'most', label: 'Up to', kind: 'number', min: 1, max: 99, default: num(s, 'most', 1) })
    if (playFor(d, to)) q.push(yesno('onlyStuck', 'Only if nothing can be played', s, true))
    q.push({ id: 'refill', label: 'When empty', kind: 'choice', options: [{ value: '', label: 'Pass' }, { value: NO_MORE, label: 'They can no longer draw' }, ...shared(d).filter(z => z.id !== str(s, 'from')).map(z => ({ value: z.id, label: `Shuffle ${z.label || z.id} back in` }))], default: str(s, 'refill') })
    q.push(yesno('endsTurn', 'Ends turn', s, true))
    return q
  },
  generate(ctx, s): Output | { error: string } {
    const def = ctx.def
    const from = (def.zones ?? []).find(z => z.id === str(s, 'from') && z.scope === 'shared')
    const to = (def.zones ?? []).find(z => z.id === str(s, 'to') && z.scope === 'player')
    if (!from) return { error: 'Pick a pile to draw from.' }
    if (!to) return { error: 'Pick a hand.' }
    const rid = str(s, 'refill')
    const refill = rid !== '' && rid !== from.id && (def.zones ?? []).some(z => z.id === rid && z.scope === 'shared') ? rid : null
    const ends = bool(s, 'endsTurn', true)
    const play = bool(s, 'onlyStuck', false) ? playFor(def, to.id) : null
    const stuck = play ? playTest(def, play.play, 'c', play.named) : null
    const lines: string[] = []
    // The log names the piece that was moved. More than one at a time: the player chooses how many, never more than the pile holds.
    const plural = spaced((def.components ?? []).find(c => c.zone === from.id)?.id ?? 'cards').toLowerCase()
    // Pieces that are all alike and counted (tokens) are taken, not drawn: the move and its button are named from the piece.
    const tokens = tokensIn(def, from.id)
    const one = plural.replace(/s$/, '')
    const which = str(s, 'which', 'top')
    const most = which === 'top' ? Math.max(1, num(s, 'most', 1)) : 1
    const what = which === 'pick' ? 'card' : which === 'all' ? from.id : null
    const amount = most > 1 ? 'howMany' : '1'
    // The move itself comes first, in the plainest form (a draw from an empty pile takes nothing); the pile is filled again as soon as it runs out.
    const called = str(s, 'name') || (tokens ? `Take ${tokens}` : what ? 'Take' : 'Draw')
    lines.push(`move(${what ?? `take(reverse(${from.id}), ${amount})`}, me.${to.id});\nlog(me.name + ${most > 1 ? `" takes " + str(howMany) + (howMany == 1 ? ${text(` ${one}.`)} : ${text(` ${plural}.`)})` : text(`: ${called}`)});`)
    if (refill) lines.push(`if (count(${from.id}) == 0 and count(${refill}) > 1) {\n  var keep = last(${refill});\n  move(${refill}, ${from.id});\n  move(keep, ${refill});\n  shuffle(${from.id});\n}`)
    if (ends) lines.push(PASS_TURN)
    const need = refill ? `count(${from.id}) > 0 or count(${refill}) > 1` : `count(${from.id}) > 0`
    return {
      actions: [{
        id: ctx.id('actions', 'draw'), label: called, params: (which === 'pick' ? [{ name: 'card', label: 'Card', kind: 'pick', from: from.id }] : most > 1 ? [{ name: 'howMany', label: 'How many', kind: 'number', min: '1', max: `min(${most}, count(${from.id}))` }] : []) as unknown as never[], input: { key: tokens ? 't' : 'd' },
        // When drawing ends the turn it is allowed with nothing to draw (it passes), unless the designer says they can no longer draw.
        require: [
          ...(ends && rid !== NO_MORE ? [] : [{ when: need, message: `${from.label || from.id} is empty.` }]),
          ...(stuck ? [{ when: `not any(me.${to.id}, c => ${stuck})`, message: 'You have a card you can play.' }] : []),
        ],
        effect: lines.join('\n'),
      }],
    }
  },
}

export const VERB_KINDS: BlockKind[] = [moveKind, playKind, drawKind, promoteKind]

export const boardOfSet = (d: GameDefinition, id: string): BoardKind | null => { const b = boardOf(d, id); return b ? boardKindOf(b) : null }
