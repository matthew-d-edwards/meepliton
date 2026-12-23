// What a move is made of, worked out from where its pieces are: who may choose what, the test for it, where it lands and what is said.
import type { ActionDef, ActionInputDef, ComponentSet, Expr, FunctionDef, Stmt, VarDef } from '../../../../../engine/types'
import { assign, bin, call, cmd, get, lambda, lit, ref } from '../../sentence/ast'
import { dieSets, rollOf, rollStep, rollText } from '../../sentence/dice'
import { singular, tokensIn } from '../../sentence/picks'
import { spaced } from '../../sentence/words'
import type { GenCtx } from '../types'
import { PASS_TURN, passStep } from '../turn'
import { propsOf, tellingProp, text } from './kit'
import { MoveSet, NO_MORE, at, canBeHome, isPlayer, loops, matchTest, moveOut, pieceName, startSpace, trackOf, valuesOf } from './move'

export interface Reach {
  id: string; label: string
  params: ActionDef['params']; input?: ActionInputDef
  require: NonNullable<ActionDef['require']>
  /** `head`, `move(what, dest)`, `then`, `log(me.name + log)` and `after`. */
  head: string; what: string; dest: string; then: string; log: string; after: string
  functions: FunctionDef[]; vars: VarDef[]
  /** Every action, in order: the move and whatever goes with it (a roll, a pass, a wild card), given the line that passes the turn. */
  actions: (main: ActionDef, pass: string) => ActionDef[]
}

