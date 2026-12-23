// The one move block: a piece goes from a place to a place. A draw, a card played, a worker placed and a pile filled up to a number differ
// only in their settings and in whose the two places are; reach.ts turns those into the move's parts and `generateMove` writes it.
// Plan: docs/ui-plans/one-move-block-plan.md.
import type { ActionDef, BoardDef, BuilderBlock, ComponentSet, GameDefinition, Json, Stmt, ZoneDef } from '../../../../../engine/types'
import { dieSets } from '../../sentence/dice'
import { isToggleValue } from '../../../../../engine/values'
import { singular } from '../../sentence/picks'
import { spaced } from '../../sentence/words'
import { validBlocks } from '../blockRead'
import { PASS_TURN } from '../turn'
import type { BlockKind, GenCtx, Option, Output, Question, Settings } from '../types'
import { ORDER } from '../../total'
import { bool, int, mine, opts, propsOf, shared, str, strs, text, yesno } from './kit'
import { reachPainted, reachPlace, reachTrack } from './reach'

export const MOVE = 'move'
/** "When empty": taking from the place stops being a move. */
export const NO_MORE = 'stop'
/** Which of the place's pieces a move takes. */
export const WHICH = [{ value: 'top', label: 'the top one' }, { value: 'choose', label: 'one they choose' }, { value: 'all', label: 'all' }]

/** When the piece arrives at `to`, its player's (or the game's) `value` changes by `n`; `need` false: even below its smallest. */
export interface Fx { to: string; value: string; n: number; need?: boolean }
/** The numbers a move can change, with the smallest each may be. */
export const numbersOf = (d: GameDefinition): { value: string; label: string; min: number; mine: boolean }[] =>
  (d.vars ?? []).filter(v => !v.compute && v.show !== false && (v.type === undefined || v.type === 'number')).map(v => ({ value: v.id, label: v.label || v.id, min: v.min === undefined ? 0 : Number(v.min), mine: v.scope === 'player' }))

export interface MoveSet {
  /** The kind of piece moved. */ piece: string; from: string; to: string
  /** Other places the player may choose instead of `to`, and what arriving at each does. */
  also: string[]; fx: Fx[]
  which: 'top' | 'choose' | 'all'; many: 'one' | 'upto' | 'fill'; n: number
  /** Which piece may be chosen from a player's place: it matches the `first` or `last` one where it goes, in any (or every) column. */
  match: string[]; at: 'first' | 'last'; any: boolean; ifCan: boolean
  /** The piece that may always go, and the column its player then names. */
  wildProp: string; wildIs: string; names: string
  /** Only if no move out of `to` is possible. */
  onlyStuck: boolean
  /** `from` is empty: '' the turn passes, `NO_MORE`, or a place shuffled back in. */
  empty: string
  endsTurn: boolean
  // Along a track (`to` is one): how far, what happens past the end and on landing, and what the Roll does besides rolling.
  how: 'roll' | 'exact' | 'upto' | 'any'; die: string; rollFirst: boolean; past: 'stop' | 'exact'; land: 'nothing' | 'send' | 'remove' | 'block'; safeLast: boolean; rollAlso: Stmt[]
  // To painted squares of a grid or hex board (`to` is one).
  /** Squares the piece may go to, as (row, column) from the piece with up as -1; on a hex board, the link names. */
  offs: Offset[]; flag: string; flagOffs: Offset[]
  /** Slides along each painted direction, as far as it can go (`range` 0) or at most `range` squares. */
  slide: boolean; range: number; onto: 'empty' | 'foe'; jump: boolean; must: boolean; chain: boolean; taken: string; mirror: boolean
}

export type Cell = [number, number]
export type BoardKind = 'grid' | 'hex'
export type Offset = Cell | string
export const HEX_DIRS = ['nw', 'ne', 'w', 'e', 'sw', 'se']

