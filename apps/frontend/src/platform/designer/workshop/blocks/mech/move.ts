// The one move block: a piece goes from a place to a place. A draw, a card played, a worker placed and a pile filled up to a number differ
// only in their settings and in whose the two places are; reach.ts turns those into the move's parts and `generateMove` writes it.
// Plan: docs/ui-plans/one-move-block-plan.md.
import type { ActionDef, ComponentSet, GameDefinition, ZoneDef } from '../../../../../engine/types'
import { dieSets } from '../../sentence/dice'
import { validBlocks } from '../blockRead'
import { PASS_TURN } from '../turn'
import type { BlockKind, GenCtx, Output, Question, Settings } from '../types'
import { bool, int, mine, opts, propsOf, shared, str, strs, text, yesno } from './kit'
import { reachPlace } from './reach'

export const MOVE = 'move'
/** "When empty": taking from the place stops being a move. */
export const NO_MORE = 'stop'
/** Which of the place's pieces a move takes. */
export const WHICH = [{ value: 'top', label: 'the top one' }, { value: 'choose', label: 'one they choose' }, { value: 'all', label: 'all' }]

export interface MoveSet {
  /** The kind of piece moved. */ piece: string; from: string; to: string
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
}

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
  return {
    piece: str(s, 'piece'), from, to: str(s, 'to'), which, many: many === 'upto' && int(s, 'n', 1) < 2 ? 'one' : many, n: Math.max(1, int(s, 'n', 1)),
    match: matched ? strs(s, 'match') : [], at: s.at === 'first' ? 'first' : 'last', any: s.any !== 'all', ifCan: matched && bool(s, 'ifCan', false),
    wildProp: matched ? str(s, 'wildProp') : '', wildIs: str(s, 'wildIs'), names: str(s, 'names'),
    onlyStuck: bool(s, 'onlyStuck', false), empty: held ? '' : str(s, 'empty'), endsTurn: bool(s, 'endsTurn', many !== 'fill'),
  }
}

export const movesFrom = (d: GameDefinition, place: string) => validBlocks(d).filter(b => b.kind === MOVE && b.set.from === place)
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
  const stock = comps.find(c => c.scope !== 'player' && shared(d).some(z => z.id === c.zone))?.zone ?? shared(d)[0]?.id ?? ''
  const from = o.from ?? stock
  const held = isPlayer(d, from)
  const piece = (comps.find(c => c.id === o.piece) ?? comps.find(c => c.zone === from) ?? comps.find(c => c.scope !== 'player' && propsOf(c).length > 0) ?? comps.find(c => c.scope !== 'player') ?? comps[0])?.id ?? ''
  const hand = handOf(d) ?? ''
  const z = d.zones.find(x => x.id === from)
  // Pieces lying face up side by side are chosen; a pile is taken from the top.
  const which = held || (z?.visibility === 'public' && z.layout !== 'pile') ? 'choose' : 'top'
  return { piece, from, to: o.to ?? (held ? spotFor(d) : hand), which, many: 'one', n: 1, match: [], any: 'any', at: 'last', ifCan: false, wildProp: '', wildIs: '', names: '', onlyStuck: false, empty: '', endsTurn: true }
}

/** Every place a move can use, a player's said as theirs. */
export function placesOf(d: GameDefinition): { value: string; label: string; zone: ZoneDef }[] {
  const dice = dieSets(d).map(x => x.zone)
  return d.zones.filter(z => z.id !== 'table' && !dice.includes(z.id)).map(z => ({ value: z.id, label: z.scope === 'player' ? `their ${z.label || z.id}` : z.label || z.id, zone: z }))
}

export function moveControls(d: GameDefinition, s: Settings): Question[] {
  const m = readMove(d, s)
  const held = isPlayer(d, m.from)
  const comp = d.components.find(c => c.id === m.piece)
  const props = propsOf(comp)
  const places = placesOf(d)
  const choice = (id: string, label: string, options: { value: string; label: string }[], def: string): Question => ({ id, label, kind: 'choice', options, default: def })
  const q: Question[] = []
  if (held && d.components.length > 1) q.push(choice('piece', 'Piece', opts(d.components), m.piece))
  q.push(choice('from', 'From', places, m.from), choice('to', 'To', places.filter(p => p.value !== m.from), m.to))
  if (!held) {
    q.push(choice('which', 'Which', WHICH, m.which))
    if (m.which === 'top') {
      q.push(choice('many', 'How many', [{ value: 'one', label: 'one' }, { value: 'upto', label: 'up to a number' }, { value: 'fill', label: 'until they have a number' }], str(s, 'many', 'one')))
      if (str(s, 'many', 'one') !== 'one') q.push({ id: 'n', label: 'Number', kind: 'number', min: 1, max: 99, default: m.n })
    }
  } else if (m.which === 'choose' && props.length > 0) {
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
  q.push(yesno('endsTurn', 'Ends turn', m.endsTurn))
  return q
}

export function generateMove(ctx: GenCtx, s: Settings): Output | { error: string } {
  const m = readMove(ctx.def, s)
  const r = reachPlace(ctx, m, str(s, 'name').trim())
  if ('error' in r) return r
  const pass = m.endsTurn ? `\n${PASS_TURN}` : ''
  const main: ActionDef = {
    id: ctx.id('actions', r.id), label: r.label, params: r.params, ...(r.input ? { input: r.input } : {}), require: r.require,
    effect: `move(${r.what}, ${r.dest});\n${r.then}log(me.name + ${r.log});${r.after}${pass}`,
  }
  return { vars: r.vars, actions: [main, ...r.more(pass)] }
}

export const moveKind: BlockKind = {
  kind: MOVE, group: 'verb', title: 'Move', icon: '\u2197', tip: 'A piece goes from a place to a place',
  // What it writes reads other moves (a draw asks whether anything can be played).
  derived: true,
  start: d => (mine(d).length === 0 || shared(d).length === 0 ? { reason: 'Add a hand and a pile first' } : { set: seedMove(d) }),
  controls: moveControls,
  generate: generateMove,
}
