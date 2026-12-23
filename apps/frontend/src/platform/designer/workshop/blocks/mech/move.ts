// The one move block: a piece goes from a place to a place. A draw, a card played, a worker placed and a pile filled up to a number differ
// only in their settings and in whose the two places are; reach.ts turns those into the move's parts and `generateMove` writes it.
// Plan: docs/ui-plans/one-move-block-plan.md.
import type { ActionDef, BoardDef, BuilderBlock, ComponentSet, GameDefinition, Json, Stmt, ZoneDef } from '../../../../../engine/types'
import { dieSets } from '../../sentence/dice'
import { isToggleValue } from '../../../../../engine/values'
import { singular } from '../../sentence/picks'
import { spaced } from '../../sentence/words'
import { validBlocks } from '../blockRead'
import type { BlockKind, GenCtx, Option, Output, Question, Settings } from '../types'
import { ORDER } from '../../total'
import { Fx, Turn, effectsQuestion, fxOfSettings, turnLine, turnOf, turnQuestion } from './effects'
import { bool, int, mine, opts, propsOf, shared, str, strs, text, yesno } from './kit'
import { reachPainted, reachPlace, reachTrack } from './reach'

export const MOVE = 'move'
/** "When empty": taking from the place stops being a move. */
export const NO_MORE = 'stop'
/** Which of the place's pieces a move takes. */
export const WHICH = [{ value: 'top', label: 'the top one' }, { value: 'choose', label: 'one they choose' }, { value: 'all', label: 'all' }]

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
  turn: Turn
  // Along a track (`to` is one): how far, what happens past the end and on landing, and what the Roll does besides rolling.
  how: 'roll' | 'exact' | 'upto' | 'any'; die: string; rollFirst: boolean; past: 'stop' | 'exact'; land: 'nothing' | 'send' | 'remove' | 'block'; safeLast: boolean; rollAlso: Stmt[]; rollFx: Fx[]
  // To painted squares of a grid or hex board (`to` is one).
  /** Squares the piece may go to, as (row, column) from the piece with up as -1; on a hex board, the link names. */
  offs: Offset[]; flag: string; flagOffs: Offset[]
  /** Slides along each painted direction, as far as it can go (`range` 0) or at most `range` squares. */
  slide: boolean; range: number; onto: 'empty' | 'foe'; jump: boolean; must: boolean; chain: boolean; taken: string; mirror: boolean
  // From a place onto a space of a grid or hex board: which spaces, and whether only empty ones.
  where: keyof typeof WHERE; one: boolean
}

const WHERE = { any: 'any empty space', own: 'next to one of their own', near: 'next to any piece' }
export const whereWords = (where: keyof typeof WHERE, one: boolean): string => (where === 'any' && !one ? 'any space' : WHERE[where])

export type Cell = [number, number]
export type BoardKind = 'grid' | 'hex'
export type Offset = Cell | string
export const HEX_DIRS = ['nw', 'ne', 'w', 'e', 'sw', 'se']