export const boardKindOf = (b: BoardDef): BoardKind | null => (b.generate?.kind === 'grid' || b.generate?.kind === 'hex' ? b.generate.kind : null)
export const stepBoards = (d: GameDefinition): BoardDef[] => (d.boards ?? []).filter(b => boardKindOf(b) !== null)
/** Yes/no values a piece type carries (`state`): what Promote sets and Move can key a second pattern on. */
export function togglesOf(set: ComponentSet | undefined): string[] {
  return (set?.vars ?? []).filter(isToggleValue).map(v => v.id)
}

const asOffs = (v: Json | undefined): Offset[] => (Array.isArray(v) ? v.flatMap((x): Offset[] => (typeof x === 'string' ? [x] : Array.isArray(x) && x.length === 2 && typeof x[0] === 'number' && typeof x[1] === 'number' ? [[x[0], x[1]] as Cell] : [])) : [])

export const isPlayer = (d: GameDefinition, id: string): boolean => d.zones.some(z => z.id === id && z.scope === 'player')
/** The place in a move's own words: a player's is the mover's. */
export const at = (d: GameDefinition, id: string): string => (isPlayer(d, id) ? `me.${id}` : id)

const oneOf = <T extends string>(v: unknown, list: readonly T[]): T => (list.includes(v as T) ? (v as T) : list[0])
/** The settings, with what does not apply to these two places left out. */
export function readMove(d: GameDefinition, s: Settings): MoveSet {
  const from = str(s, 'from')
  const held = isPlayer(d, from)
  const which = oneOf(s.which, ['top', 'choose', 'all'])
  const many = which === 'top' ? oneOf(s.many, ['one', 'upto', 'fill']) : 'one'
  const matched = held && which === 'choose'
  const to = str(s, 'to')
  const also = strs(s, 'also').filter(x => x !== from && x !== to && d.zones.some(z => z.id === x))
  return {
    also, fx: (Array.isArray(s.fx) ? (s.fx as unknown as Fx[]) : []).filter(f => f.to === to || also.includes(f.to)),
    piece: str(s, 'piece'), from, to, which, many: many === 'upto' && int(s, 'n', 1) < 2 ? 'one' : many, n: Math.max(1, int(s, 'n', 1)),
    match: matched ? strs(s, 'match') : [], at: s.at === 'first' ? 'first' : 'last', any: s.any !== 'all', ifCan: matched && bool(s, 'ifCan', false),
    wildProp: matched ? str(s, 'wildProp') : '', wildIs: str(s, 'wildIs'), names: str(s, 'names'),
    onlyStuck: bool(s, 'onlyStuck', false), empty: held ? '' : str(s, 'empty'), endsTurn: bool(s, 'endsTurn', many !== 'fill'),
    how: oneOf(s.how, ['roll', 'exact', 'upto', 'any']), die: str(s, 'die'), rollFirst: bool(s, 'rollFirst', true), past: oneOf(s.past, ['stop', 'exact']),
    land: oneOf(s.land, ['nothing', 'send', 'remove', 'block']), safeLast: bool(s, 'safeLast', true), rollAlso: Array.isArray(s.rollAlso) ? (s.rollAlso as unknown as Stmt[]) : [],
    offs: asOffs(s.offs), flag: str(s, 'flag'), flagOffs: asOffs(s.flagOffs),
    slide: s.mode === 'slide', range: s.mode === 'slide' && typeof s.range === 'number' && s.range >= 2 ? Math.floor(s.range) : 0, onto: s.onto === 'foe' ? 'foe' : 'empty', jump: bool(s, 'jump', false),
    must: bool(s, 'must', true), chain: bool(s, 'chain', true), taken: str(s, 'taken'), mirror: bool(s, 'mirror', true),
  }
}

