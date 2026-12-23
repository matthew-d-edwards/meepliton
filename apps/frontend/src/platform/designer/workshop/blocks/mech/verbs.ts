// "Can do" verbs: the move on a board (a move between places is move.ts) and Promote. Each one is a block that writes whole actions, functions, values and rules.
// Plan: docs/ui-plans/workshop-make-by-doing.md, 3.1 to 3.3. The generated text reads like the example games (checkers, crazy-eights).
import type { BoardDef, ComponentSet, GameDefinition, Json } from '../../../../../engine/types'
import { isToggleValue } from '../../../../../engine/values'
import type { Question } from '../types'
import type { BlockKind, GenCtx, Output, Settings } from '../types'
import { PASS_TURN } from '../turn'
import { bool, opts, shared, str, tellingProp, text, yesno } from './kit'
import { moveKind } from './move'
import { generateTrack, trackControls, trackLine, trackOf } from './trackMove'

// ── What the definition has ──────────────────────────────────────────────────

export type Cell = [number, number]
export type BoardKind = 'grid' | 'hex'
export const HEX_DIRS = ['nw', 'ne', 'w', 'e', 'sw', 'se']

export const boardKindOf = (b: BoardDef): BoardKind | null => (b.generate?.kind === 'grid' || b.generate?.kind === 'hex' ? b.generate.kind : null)
export const stepBoards = (d: GameDefinition): BoardDef[] => (d.boards ?? []).filter(b => boardKindOf(b) !== null)
/** The first shared place that is not the built-in table and not `not`, so a default lands on something the designer made. */
const pickShared = (d: GameDefinition, not: string): string => shared(d).find(z => z.id !== not && z.id !== 'table')?.id ?? shared(d).find(z => z.id !== not)?.id ?? ''

/** Yes/no values a piece type carries (`state`): what Promote sets and Move can key a second pattern on. */
export function togglesOf(set: ComponentSet | undefined): string[] {
  return (set?.vars ?? []).filter(isToggleValue).map(v => v.id)
}

/** The test for this kind among what is on a board, when there are others. */
function kindTest(def: GameDefinition, comp: ComponentSet, v: string): string {
  const k = (def.components ?? []).length < 2 ? undefined : tellingProp(def, comp)
  return k ? ` and ${v}.${k[0]} == ${JSON.stringify(k[1])}` : ''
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

export const paintKind: BlockKind = {
  kind: 'verb.move', group: 'verb', title: 'Move', icon: '\u2197', tip: 'Paint where a piece may go', derived: true,
  line: (d, s) => (trackOf(d, str(s, 'board')) ? trackLine(d, s) : null),
  // A move along a track is asked first (OfferPrompt), so the tile's own starting point is a grid or hex board.
  start(d) {
    const board = stepBoards(d)[0] ?? (d.boards ?? []).find(b => b.generate?.kind === 'track')
    if (!board) return { reason: 'Add a board first' }
    const comp = (d.components ?? []).find(c => c.scope === 'player') ?? (d.components ?? [])[0]
    if (!comp) return { reason: 'Add a piece first' }
    const hex = boardKindOf(board) === 'hex'
    return { set: { piece: comp.id, board: board.id, offs: hex ? ['nw', 'ne'] : [[-1, 0]], flag: '', flagOffs: [], mode: 'step', onto: 'empty', capture: 'none', must: true, chain: true, taken: pickShared(d, comp.zone), endsTurn: true, mirror: comp.scope === 'player' } }
  },
  controls(d, s) {
    if (trackOf(d, str(s, 'board'))) return [...trackControls(d, s), yesno('endsTurn', 'Ends turn', bool(s, 'endsTurn', true))]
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
        q.push(yesno('must', 'Must', bool(s, 'must', true)))
        if (m.endsTurn) q.push(yesno('chain', 'Keep going', bool(s, 'chain', true)))
      }
      q.push(yesno('mirror', 'Flip for seat 2', bool(s, 'mirror', true)))
    }
    const tg = togglesOf(comp)
    if (tg.length > 0) q.push({ id: 'flag', label: 'Second pattern when', kind: 'choice', options: [{ value: '', label: 'Never' }, ...tg.map(t => ({ value: t, label: t }))], default: m.flag })
    q.push(yesno('endsTurn', 'Ends turn', bool(s, 'endsTurn', true)))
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

export const VERB_KINDS: BlockKind[] = [paintKind, moveKind, promoteKind]

export const boardOfSet = (d: GameDefinition, id: string): BoardKind | null => { const b = boardOf(d, id); return b ? boardKindOf(b) : null }