export const boardKindOf = (b: BoardDef): BoardKind | null => (b.generate?.kind === 'grid' || b.generate?.kind === 'hex' ? b.generate.kind : null)
export const stepBoards = (d: GameDefinition): BoardDef[] => (d.boards ?? []).filter(b => boardKindOf(b) !== null)
/** The grid or hex board a move puts pieces onto from a place; a move with painted squares (`offs`) moves pieces already on the board. */
export const spotsOf = (d: GameDefinition, s: Settings): BoardDef | undefined => (Array.isArray(s.offs) ? undefined : stepBoards(d).find(b => b.id === s.to))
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
  const to = str(s, 'to')
  const spots = !!spotsOf(d, s)
  // What a player holds is theirs to choose from (only along a track may it be their only piece).
  const which = held && !trackOf(d, to) ? 'choose' : oneOf(s.which, ['top', 'choose', 'all'])
  const many = which === 'top' && !spots ? oneOf(s.many, ['one', 'upto', 'fill']) : 'one'
  const matched = held && which === 'choose' && !spots
  const also = spots ? [] : strs(s, 'also').filter(x => x !== from && x !== to && d.zones.some(z => z.id === x))
  return {
    where: oneOf(s.where, ['any', 'own', 'near']), one: bool(s, 'one', true),
    also, fx: fxOfSettings(s).filter(f => f.at === to || also.includes(f.at ?? '')),
    piece: str(s, 'piece'), from, to, which, many: many === 'upto' && int(s, 'n', 1) < 2 ? 'one' : many, n: Math.max(1, int(s, 'n', 1)),
    match: matched ? strs(s, 'match') : [], at: s.at === 'first' ? 'first' : 'last', any: s.any !== 'all', ifCan: matched && bool(s, 'ifCan', false),
    wildProp: matched ? str(s, 'wildProp') : '', wildIs: str(s, 'wildIs'), names: str(s, 'names'),
    onlyStuck: bool(s, 'onlyStuck', false), empty: held ? '' : str(s, 'empty'), turn: turnOf(s, many === 'fill' ? 'on' : 'ends'),
    how: oneOf(s.how, ['roll', 'exact', 'upto', 'any']), die: str(s, 'die'), rollFirst: bool(s, 'rollFirst', true), past: oneOf(s.past, ['stop', 'exact']),
    land: oneOf(s.land, ['nothing', 'send', 'remove', 'block']), safeLast: bool(s, 'safeLast', true), rollAlso: Array.isArray(s.rollAlso) ? (s.rollAlso as unknown as Stmt[]) : [], rollFx: Array.isArray(s.rollFx) ? (s.rollFx as unknown as Fx[]) : [],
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
  // With nowhere to take the pieces from said, the move is of pieces on the board already.
  const stepped = stepBoards(d).find(b => b.id === o.to)
  if (stepped && !d.zones.some(z => z.id === o.from)) {
    const c = comps.find(x => x.id === o.piece) ?? comps.find(x => x.scope === 'player') ?? comps[0]
    const taken = shared(d).find(z => z.id !== c?.zone && z.id !== 'table') ?? shared(d).find(z => z.id !== c?.zone)
    return { piece: c?.id ?? '', from: c?.zone ?? '', to: stepped.id, offs: boardKindOf(stepped) === 'hex' ? ['nw', 'ne'] : [[-1, 0]], flag: '', flagOffs: [], mode: 'step', onto: 'empty', jump: false, must: true, chain: true, taken: taken?.id ?? '', turn: 'ends', mirror: c?.scope === 'player' }
  }
  if (o.to && trackOf(d, o.to)) {
    const c = comps.find(x => x.id === o.piece) ?? comps.find(x => x.zone === o.from) ?? comps.find(x => x.scope === 'player')
    return { piece: c?.id ?? '', from: c?.zone ?? '', to: o.to, which: (c?.count ?? 1) > 1 ? 'choose' : 'top', how: 'roll', die: dice[0] ?? '', rollFirst: true, n: 1, past: 'stop', land: 'nothing', turn: 'ends' }
  }
  const stock = comps.find(c => c.scope !== 'player' && shared(d).some(z => z.id === c.zone))?.zone ?? shared(d)[0]?.id ?? ''
  const from = o.from ?? stock
  const held = isPlayer(d, from)
  const piece = (comps.find(c => c.id === o.piece) ?? comps.find(c => c.zone === from) ?? comps.find(c => c.scope !== 'player' && propsOf(c).length > 0) ?? comps.find(c => c.scope !== 'player') ?? comps[0])?.id ?? ''
  const hand = handOf(d) ?? ''
  const z = d.zones.find(x => x.id === from)
  // Pieces lying face up side by side are chosen; a pile is taken from the top.
  const which = held || (z?.visibility === 'public' && z.layout !== 'pile') ? 'choose' : 'top'
  // Pieces with nothing written on them go onto a board when there is no shared place for them.
  const spot = spotFor(d) || (propsOf(comps.find(c => c.id === piece)).length === 0 ? stepBoards(d)[0]?.id ?? '' : '')
  return { piece, from, to: o.to && o.to !== from ? o.to : held ? spot : hand, which, many: 'one', n: 1, match: [], any: 'any', at: 'last', ifCan: false, wildProp: '', wildIs: '', names: '', onlyStuck: false, empty: '', turn: 'ends' }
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
    const die = dice.find(x => x.id === m.die) ?? dice[0]
    const rolled = m.rollFirst && die ? effectsQuestion(d, 'When rolled', m.rollFx, [{ value: '', label: '' }], die) : null
    if (rolled) q.push({ ...rolled, id: 'rollFx' })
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
  const spots = spotsOf(d, s)
  const then = turnQuestion(card ? 'Then their turn' : 'then their turn', m.turn)
  const last: Question[] = card ? [then] : [{ id: 'name', label: 'Name', kind: 'text', default: '' }, then]
  const track = trackOf(d, m.to)
  const targets = [
    ...(held && !card && propsOf(comp).length > 0 ? [{ value: '', label: 'A new shared row' }] : !card && mine(d).length === 0 ? [{ value: '', label: 'their Hand' }] : []),
    ...places.filter(p => p.value !== m.from), ...opts((d.boards ?? []).filter(b => trackOf(d, b.id) || boardKindOf(b))),
  ]
  const to = choice('to', card ? 'To' : 'to', targets, m.to)
  // A move between places may offer several, and do something where it arrives.
  const others = places.filter(p => p.value !== m.from && p.value !== m.to)
  const onBoard = !spots && (d.boards ?? []).some(b => b.id === m.to)
  const rows = effectsQuestion(d, 'When it arrives', m.fx, spots ? opts([spots]) : onBoard ? [{ value: m.to, label: '' }] : places.filter(p => p.value === m.to || m.also.includes(p.value)))
  const arrives = rows && (onBoard ? { ...rows, noNeed: true } : rows)
  const on: Question[] = spots ? [
    choice('where', 'on', (Object.keys(WHERE) as (keyof typeof WHERE)[]).map(value => ({ value, label: whereWords(value, m.one) })), m.where),
    yesno('one', 'Only one piece per space', m.one),
  ] : []
  const more: Question[] = !d.zones.some(z => z.id === m.to) && !spots ? [] : [
    ...on,
    ...(others.length > 0 && !spots && (held || when !== 'ask') ? [{ id: 'also', label: 'or to', kind: 'multi' as const, options: others, default: m.also }] : []),
    ...(arrives ? [arrives] : []),
  ]
  // What the die's faces do comes with its button when the move is made, and is changed on the card.
  if (track) {
    // Reaching the last space may end the game: asked while the move is made, where the game has no such end yet.
    const open = !card && comp?.scope === 'player' && !loops(track) && !validBlocks(d).some(b => b.kind === 'end.all' && b.set.place === m.to)
    const ends: Question[] = open ? [{ id: 'ends', label: 'Reaching the last space', kind: 'choice', look: 'buttons', options: [{ value: '', label: 'Nothing more' }, { value: 'yes', label: 'Ends the game' }], default: '' }] : []
    return [...(when !== 'ask' ? [to] : []), ...trackQuestions(d, m), ...(arrives ? [arrives] : []), ...ends, ...last]
  }
  if (card && !spots && stepBoards(d).some(b => b.id === m.to)) {
    const owned = comp?.scope === 'player'
    const q: Question[] = [choice('piece', 'Piece', opts(d.components), m.piece), to]
    if (owned) {
      q.push({ id: 'onto', label: 'Onto', kind: 'choice', options: [{ value: 'empty', label: 'Empty' }, { value: 'foe', label: 'Empty or opponent (takes it)' }], default: m.onto })
      if (!m.slide) q.push(choice('capture', 'Capture', [{ value: 'none', label: 'None', set: { jump: false } }, { value: 'jump', label: 'Jump over', set: { jump: true } }], 'none'))
      if (m.onto === 'foe' || (m.jump && !m.slide)) q.push({ id: 'taken', label: 'Taken go to', kind: 'choice', options: opts(shared(d)), default: m.taken })
      if (m.jump && !m.slide) {
        q.push(yesno('must', 'Must jump if they can', m.must))
        if (m.turn !== 'on') q.push(yesno('chain', 'Keep jumping', m.chain))
      }
      q.push(yesno('mirror', 'Player 2 moves the other way', m.mirror))
    }
    const tg = togglesOf(comp)
    if (tg.length > 0) q.push({ id: 'flag', label: 'Second pattern when', kind: 'choice', options: [{ value: '', label: 'Never' }, ...tg.map(t => ({ value: t, label: t }))], default: m.flag })
    return [...q, ...(arrives ? [arrives] : []), ...last]
  }
  const q: Question[] = []
  if (card && held && d.components.length > 1) q.push(choice('piece', 'Piece', opts(d.components), m.piece))
  if (when !== 'ask') q.push(choice('from', card ? 'From' : `Move a ${comp ? pieceName(comp.id) : 'piece'} from`, places, m.from), to)
  else if (held) q.push(to)
  q.push(...more)
  if (!card && held && !m.to) q.push({ id: 'spot', label: 'Name of the new row', kind: 'text', default: 'Played' })
  if (!held) {
    q.push({ ...choice('which', card ? 'Which' : 'Which card', spots ? WHICH.slice(0, 2) : WHICH, m.which), ...(card ? {} : { look: 'buttons' as const }) })
    if (card && m.which === 'top' && !spots) {
      q.push(choice('many', 'How many', [{ value: 'one', label: 'one' }, { value: 'upto', label: 'up to a number' }, { value: 'fill', label: 'until they have a number' }], str(s, 'many', 'one')))
      if (str(s, 'many', 'one') !== 'one') q.push({ id: 'n', label: 'Number', kind: 'number', min: 1, max: 99, default: m.n })
    }
  }
  if (!card) {
    const cols = held && m.which === 'choose' && !spots ? matchColumns(comp) : []
    return [...q, ...last, ...(cols.length > 0 ? [matchQuestion(cols, places.find(p => p.value === m.to)?.label || str(s, 'spot').trim() || 'Played')] : [])]
  }
  const props = propsOf(comp)
  if (held && !spots && m.which === 'choose' && props.length > 0) {
    q.push({ id: 'match', label: 'Must match', kind: 'multi', options: props.map(k => ({ value: k, label: k })), default: m.match })
    if (m.match.length > 0) q.push(choice('at', 'Compare with', [{ value: 'first', label: 'The first card there' }, { value: 'last', label: 'The last card there' }], m.at), yesno('ifCan', 'Only if they can', m.ifCan))
    if (m.match.length > 1) q.push(choice('any', 'Match', [{ value: 'any', label: 'Any one' }, { value: 'all', label: 'All' }], m.any ? 'any' : 'all'))
    q.push(choice('wildProp', 'Always allowed', [{ value: '', label: 'No wild card' }, ...props.map(k => ({ value: k, label: k }))], m.wildProp))
    if (m.wildProp !== '') {
      q.push(choice('wildIs', 'Equal to', valuesOf(comp, m.wildProp).map(v => ({ value: v, label: v })), m.wildIs))
      q.push(choice('names', 'Player then names a', [{ value: '', label: 'Nothing' }, ...props.map(k => ({ value: k, label: k }))], m.names))
    }
  }
  if (movesFrom(d, m.to).length > 0) q.push(yesno('onlyStuck', 'Only if nothing can be played', m.onlyStuck))
  if (!held && m.many !== 'fill') q.push(choice('empty', 'When empty', [{ value: '', label: 'Pass' }, { value: NO_MORE, label: 'They can no longer draw' }, ...shared(d).filter(z => z.id !== m.from).map(z => ({ value: z.id, label: `Shuffle ${z.label || z.id} back in` }))], m.empty))
  return [...q, ...last]
}