export const trackOf = (d: GameDefinition, id: string): BoardDef | undefined => (d.boards ?? []).find(b => b.id === id && b.generate?.kind === 'track')
export const loops = (b: BoardDef | undefined): boolean => b?.generate?.kind === 'track' && b.generate.loop === true
/** Whether "are pieces on the last space safe" is a question here. */
export const canBeHome = (m: MoveSet, loop: boolean): boolean => !loop && (m.land === 'send' || m.land === 'remove')
/** The word for one piece of a kind: "pawn". */
export const pieceName = (id: string): string => singular(spaced(id)).toLowerCase()

/** The one space these pieces start on, when the game puts them all on the same one of this board. */
export const startSpace = (d: GameDefinition, piece: string, board: string): string | undefined => {
  const at = new Set(validBlocks(d).flatMap(x => (x.kind === 'place' && x.set.piece === piece && x.set.board === board && Array.isArray(x.set.at) ? x.set.at.map(String) : [])))
  return at.size === 1 ? [...at][0] : undefined
}

export const movesFrom = (d: GameDefinition, place: string) => validBlocks(d).filter(b => b.kind === MOVE && b.set.from === place && d.zones.some(z => z.id === b.set.to))
/** A card played: from a player's place to a shared one (pieces with nothing written on them, like workers, are not cards). */
export const isPlay = (d: GameDefinition, b: BuilderBlock): boolean => b.kind === MOVE && isPlayer(d, String(b.set.from)) && d.zones.some(z => z.id === b.set.to && z.scope === 'shared') && propsOf(d.components.find(c => c.id === b.set.piece)).length > 0
/** The first move out of a place, with the name of the value it keeps what was called in, so a draw can ask "is anything playable?". */
export function moveOut(d: GameDefinition, place: string): { m: MoveSet; named: string } | null {
  const b = movesFrom(d, place)[0]
  return b ? { m: readMove(d, b.set), named: b.owns.vars?.[0] ?? '' } : null
}

/**
 * "This piece may go there", in the engine's own words and with no helper: the place is empty, or the piece has the same value as the first
 * (or last) one there in one (or every) chosen column, or it is the always-allowed one, or (only if they can) none they hold does. `v` is
 * the name the piece goes by in the rule that asks.
 */