/** A move between two places. `name` is what the designer calls it. */
export function reachPlace(ctx: GenCtx, m: MoveSet, name: string): Reach | { error: string } {
  const def = ctx.def
  const from = def.zones.find(z => z.id === m.from)
  const to = def.zones.find(z => z.id === m.to)
  if (!from) return { error: 'Pick where they come from.' }
  if (!to || to === from) return { error: 'Pick where they go.' }
  const held = from.scope === 'player'
  const comp = def.components.find(c => c.id === m.piece)
  if (held && !comp) return { error: 'That piece is not here any more.' }
  const [F, T] = [at(def, from.id), at(def, to.id)]
  const taken = !held && isPlayer(def, to.id)
  const fill = m.many === 'fill'
  // What the pieces are called: by the kind that starts where they come from, else the kind moved.
  const kind = def.components.find(c => c.zone === from.id)?.id ?? comp?.id ?? 'cards'
  const plural = spaced(kind).toLowerCase()
  const one = plural.replace(/s$/, '')
  const cols = propsOf(comp ?? def.components.find(c => c.id === kind))
  const tokens = tokensIn(def, from.id)
  const match = m.match.filter(k => cols.includes(k))
  const wild = m.wildProp !== '' && cols.includes(m.wildProp) && m.wildIs !== ''
  const names = wild && m.names !== '' && cols.includes(m.names) ? m.names : ''
  const named = names && comp ? ctx.id('vars', `${comp.id}Named`) : ''
  const wildTest = (v: string): string => `str(${v}.${m.wildProp}) == ${text(m.wildIs)}`
  const shown = [...new Set([...match, ...cols])].slice(0, 2).map(k => `str(card.${k})`).join(' + " " + ')

  // Pieces that are all alike and counted (tokens) are taken, not drawn: the move and its button are named from the piece.
  const called = name || (held ? (cols.length > 0 ? 'Play' : `Move a ${singular(plural)} to ${to.label || to.id}`)
    : !taken ? `Move to ${to.label || to.id}` : fill ? `Draw up to ${m.n}` : tokens ? `Take ${tokens}` : m.which === 'top' ? 'Draw' : 'Take')
  const what = m.which === 'choose' ? 'card' : m.which === 'all' ? F : `take(reverse(${F}), ${fill ? `${m.n} - count(${T})` : m.many === 'upto' ? 'howMany' : '1'})`
  const noun = cols.length > 0 ? 'Card' : one[0].toUpperCase() + one.slice(1)
  const params = m.which === 'choose' ? [{ name: 'card', label: noun, ...(held ? {} : { kind: 'pick' as const }), from: names ? `filter(${F}, c => not (${wildTest('c')}))` : F }]
    : m.many === 'upto' ? [{ name: 'howMany', label: 'How many', kind: 'number' as const, min: '1', max: `min(${m.n}, count(${F}))` }] : []
  const log = m.many === 'upto' ? `" takes " + str(howMany) + (howMany == 1 ? ${text(` ${one}.`)} : ${text(` ${plural}.`)})`
    : !held ? text(`: ${called}`)
      : cols.length > 0 ? `" plays " + ${shown} + "."` : text(` moves a ${singular(plural)} to ${to.label || to.id}.`)

  const refill = m.empty !== '' && m.empty !== from.id && def.zones.some(z => z.id === m.empty && z.scope === 'shared') ? m.empty : null
  const need = { when: refill ? `count(${F}) > 0 or count(${refill}) > 1` : `count(${F}) > 0`, message: `${from.label || from.id} is empty.` }
  const out = m.onlyStuck && isPlayer(def, to.id) ? moveOut(def, to.id) : null
  const require: Reach['require'] = [
    ...(fill ? [{ when: `count(${T}) < ${m.n}`, message: `${to.label || to.id} is full.` }, need]
      // A move that ends the turn is allowed with nothing to take (it passes), unless the designer says it stops.
      : (held && m.which === 'choose') || (m.endsTurn && m.empty !== NO_MORE) ? [] : [need]),
    ...(match.length > 0 ? [{ when: matchTest(def, m, 'card', named), message: `It must match the ${match.join(m.any ? ' or ' : ' and ')} of the ${m.at} card there${m.ifCan ? ' if you can' : ''}${wild ? `, or be ${m.wildIs}` : ''}.` }] : []),
    ...(out ? [{ when: `not any(${T}, c => ${matchTest(def, out.m, 'c', out.named)})`, message: 'You have a card you can play.' }] : []),
  ]
  const input: ActionInputDef | undefined = held
    ? m.which === 'choose' ? { ...(to.scope === 'shared' ? { drag: { piece: 'card', to: to.id } } : {}), gesture: 'doubleClick' } : undefined
    : fill || !taken ? undefined : { key: tokens ? 't' : 'd' }
  const id = held ? `${comp?.id}Play` : !taken ? 'move' : fill ? 'drawUp' : 'draw'
  return {
    // A number is asked for with its limits, which the type of a pick does not list.
    id, label: called, params: params as ActionDef['params'], ...(input ? { input } : {}), require, head: '', what, dest: T, log, functions: [],
    then: names ? `${named} = card.${names};\n` : '',
    after: refill ? `\nif (count(${from.id}) == 0 and count(${refill}) > 1) {\n  var keep = last(${refill});\n  move(${refill}, ${from.id});\n  move(keep, ${refill});\n  shuffle(${from.id});\n}` : '',
    vars: names ? [{ id: named, scope: 'shared', initial: '', type: 'text', label: `${names} to match`, show: false }] : [],
    actions: (main, pass) => [main, ...(names ? [{
      id: ctx.id('actions', `${comp?.id}PlayWild`), label: `Play ${m.wildIs}`,
      params: [
        { name: 'card', label: 'Card', from: `filter(${F}, c => ${wildTest('c')})` },
        { name: 'named', label: `New ${names}`, from: `[${valuesOf(comp, names).map(text).join(', ')}]` },
      ],
      input, require: [],
      effect: `move(card, ${T});\n${named} = named;\nlog(me.name + " plays " + ${shown} + " and names " + named + ".");${pass}`,
    }] : [])],
  }
}