export function generateMove(ctx: GenCtx, s: Settings): Output | { error: string } {
  const m = readMove(ctx.def, s)
  const r = trackOf(ctx.def, m.to) ? reachTrack(ctx, m) : !spotsOf(ctx.def, s) && stepBoards(ctx.def).some(b => b.id === m.to) ? reachPainted(ctx, m) : reachPlace(ctx, m, str(s, 'name').trim())
  if ('error' in r) return r
  const pass = m.turn === 'on' ? '' : `\n${turnLine(m.turn)}`
  const effect = (then: string, log: string): string => `${r.head}move(${r.what}, ${r.dest});\n${then}log(me.name + ${log});${r.after}${pass}`
  const main: ActionDef = { id: ctx.was ?? ctx.id('actions', r.id), label: r.label, params: r.params, ...(r.input ? { input: r.input } : {}), require: r.require, effect: effect(r.then, r.log) }
  return { functions: r.functions, vars: r.vars, actions: r.actions(main, effect) }
}

export const moveKind: BlockKind = {
  kind: MOVE, group: 'verb', title: 'Move', icon: '\u2197', tip: 'A piece goes from a place to a place',
  // What it writes reads other moves (a draw asks whether anything can be played).
  derived: true,
  line: (d, s) => (trackOf(d, str(s, 'to')) ? trackLine(d, s) : null),
  // Asked from a piece or a board it moves pieces that are on a grid or hex board; else it draws from a pile into a hand.
  start(d, who) {
    if (!who?.piece) return mine(d).length === 0 || shared(d).length === 0 ? { reason: 'Add a hand and a pile first' } : { set: seedMove(d) }
    const boards = stepBoards(d).filter(b => !who.board || b.id === who.board)
    if (boards.length === 0) return { reason: 'Add a grid or hex board first' }
    // Pieces get onto a board by the set-up or by a move from a place.
    const on = boards.find(b => validBlocks(d).some(x => x.set.piece === who.piece && (x.kind === 'place' ? x.set.board === b.id : x.kind === MOVE && x.set.to === b.id)))
    return on ? { set: seedMove(d, { to: on.id, piece: who.piece }) } : { reason: 'Put a piece on the board first' }
  },
  controls: (d, s) => moveQuestions(d, s, 'card'),
  generate: generateMove,
}