export function matchTest(d: GameDefinition, p: MoveSet, v: string, named: string): string {
  const props = propsOf(d.components.find(c => c.id === p.piece))
  const match = p.match.filter(k => props.includes(k))
  if (match.length === 0) return 'true'
  const wild = p.wildProp !== '' && props.includes(p.wildProp) && p.wildIs !== ''
  const names = wild && p.names !== '' && props.includes(p.names) ? p.names : ''
  const onto = at(d, p.to)
  const top = `${p.at}(${onto})`
  const same = (c: string) => (k: string): string => `${c}.${k} == ${k === names ? `(${named} == "" ? ${top}.${k} : ${named})` : `${top}.${k}`}`
  const all = (c: string): string => (match.length > 1 && !p.any ? `(${match.map(same(c)).join(' and ')})` : match.map(same(c)).join(' or '))
  return [
    `count(${onto}) == 0`,
    ...(wild ? [`str(${v}.${p.wildProp}) == ${text(p.wildIs)}`] : []),
    all(v),
    ...(p.ifCan ? [`not any(${at(d, p.from)}, h => ${all('h')})`] : []),
  ].join(' or ')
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

/** The first shared place made by the designer that nothing starts in and no board is, for a piece played with nowhere said. */
export const spotFor = (d: GameDefinition): string => d.zones.find(z => z.scope === 'shared' && z.id !== 'table' && !d.components.some(c => c.zone === z.id) && !(d.boards ?? []).some(b => b.id === z.id))?.id ?? ''

/** The place each player has that pieces are played from and taken into. */
export const handOf = (d: GameDefinition): string | undefined => (mine(d).find(z => /hand/i.test(z.id)) ?? mine(d)[0])?.id

/** The settings a move starts with: where it goes unless said, and which piece. */
export function seedMove(d: GameDefinition, o: { from?: string; to?: string; piece?: string } = {}): Settings {
  const dice = dieSets(d).map(x => x.id)
  const comps = d.components.filter(c => !dice.includes(c.id))
  const stepped = stepBoards(d).find(b => b.id === o.to)
  if (stepped) {
    const c = comps.find(x => x.id === o.piece) ?? comps.find(x => x.scope === 'player') ?? comps[0]
    const taken = shared(d).find(z => z.id !== c?.zone && z.id !== 'table') ?? shared(d).find(z => z.id !== c?.zone)
    return { piece: c?.id ?? '', from: c?.zone ?? '', to: stepped.id, offs: boardKindOf(stepped) === 'hex' ? ['nw', 'ne'] : [[-1, 0]], flag: '', flagOffs: [], mode: 'step', onto: 'empty', jump: false, must: true, chain: true, taken: taken?.id ?? '', endsTurn: true, mirror: c?.scope === 'player' }
  }
  if (o.to && trackOf(d, o.to)) {
    const c = comps.find(x => x.id === o.piece) ?? comps.find(x => x.zone === o.from) ?? comps.find(x => x.scope === 'player')
    return { piece: c?.id ?? '', from: c?.zone ?? '', to: o.to, which: (c?.count ?? 1) > 1 ? 'choose' : 'top', how: 'roll', die: dice[0] ?? '', rollFirst: true, n: 1, past: 'stop', land: 'nothing', endsTurn: true }
  }
  const stock = comps.find(c => c.scope !== 'player' && shared(d).some(z => z.id === c.zone))?.zone ?? shared(d)[0]?.id ?? ''
  const from = o.from ?? stock
  const held = isPlayer(d, from)
  const piece = (comps.find(c => c.id === o.piece) ?? comps.find(c => c.zone === from) ?? comps.find(c => c.scope !== 'player' && propsOf(c).length > 0) ?? comps.find(c => c.scope !== 'player') ?? comps[0])?.id ?? ''
  const hand = handOf(d) ?? ''
  const z = d.zones.find(x => x.id === from)
  // Pieces lying face up side by side are chosen; a pile is taken from the top.
  const which = held || (z?.visibility === 'public' && z.layout !== 'pile') ? 'choose' : 'top'
  return { piece, from, to: o.to && o.to !== from ? o.to : held ? spotFor(d) : hand, which, many: 'one', n: 1, match: [], any: 'any', at: 'last', ifCan: false, wildProp: '', wildIs: '', names: '', onlyStuck: false, empty: '', endsTurn: true }
}

/** Every place a move can use, a player's said as theirs. */
export function placesOf(d: GameDefinition): { value: string; label: string; zone: ZoneDef }[] {
  const dice = dieSets(d).map(x => x.zone)
  return d.zones.filter(z => z.id !== 'table' && !dice.includes(z.id)).map(z => ({ value: z.id, label: z.scope === 'player' ? `their ${z.label || z.id}` : z.label || z.id, zone: z }))
}

/** The move in one line, as the Rules page and the prompt say it. */
export function trackLine(d: GameDefinition, s: Settings): string {
  const m = readMove(d, s)
  const far = m.how === 'roll' ? 'by the roll' : m.how === 'exact' ? `${m.n} space${m.n === 1 ? '' : 's'}` : m.how === 'upto' ? `up to ${m.n} spaces` : 'to any space'
  const land = { nothing: '', send: ' \u00B7 lands on another\u2019s: sent back', remove: ' \u00B7 lands on another\u2019s: taken out', block: ' \u00B7 not onto another\u2019s' }[m.land]
  const past = m.how === 'any' || loops(trackOf(d, m.to)) ? '' : m.past === 'stop' ? ' \u00B7 stops on the last space' : ' \u00B7 lands exactly'
  const what = m.which === 'choose' ? `a ${pieceName(m.piece)} they choose` : `their ${pieceName(m.piece)}`
  const safe = m.safeLast && canBeHome(m, loops(trackOf(d, m.to))) ? ' \u00B7 safe on the last space' : ''
  return `Move ${what} along ${trackOf(d, m.to)?.label || m.to} ${far}${past}${land}${safe}`
}

function trackQuestions(d: GameDefinition, m: MoveSet): Question[] {
  const loop = loops(trackOf(d, m.to))
  const owned = d.components.find(c => c.id === m.piece)?.scope === 'player'
  const choice = (id: string, label: string, options: [string, string][], def: string): Question => ({ id, label, kind: 'choice', options: options.map(([value, l]) => ({ value, label: l })), default: def })
  const dice = dieSets(d)
  const q: Question[] = [
    choice('which', 'Which', [['choose', 'One of theirs, they choose'], ['top', 'Their only one']], m.which),
    choice('how', 'How far', [['roll', `The roll of ${dice.length > 1 ? 'a die' : 'the die'}`], ['exact', 'Exactly a number'], ['upto', 'Up to a number'], ['any', 'Anywhere']], m.how),
  ]
  if (m.how === 'roll') {
    if (dice.length > 1) q.push(choice('die', 'Die', dice.map(x => [x.id, spaced(x.id)]), m.die))
    q.push({ id: 'rollFirst', label: 'Rolls it first', kind: 'yesno', default: true })
  }
  if (m.how === 'exact' || m.how === 'upto') q.push({ id: 'n', label: 'Spaces', kind: 'number', min: 1, max: 399, default: m.n })
  if (m.how !== 'any' && !loop) q.push(choice('past', 'Past the end', [['stop', 'Stops on the last space'], ['exact', 'Must land exactly']], m.past))
  if (owned) q.push(choice('land', 'Landing on another player\u2019s piece', [['nothing', 'Nothing'], ['send', 'Sends it back to where it started'], ['remove', 'Takes it out of the game'], ['block', 'Not allowed']], m.land))
  if (owned && canBeHome(m, loop)) q.push({ id: 'safeLast', label: 'Pieces on the last space are safe', kind: 'yesno', default: true })
  return q
}

/** The columns a piece can be matched by (suit, rank), the suit first. */
function matchColumns(comp: ComponentSet | undefined): string[] {
  const cols = propsOf(comp).filter(p => p !== ORDER && p !== 'points' && valuesOf(comp, p).length > 1)
  return cols.sort((a, b) => Number(!/suit|colou?r/i.test(a)) - Number(!/suit|colou?r/i.test(b)))
}

/** Which pieces of a hand may be played on `spot`: any, one that follows the first one there in a column, or one that matches the last. */
function matchQuestion(cols: string[], spot: string): Question {
  return {
    id: 'cards', label: 'Which cards may be played?', kind: 'choice', look: 'buttons', default: 'any',
    options: [
      { value: 'any', label: 'Any', set: { match: [], at: 'last', ifCan: false } },
      ...cols.map(c => ({ value: c, label: `Must match the ${c} of the first card in ${spot}, if they can`, set: { match: [c], at: 'first', ifCan: true } })),
      { value: 'last', label: `Must match the ${cols.slice(0, 2).join(' or ')} of the last card in ${spot}`, set: { match: cols.slice(0, 2), at: 'last', ifCan: false } },
    ],
  }
}

/**
 * What is asked about a move, by its card (`card`), by the prompt that makes it (`ask`) and by the prompt that also chooses the two places
 * (`pick`). `s` is the settings as they stand.
 */
export function moveQuestions(d: GameDefinition, s: Settings, when: 'card' | 'ask' | 'pick'): Question[] {
  const m = readMove(d, s)
  const card = when === 'card'
  const held = isPlayer(d, m.from)
  const comp = d.components.find(c => c.id === m.piece)
  const places = placesOf(d)
  const choice = (id: string, label: string, options: Option[], def: string): Question => ({ id, label, kind: 'choice', options, default: def })
  const last: Question[] = card
    ? [yesno('endsTurn', 'Ends turn', m.endsTurn)]
    : [{ id: 'name', label: 'Name', kind: 'text', default: '' }, { ...choice('turn', 'then their turn', [{ value: 'ends', label: 'ends', set: { endsTurn: true } }, { value: 'on', label: 'goes on', set: { endsTurn: false } }], 'ends'), look: 'buttons' }]
  const track = trackOf(d, m.to)
  const targets = [
    ...(held && !card && propsOf(comp).length > 0 ? [{ value: '', label: 'A new shared row' }] : !card && mine(d).length === 0 ? [{ value: '', label: 'their Hand' }] : []),
    ...places.filter(p => p.value !== m.from), ...(card ? opts((d.boards ?? []).filter(b => trackOf(d, b.id))) : []),
  ]
  const to = choice('to', card ? 'To' : 'to', card ? [...targets, ...opts(stepBoards(d))] : targets, m.to)
  // A move between places may offer several, and do something where it arrives.
  const others = places.filter(p => p.value !== m.from && p.value !== m.to)
  const more: Question[] = !d.zones.some(z => z.id === m.to) ? [] : [
    ...(others.length > 0 && (held || when !== 'ask') ? [{ id: 'also', label: 'or', kind: 'multi' as const, options: others, default: m.also }] : []),
    ...(numbersOf(d).length > 0 ? [{ id: 'fx', label: 'When it arrives', kind: 'effects' as const, places: places.filter(p => p.value === m.to || m.also.includes(p.value)), values: numbersOf(d), default: m.fx }] : []),
  ]
  if (track) return [...(card ? [to] : []), ...trackQuestions(d, m), ...last]
  if (card && stepBoards(d).some(b => b.id === m.to)) {
    const owned = comp?.scope === 'player'
    const q: Question[] = [choice('piece', 'Piece', opts(d.components), m.piece), to]
    if (owned) {
      q.push({ id: 'onto', label: 'Onto', kind: 'choice', options: [{ value: 'empty', label: 'Empty' }, { value: 'foe', label: 'Empty or opponent (takes it)' }], default: m.onto })
      if (!m.slide) q.push(choice('capture', 'Capture', [{ value: 'none', label: 'None', set: { jump: false } }, { value: 'jump', label: 'Jump over', set: { jump: true } }], 'none'))
      if (m.onto === 'foe' || (m.jump && !m.slide)) q.push({ id: 'taken', label: 'Taken go to', kind: 'choice', options: opts(shared(d)), default: m.taken })
      if (m.jump && !m.slide) {
        q.push(yesno('must', 'Must', m.must))
        if (m.endsTurn) q.push(yesno('chain', 'Keep going', m.chain))
      }
      q.push(yesno('mirror', 'Flip for seat 2', m.mirror))
    }
    const tg = togglesOf(comp)
    if (tg.length > 0) q.push({ id: 'flag', label: 'Second pattern when', kind: 'choice', options: [{ value: '', label: 'Never' }, ...tg.map(t => ({ value: t, label: t }))], default: m.flag })
    return [...q, ...last]
  }
  const q: Question[] = []
  if (card && held && d.components.length > 1) q.push(choice('piece', 'Piece', opts(d.components), m.piece))
  if (when !== 'ask') q.push(choice('from', card ? 'From' : `Move a ${comp ? pieceName(comp.id) : 'piece'} from`, places, m.from), to)
  else if (held) q.push(to)
  q.push(...more)
  if (!card && held && !m.to) q.push({ id: 'spot', label: 'Name of the new row', kind: 'text', default: 'Played' })
  if (!held) {
    q.push({ ...choice('which', card ? 'Which' : 'Which card', WHICH, m.which), ...(card ? {} : { look: 'buttons' as const }) })
    if (card && m.which === 'top') {
      q.push(choice('many', 'How many', [{ value: 'one', label: 'one' }, { value: 'upto', label: 'up to a number' }, { value: 'fill', label: 'until they have a number' }], str(s, 'many', 'one')))
      if (str(s, 'many', 'one') !== 'one') q.push({ id: 'n', label: 'Number', kind: 'number', min: 1, max: 99, default: m.n })
    }
  }
  if (!card) {
    const cols = held && m.which === 'choose' ? matchColumns(comp) : []
    return [...q, ...last, ...(cols.length > 0 ? [matchQuestion(cols, places.find(p => p.value === m.to)?.label || str(s, 'spot').trim() || 'Played')] : [])]
  }
  const props = propsOf(comp)
  if (held && m.which === 'choose' && props.length > 0) {
    q.push({ id: 'match', label: 'Must match', kind: 'multi', options: props.map(k => ({ value: k, label: k })), default: m.match })
    if (m.match.length > 0) q.push(choice('at', 'of', [{ value: 'first', label: 'The first card there' }, { value: 'last', label: 'The last card there' }], m.at), yesno('ifCan', 'Only if they can', m.ifCan))
    if (m.match.length > 1) q.push(choice('any', 'Match', [{ value: 'any', label: 'Any one' }, { value: 'all', label: 'All' }], m.any ? 'any' : 'all'))
    q.push(choice('wildProp', 'Always allowed', [{ value: '', label: 'No wild card' }, ...props.map(k => ({ value: k, label: k }))], m.wildProp))
    if (m.wildProp !== '') {
      q.push(choice('wildIs', 'Equal to', valuesOf(comp, m.wildProp).map(v => ({ value: v, label: v })), m.wildIs))
      q.push(choice('names', 'Player then names a', [{ value: '', label: 'Nothing' }, ...props.map(k => ({ value: k, label: k }))], m.names))
    }
  }
  if (moveOut(d, m.to)) q.push(yesno('onlyStuck', 'Only if nothing can be played', m.onlyStuck))
  if (!held && m.many !== 'fill') q.push(choice('empty', 'When empty', [{ value: '', label: 'Pass' }, { value: NO_MORE, label: 'They can no longer draw' }, ...shared(d).filter(z => z.id !== m.from).map(z => ({ value: z.id, label: `Shuffle ${z.label || z.id} back in` }))], m.empty))
  return [...q, ...last]
}

export function generateMove(ctx: GenCtx, s: Settings): Output | { error: string } {
  const m = readMove(ctx.def, s)
  const r = trackOf(ctx.def, m.to) ? reachTrack(ctx, m) : stepBoards(ctx.def).some(b => b.id === m.to) ? reachPainted(ctx, m) : reachPlace(ctx, m, str(s, 'name').trim())
  if ('error' in r) return r
  const pass = m.endsTurn ? `\n${PASS_TURN}` : ''
  const main: ActionDef = {
    id: ctx.was ?? ctx.id('actions', r.id), label: r.label, params: r.params, ...(r.input ? { input: r.input } : {}), require: r.require,
    effect: `${r.head}move(${r.what}, ${r.dest});\n${r.then}log(me.name + ${r.log});${r.after}${pass}`,
  }
  return { functions: r.functions, vars: r.vars, actions: r.actions(main, pass) }
}

export const moveKind: BlockKind = {
  kind: MOVE, group: 'verb', title: 'Move', icon: '\u2197', tip: 'A piece goes from a place to a place',
  // What it writes reads other moves (a draw asks whether anything can be played).
  derived: true,
  line: (d, s) => (trackOf(d, str(s, 'to')) ? trackLine(d, s) : null),
  // Asked from a piece or a board it moves on a grid or hex board; else it draws from a pile into a hand.
  start(d, who) {
    if (!who?.piece) return mine(d).length === 0 || shared(d).length === 0 ? { reason: 'Add a hand and a pile first' } : { set: seedMove(d) }
    const board = who.board ?? stepBoards(d)[0]?.id
    return board ? { set: seedMove(d, { to: board, piece: who.piece }) } : { reason: 'Add a grid or hex board first' }
  },
  controls: (d, s) => moveQuestions(d, s, 'card'),
  generate: generateMove,
}