/** A move along a track: by a roll or a number, or to a space they pick. */
export function reachTrack(ctx: GenCtx, m: MoveSet): Reach | { error: string } {
  const def = ctx.def
  const comp: ComponentSet | undefined = def.components.find(c => c.id === m.piece)
  const board = trackOf(def, m.to)
  if (!comp) return { error: 'That piece is not here any more.' }
  if (!board) return { error: 'Pick a track.' }
  const die = dieSets(def).find(d => d.id === m.die) ?? dieSets(def)[0]
  if (m.how === 'roll' && !die) return { error: 'Add a die first.' }
  const owned = comp.scope === 'player'
  const inHand = def.zones.some(z => z.id === comp.zone && z.scope === 'player')
  const start = startSpace(def, comp.id, board.id)
  const home = (owner: string): string => (start !== undefined ? `space(${board.id}, ${JSON.stringify(start)})` : inHand ? `${owner}.${comp.zone}` : comp.zone)
  // With another kind of piece on the same board, a fixed value tells this one apart.
  const kind = tellingProp(def, comp)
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
  const who = m.which === 'choose'
  const params: { name: string; label: string; from: string }[] = who ? [{ name: 'piece', label: singular(spaced(comp.id)), from: movable }] : []
  if (picks) params.push({ name: 'to', label: 'Move to', from: `${list}(${who ? 'piece' : `first(${mine}(me))`}, ${n})` })
  const head = who ? '' : `var piece = first(${mine}(me));\n`
  const dest = picks ? 'to' : 'dest'
  const hit = `x.owner != me${m.safeLast && canBeHome(m, loop) ? ` and ${dest}.index != ${last}` : ''}` // not on a safe space
  const landed = owned && (m.land === 'send' || m.land === 'remove')
    ? `foreach (x in filter(${dest}, x => ${hit})) {\n  ${m.land === 'send' ? `move(x, ${home('x.owner')});\n  log(me.name + " sends a ${word} of " + x.owner.name + " back.");` : `destroy(x);\n  log(me.name + " takes a ${word} out.");`}\n}\n` : ''
  const parts: Omit<Reach, 'vars' | 'actions'> = {
    id: `${comp.id}Move`, label: `Move a ${word}`, params: params as ActionDef['params'], input: picks && who ? { drag: { piece: 'piece', to: 'to' } } : { key: 'm' },
    require: [
      ...(rolls ? [{ when: rolled, message: 'Roll first.' }] : []),
      ...(!who && !picks ? [{ when: `count(${movable}) > 0`, message: `Your ${word} cannot move.` }] : []),
    ],
    head: `${head}${picks ? '' : `var dest = ${space(`${to}(piece, ${n})`)};\n`}${landed}`, what: 'piece', dest, then: '',
    log: `" moves a ${word} to " + ${dest}.label + "."`, after: rolls ? `\n${rolled} = false;` : '', functions,
  }
  // A fixed number that may fit no piece (it must land exactly, or not on another's): a button passes the turn then.
  const stuck = m.how === 'exact' && m.endsTurn && (m.past === 'exact' || block !== null)
  if (!rolls) return { ...parts, vars: [], actions: move => (!stuck ? [move] : [move, { id: ctx.id('actions', `${comp.id}Pass`), label: 'Pass', params: [], require: [{ when: `count(${movable}) == 0`, message: `A ${word} can move.` }], effect: `log(me.name + " cannot move.");\n${PASS_TURN}` }]) }
  // Nothing can move with this roll: the turn passes by itself, so nobody is left stuck.
  const face = rollOf(die)
  const nameAnd = (words: string): Expr => bin('+', get(ref('me'), 'name'), lit(words))
  const canNow = call('filter', call(mine, ref('me')), lambda('c', picks ? bin('>', call('count', call(list, ref('c'), face)), 0) : call(can, ref('c'), face)))
  const none: Stmt[] = m.endsTurn ? [{ op: 'if', cond: bin('==', call('count', canNow), 0), then: [cmd('log', nameAnd(' cannot move.')), assign(ref(rolled), false), passStep()] }] : []
  return {
    ...parts,
    vars: [{ id: rolled, label: 'Has rolled', scope: 'shared', type: 'toggle', initial: false, show: false }],
    actions: move => [
      { id: ctx.id('actions', 'roll'), label: 'Roll', params: [], require: [{ when: `not ${rolled}`, message: 'Move first.' }], effect: [rollStep(die), ...m.rollAlso, assign(ref(rolled), true), cmd('log', bin('+', bin('+', nameAnd(' rolls '), call('str', face)), lit('.'))), ...none] },
      move,
    ],
  }
}
