// Move on a track (a kind of the Move block): choose a piece and move it along by a roll or a number. It is asked by the same question as a
// card played from a hand (OfferPrompt), and the block's card shows the same answers again.
import type { BoardDef, ComponentSet, Expr, GameDefinition, Stmt } from '../../../../../engine/types'
import type { Question } from '../types'
import { assign, bin, call, cmd, get, lambda, lit, ref } from '../../sentence/ast'
import { dieSets, rollOf, rollStep, rollText } from '../../sentence/dice'
import { singular } from '../../sentence/picks'
import { spaced } from '../../sentence/words'
import type { GenCtx, Output, Settings } from '../types'
import { PASS_TURN, passStep } from '../turn'

export interface TrackSet { piece: string; board: string; which: 'choose' | 'only'; how: 'roll' | 'exact' | 'upto' | 'any'; die: string; rollFirst: boolean; n: number; past: 'stop' | 'exact'; land: 'nothing' | 'send' | 'remove' | 'block'; endsTurn: boolean; safeLast: boolean; rollAlso: Stmt[] }

const oneOf = <T extends string>(v: unknown, list: readonly T[]): T => (list.includes(v as T) ? (v as T) : list[0])
export function readTrack(s: Settings): TrackSet {
  return {
    piece: String(s.piece ?? ''), board: String(s.board ?? ''), which: oneOf(s.which, ['choose', 'only']), how: oneOf(s.how, ['roll', 'exact', 'upto', 'any']), die: String(s.die ?? ''),
    rollFirst: s.rollFirst !== false, n: Math.max(1, Math.trunc(Number(s.n)) || 1), past: oneOf(s.past, ['stop', 'exact']), land: oneOf(s.land, ['nothing', 'send', 'remove', 'block']), endsTurn: s.endsTurn !== false,
    safeLast: s.safeLast !== false, rollAlso: Array.isArray(s.rollAlso) ? (s.rollAlso as unknown as Stmt[]) : [],
  }
}

export const trackOf = (d: GameDefinition, id: string): BoardDef | undefined => (d.boards ?? []).find(b => b.id === id && b.generate?.kind === 'track')
const loops = (b: BoardDef | undefined): boolean => b?.generate?.kind === 'track' && b.generate.loop === true
/** Whether "are pieces on the last space safe" is a question here. */
const canBeHome = (m: TrackSet, loop: boolean): boolean => !loop && (m.land === 'send' || m.land === 'remove')
/** The word for one piece of a kind: "pawn". */
export const pieceName = (id: string): string => singular(spaced(id)).toLowerCase()

export const trackDefaults = (d: GameDefinition, piece: string, board: string): Settings => ({
  piece, board, which: (d.components.find(c => c.id === piece)?.count ?? 1) > 1 ? 'choose' : 'only', how: 'roll', die: dieSets(d)[0]?.id ?? '', rollFirst: true, n: 1, past: 'stop', land: 'nothing', endsTurn: true,
})

export function trackControls(d: GameDefinition, s: Settings): Question[] {
  const m = readTrack(s)
  const loop = loops(trackOf(d, m.board))
  const owned = d.components.find(c => c.id === m.piece)?.scope === 'player'
  const choice = (id: string, label: string, options: [string, string][], def: string): Question => ({ id, label, kind: 'choice', options: options.map(([value, l]) => ({ value, label: l })), default: def })
  const dice = dieSets(d)
  const q: Question[] = [
    choice('which', 'Which', [['choose', 'One of theirs, they choose'], ['only', 'Their only one']], m.which),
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

/** The one space these pieces start on, when the game puts them all on the same one of this board. */
export const startSpace = (d: GameDefinition, piece: string, board: string): string | undefined => {
  const at = new Set((d.builder?.blocks ?? []).flatMap(x => (x.kind === 'place' && x.set.piece === piece && x.set.board === board && Array.isArray(x.set.at) ? x.set.at.map(String) : [])))
  return at.size === 1 ? [...at][0] : undefined
}

/** The move in one line, as the Rules page and the prompt say it. */
export function trackLine(d: GameDefinition, s: Settings): string {
  const m = readTrack(s)
  const far = m.how === 'roll' ? 'by the roll' : m.how === 'exact' ? `${m.n} space${m.n === 1 ? '' : 's'}` : m.how === 'upto' ? `up to ${m.n} spaces` : 'to any space'
  const land = { nothing: '', send: ' \u00B7 lands on another\u2019s: sent back', remove: ' \u00B7 lands on another\u2019s: taken out', block: ' \u00B7 not onto another\u2019s' }[m.land]
  const past = m.how === 'any' || loops(trackOf(d, m.board)) ? '' : m.past === 'stop' ? ' \u00B7 stops on the last space' : ' \u00B7 lands exactly'
  const what = m.which === 'choose' ? `a ${pieceName(m.piece)} they choose` : `their ${pieceName(m.piece)}`
  const safe = m.safeLast && canBeHome(m, loops(trackOf(d, m.board))) ? ' \u00B7 safe on the last space' : ''
  return `Move ${what} along ${trackOf(d, m.board)?.label || m.board} ${far}${past}${land}${safe}`
}

export function generateTrack(ctx: GenCtx, s: Settings): Output | { error: string } {
  const m = readTrack(s)
  const def = ctx.def
  const comp: ComponentSet | undefined = def.components.find(c => c.id === m.piece)
  const board = trackOf(def, m.board)
  if (!comp) return { error: 'That piece is not here any more.' }
  if (!board) return { error: 'Pick a track.' }
  const die = dieSets(def).find(d => d.id === m.die) ?? dieSets(def)[0]
  if (m.how === 'roll' && !die) return { error: 'Add a die first.' }
  const owned = comp.scope === 'player'
  const inHand = def.zones.some(z => z.id === comp.zone && z.scope === 'player')
  const start = startSpace(def, comp.id, board.id)
  const home = (owner: string): string => (start !== undefined ? `space(${board.id}, ${JSON.stringify(start)})` : inHand ? `${owner}.${comp.zone}` : comp.zone)
  // With another kind of piece on the same board, a fixed value tells this one apart.
  const kind = Object.entries(comp.props ?? {}).find(([k, v]) => def.components.every(o => o === comp || o.props?.[k] !== v))
  const isKind = def.components.filter(c => !dieSets(def).some(d => d.id === c.id)).length > 1 && kind ? ` and x.${kind[0]} == ${JSON.stringify(kind[1])}` : ''
  const b = board.id
  const word = pieceName(comp.id)
  const f = (n: string): string => ctx.id('functions', `${comp.id}${n}`)
  const [mine, at, to, can, list] = [f('Mine'), f('At'), f('To'), f('CanMove'), f('Targets')]
  const loop = loops(board)
  const picks = m.how === 'upto' || m.how === 'any'
  const n = m.how === 'roll' ? rollText(die) : String(m.n)
  const space = (i: string): string => `space(${b}, str(${i}))`
  const last = `count(spaces(${b})) - 1`
  const block = owned && m.land === 'block' ? (sp: string): string => `not any(${sp}, x => x.owner != c.owner)` : null
  const functions = [
    { id: mine, params: ['pl'], body: `flatten([${inHand ? `pl.${comp.zone}` : owned ? `filter(${comp.zone}, x => x.owner == pl${isKind})` : comp.zone}, filter(flatten(spaces(${b})), x => ${owned ? 'x.owner == pl' : 'true'}${isKind})])` },
    { id: at, params: ['c'], body: 'spaceOf(c) == null ? -1 : spaceOf(c).index' },
    { id: to, params: ['c', 'k'], body: loop ? `(${at}(c) + k) % count(spaces(${b}))` : `min(${at}(c) + k, ${last})` },
  ]
  let fits: string
  if (picks) {
    const reach = loop || m.past === 'stop' ? 'k' : `min(k, ${last} - ${at}(c))`
    const all = m.how === 'any' ? `filter(spaces(${b}), s => s != spaceOf(c))` : `filter(distinct(map(range(1, ${loop || m.past === 'stop' ? 'k' : reach}), i => ${space(`${to}(c, i)`)})), s => s != spaceOf(c))`
    functions.push({ id: list, params: ['c', 'k'], body: block ? `filter(${all}, s => ${block('s')})` : all })
    fits = `count(${list}(c, ${n})) > 0`
  } else {
    const tests = [...(loop ? [] : [m.past === 'exact' ? `${at}(c) + k <= ${last}` : `${at}(c) < ${last}`]), ...(block ? [block(space(`${to}(c, k)`))] : [])]
    functions.push({ id: can, params: ['c', 'k'], body: tests.join(' and ') || 'true' })
    fits = `${can}(c, ${n})`
  }
  const movable = `filter(${mine}(me), c => ${fits})`
  const rolls = m.how === 'roll' && m.rollFirst
  const rolled = rolls ? ctx.id('vars', `${comp.id}Rolled`) : ''
  const pass = m.endsTurn ? `\n${PASS_TURN}` : ''
  const who = m.which === 'choose'
  const params: { name: string; label: string; from: string }[] = who ? [{ name: 'piece', label: singular(spaced(comp.id)), from: movable }] : []
  if (picks) params.push({ name: 'to', label: 'Move to', from: `${list}(${who ? 'piece' : `first(${mine}(me))`}, ${n})` })
  const head = who ? '' : `var piece = first(${mine}(me));\n`
  const dest = picks ? 'to' : 'dest'
  const hit = `x.owner != me${m.safeLast && canBeHome(m, loop) ? ` and ${dest}.index != ${last}` : ''}` // not on a safe space
  const landed = owned && (m.land === 'send' || m.land === 'remove')
    ? `foreach (x in filter(${dest}, x => ${hit})) {\n  ${m.land === 'send' ? `move(x, ${home('x.owner')});\n  log(me.name + " sends a ${word} of " + x.owner.name + " back.");` : `destroy(x);\n  log(me.name + " takes a ${word} out.");`}\n}\n` : ''
  const move = {
    id: ctx.id('actions', `${comp.id}Move`), label: `Move a ${word}`, params, input: picks ? { drag: { piece: who ? 'piece' : 'to', to: 'to' } } : { key: 'm' },
    require: [
      ...(rolls ? [{ when: rolled, message: 'Roll first.' }] : []),
      ...(!who && !picks ? [{ when: `count(${movable}) > 0`, message: `Your ${word} cannot move.` }] : []),
    ],
    effect: `${head}${picks ? '' : `var dest = ${space(`${to}(piece, ${n})`)};\n`}${landed}move(piece, ${dest});\nlog(me.name + " moves a ${word} to " + ${dest}.label + ".");${rolls ? `\n${rolled} = false;` : ''}${pass}`,
  }
  // A fixed number that may fit no piece (it must land exactly, or not on another's): a button passes the turn then.
  const stuck = m.how === 'exact' && m.endsTurn && (m.past === 'exact' || block !== null)
  if (!rolls) return { functions, actions: !stuck ? [move] : [move, { id: ctx.id('actions', `${comp.id}Pass`), label: 'Pass', params: [], require: [{ when: `count(${movable}) == 0`, message: `A ${word} can move.` }], effect: `log(me.name + " cannot move.");\n${PASS_TURN}` }] }
  // Nothing can move with this roll: the turn passes by itself, so nobody is left stuck.
  const face = rollOf(die)
  const nameAnd = (words: string): Expr => bin('+', get(ref('me'), 'name'), lit(words))
  const canNow = call('filter', call(mine, ref('me')), lambda('c', picks ? bin('>', call('count', call(list, ref('c'), face)), 0) : call(can, ref('c'), face)))
  const none: Stmt[] = m.endsTurn ? [{ op: 'if', cond: bin('==', call('count', canNow), 0), then: [cmd('log', nameAnd(' cannot move.')), assign(ref(rolled), false), passStep()] }] : []
  return {
    functions,
    vars: [{ id: rolled, label: 'Has rolled', scope: 'shared', type: 'toggle', initial: false, show: false }],
    actions: [
      { id: ctx.id('actions', 'roll'), label: 'Roll', params: [], require: [{ when: `not ${rolled}`, message: 'Move first.' }], effect: [rollStep(die), ...m.rollAlso, assign(ref(rolled), true), cmd('log', bin('+', bin('+', nameAnd(' rolls '), call('str', face)), lit('.'))), ...none] },
      move,
    ],
  }
}
