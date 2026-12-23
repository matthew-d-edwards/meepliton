// What a move is made of, worked out from where its pieces are: who may choose what, the test for it, where it lands and what is said.
import type { ActionDef, ActionInputDef, ComponentSet, Expr, FunctionDef, GameDefinition, Stmt, VarDef } from '../../../../../engine/types'
import { assign, bin, call, cmd, get, lambda, lit, ref } from '../../sentence/ast'
import { dieSets, rollOf, rollStep, rollText } from '../../sentence/dice'
import { singular, tokensIn } from '../../sentence/picks'
import { spaced } from '../../sentence/words'
import type { GenCtx } from '../types'
import { limitOf } from '../../drawer/placeModel'
import { PASS_TURN, passStep } from '../turn'
import { propsOf, tellingProp, text } from './kit'
import { MoveSet, NO_MORE, Offset, at, boardKindOf, stepBoards, canBeHome, isPlayer, loops, matchTest, movesFrom, pieceName, readMove, startSpace, togglesOf, trackOf, valuesOf } from './move'
import { kindTest } from './promote'
import { around, costTests, rowsOf, turnLine, under, writeArrival } from './effects'
import { pressScript } from './press'

export interface Reach {
  id: string; label: string
  params: ActionDef['params']; input?: ActionInputDef
  require: NonNullable<ActionDef['require']>
  /** `head`, `move(what, dest)`, `then`, `log(me.name + log)` and `after`. */
  head: string; what: string; dest: string; then: string; log: string; after: string
  functions: FunctionDef[]; vars: VarDef[]
  /** Every action, in order: the move and whatever goes with it (a roll, a pass, a wild card), given how the move's effect is written. */
  actions: (main: ActionDef, effect: (then: string, log: string) => string) => ActionDef[]
}

/** The button for when the move cannot be made: the turn passes. */
const passAction = (id: string, when: string, message: string, words: string): ActionDef =>
  ({ id, label: 'Pass', params: [], require: [{ when, message }], effect: `log(me.name + ${text(words)});\n${PASS_TURN}` })

/** What arriving at `dest` takes: enough of each value it costs, and room. `amount`: how many arrive. */
function arrival(def: GameDefinition, fx: ReturnType<typeof rowsOf>, dest: string, amount: string | null): { when: string; message: string }[] {
  const max = limitOf(def, dest)?.max
  const X = at(def, dest)
  return [
    ...(amount !== null && max !== undefined ? [{ when: amount === '1' ? `count(${X}) < ${max}` : `count(${X}) + ${amount} <= ${max}`, message: `${def.zones.find(z => z.id === dest)?.label || dest} is full.` }] : []),
    ...costTests(fx.filter(f => f.at === dest)),
  ]
}

/** A card of `place` some move out of it could take now: what "only if nothing can be played" asks, for every such move and destination. */
function playable(def: GameDefinition, place: string): string {
  const ways = movesFrom(def, place).flatMap(b => {
    const m = readMove(def, b.set)
    return [m.to, ...m.also].map(to => {
      const test = matchTest(def, { ...m, to }, 'c', b.owns.vars?.[0] ?? '')
      const tests = [...(test === 'true' ? [] : [test]), ...arrival(def, rowsOf(def, m.fx), to, limitOf(def, to) && m.also.length > 0 ? '1' : null).map(t => t.when)]
      return tests.length === 0 ? 'true' : tests.length === 1 ? tests[0] : tests.map(t => `(${t})`).join(' and ')
    })
  })
  return ways.includes('true') ? 'true' : [...new Set(ways)].join(' or ')
}

/** A move between two places. `name` is what the designer calls it. */
export function reachPlace(ctx: GenCtx, m: MoveSet, name: string): Reach | { error: string } {
  const def = ctx.def
  const from = def.zones.find(z => z.id === m.from)
  // A grid or hex board takes it on one of its spaces, which the player picks.
  const spots = stepBoards(def).find(b => b.id === m.to)
  const to = def.zones.find(z => z.id === m.to) ?? spots
  if (!from) return { error: 'Pick where they come from.' }
  if (!to || to.id === from.id) return { error: 'Pick where they go.' }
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
  // Several places to choose from: the player picks `to`, and what arriving does is told apart by it.
  const dests = [to.id, ...m.also]
  const many = m.also.length > 0
  const D = many || spots ? 'to' : T
  const nameOf = (id: string): string => def.zones.find(z => z.id === id)?.label || id
  const free = spots ? [...(m.one ? ['count(s) == 0'] : []), ...(m.where === 'any' ? [] : [`any(${around(def, spots.id, 's')}, n => ${m.where === 'own' ? 'any(n, x => x.owner == me)' : 'count(n) > 0'})`])].join(' and ') : ''
  const fx = rowsOf(def, m.fx)
  const effects = dests.map(d => {
    const lines = writeArrival(fx.filter(f => f.at === d), d, D)
    return !many || lines === '' ? lines : under(`to == ${at(def, d)}`, lines)
  }).join('')
  // One card, or how many of them; the place's own limit rule already refuses one more where there is one destination.
  const amount = m.which === 'all' ? `count(${F})` : m.many === 'upto' ? 'howMany' : many ? '1' : null
  const arriving = dests.flatMap(d => arrival(def, fx, d, fill ? null : amount).map(t => (many ? { ...t, when: `to != ${at(def, d)} or ${t.when}` } : t)))
  const room = limitOf(def, to.id)?.max
  const upTo = fill ? Math.min(m.n, room ?? m.n) : m.n
  const shown = [...new Set([...match, ...cols])].slice(0, 2).map(k => `str(card.${k})`).join(' + " " + ')

  // Pieces that are all alike and counted (tokens) are taken, not drawn: the move and its button are named from the piece.
  const called = name || (spots ? `Place a ${singular(plural)}` : held ? (cols.length > 0 ? 'Play' : `Move a ${singular(plural)}${many ? '' : ` to ${nameOf(to.id)}`}`)
    : !taken ? `Move to ${to.label || to.id}` : fill ? `Draw up to ${m.n}` : tokens ? `Take ${tokens}` : m.which === 'top' ? 'Draw' : 'Take')
  const what = m.which === 'choose' ? 'card' : m.which === 'all' ? F : `take(reverse(${F}), ${fill ? `${upTo} - count(${T})` : m.many === 'upto' ? 'howMany' : '1'})`
  const where = dests.slice(0, -1).map(d => `to == ${at(def, d)} ? ${text(nameOf(d))} : `).join('') + text(nameOf(dests[dests.length - 1]))
  const noun = cols.length > 0 ? 'Card' : one[0].toUpperCase() + one.slice(1)
  const params = m.which === 'choose' ? [{ name: 'card', label: noun, ...(held ? {} : { kind: 'pick' as const }), from: names ? `filter(${F}, c => not (${wildTest('c')}))` : F }]
    : m.many === 'upto' ? [{ name: 'howMany', label: 'How many', kind: 'number' as const, min: '1', max: `min(${m.n}, count(${F}))` }] : []
  const log = spots ? `${text(` places a ${singular(plural)} on `)} + to.label + "."` : m.many === 'upto' ? `" takes " + str(howMany) + (howMany == 1 ? ${text(` ${one}.`)} : ${text(` ${plural}.`)})`
    : !held ? text(`: ${called}`)
      : cols.length > 0 ? `" plays " + ${shown} + "."` : many ? `${text(` moves a ${singular(plural)} to `)} + (${where}) + "."` : text(` moves a ${singular(plural)} to ${nameOf(to.id)}.`)

  const refill = m.empty !== '' && m.empty !== from.id && def.zones.some(z => z.id === m.empty && z.scope === 'shared') ? m.empty : null
  const need = { when: refill ? `count(${F}) > 0 or count(${refill}) > 1` : `count(${F}) > 0`, message: `${from.label || from.id} is empty.` }
  // A move that ends the turn with nothing to take passes by itself only when taking nothing does nothing: one from the top, with nothing on
  // arrival. Any other says it needs a piece, and a Pass button passes the turn then (unless the designer says it stops).
  const passes = !held && !fill && m.turn !== 'on' && m.empty !== NO_MORE
  const itself = passes && fx.length === 0 && m.which !== 'choose' && m.many === 'one'
  const stuck = m.onlyStuck && isPlayer(def, to.id) && movesFrom(def, to.id).length > 0
  const matched = matchTest(def, m, 'card', named)
  const require: Reach['require'] = [
    ...(fill ? [{ when: `count(${T}) < ${upTo}`, message: `${to.label || to.id} is full.` }, need] : (held && m.which === 'choose') || itself ? [] : [need]),
    ...(match.length > 0 ? [{ when: many ? `to != ${T} or ${matched}` : matched, message: `It must match the ${match.join(m.any ? ' or ' : ' and ')} of the ${m.at} card there${m.ifCan ? ' if you can' : ''}${wild ? `, or be ${m.wildIs}` : ''}.` }] : []),
    ...(stuck ? [{ when: `not any(${T}, c => ${playable(def, to.id)})`, message: 'You have a card you can play.' }] : []),
    ...arriving,
  ]
  const input: ActionInputDef | undefined = held
    ? m.which === 'choose' ? { ...(many || spots ? { drag: { piece: 'card', to: 'to' } } : 'scope' in to && to.scope === 'shared' ? { drag: { piece: 'card', to: to.id } } : {}), gesture: 'doubleClick' } : undefined
    : fill || !taken ? undefined : { key: tokens ? 't' : 'd' }
  const id = held ? `${comp?.id}Play` : !taken ? 'move' : fill ? 'drawUp' : 'draw'
  return {
    // A number is asked for with its limits, which the type of a pick does not list.
    id, label: called, params: (spots ? [...params, { name: 'to', label: 'Space', from: free ? `filter(spaces(${spots.id}), s => ${free})` : `spaces(${spots.id})` }] : many ? [...params, { name: 'to', label: 'Place', from: `[${dests.map(d => at(def, d)).join(', ')}]` }] : params) as ActionDef['params'], ...(input ? { input } : {}), require, head: '', what, dest: D, log, functions: [],
    then: `${names ? `${named} = card.${names};\n` : ''}${effects}`,
    after: refill ? `\nif (count(${from.id}) == 0 and count(${refill}) > 1) {\n  var keep = last(${refill});\n  move(${refill}, ${from.id});\n  move(keep, ${refill});\n  shuffle(${from.id});\n}` : '',
    vars: names ? [{ id: named, scope: 'shared', initial: '', type: 'text', label: `${names} to match`, show: false }] : [],
    // The wild card does all the move does; it needs no match, and its player names what comes next.
    actions: (main, effect) => [main, ...(names ? [{
      ...main, id: ctx.id('actions', `${comp?.id}PlayWild`), label: `Play ${m.wildIs}`,
      params: [
        { name: 'card', label: 'Card', from: `filter(${F}, c => ${wildTest('c')})` },
        { name: 'named', label: `New ${names}`, from: `[${valuesOf(comp, names).map(text).join(', ')}]` },
        ...(main.params ?? []).filter(x => x.name !== 'card'),
      ],
      require: require.filter(r => r.when !== matched && r.when !== `to != ${T} or ${matched}`),
      effect: effect(`${named} = named;\n${effects}`, `" plays " + ${shown} + " and names " + named + "."`),
    }] : []), ...(passes && !itself ? [passAction(ctx.id('actions', `${kind}Pass`), refill ? `count(${F}) == 0 and count(${refill}) <= 1` : `count(${F}) == 0`, `${from.label || from.id} is not empty.`, ' passes.')] : [])],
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
  // What arriving does; a cost takes what there is, so a roll never leaves anyone with no move.
  const then = writeArrival(rowsOf(def, m.fx.map(f => ({ ...f, need: false }))), b, dest)
  const parts: Omit<Reach, 'vars' | 'actions'> = {
    id: `${comp.id}Move`, label: `Move a ${word}`, params: params as ActionDef['params'], input: picks && who ? { drag: { piece: 'piece', to: 'to' } } : { key: 'm' },
    require: [
      ...(rolls ? [{ when: rolled, message: 'Roll first.' }] : []),
      ...(!who && !picks ? [{ when: `count(${movable}) > 0`, message: `Your ${word} cannot move.` }] : []),
    ],
    head: `${head}${picks ? '' : `var dest = ${space(`${to}(piece, ${n})`)};\n`}${landed}`, what: 'piece', dest, then,
    log: `" moves a ${word} to " + ${dest}.label + "."`, after: rolls ? `\n${rolled} = false;` : '', functions,
  }
  // A fixed number that may fit no piece (it must land exactly, or not on another's): a button passes the turn then.
  const stuck = m.how === 'exact' && m.turn !== 'on' && (m.past === 'exact' || block !== null)
  if (!rolls) return { ...parts, vars: [], actions: move => (!stuck ? [move] : [move, passAction(ctx.id('actions', `${comp.id}Pass`), `count(${movable}) == 0`, `A ${word} can move.`, ' cannot move.')]) }
  // Nothing can move with this roll: the turn passes by itself, so nobody is left stuck.
  const face = rollOf(die)
  const nameAnd = (words: string): Expr => bin('+', get(ref('me'), 'name'), lit(words))
  const canNow = call('filter', call(mine, ref('me')), lambda('c', picks ? bin('>', call('count', call(list, ref('c'), face)), 0) : call(can, ref('c'), face)))
  const none: Stmt[] = m.turn !== 'on' ? [{ op: 'if', cond: bin('==', call('count', canNow), 0), then: [cmd('log', nameAnd(' cannot move.')), assign(ref(rolled), false), passStep()] }] : []
  // With rows of its own (from a button that rolled this die) the Roll is written as a button's is; a face that ends the turn lets nobody move.
  const canText = picks ? `count(${list}(c, ${n})) > 0` : `${can}(c, ${n})`
  const rest = `${rolled} = true;\n${m.turn === 'on' ? '' : `if (count(filter(${mine}(me), c => ${canText})) == 0) {\n  log(me.name + " cannot move.");\n  ${rolled} = false;\n  ${PASS_TURN}\n}\n`}`
  const effect = m.rollFx.length > 0
    ? pressScript(def, { die, turn: 'on', fx: m.rollFx, name: 'Roll' }, rest).trimEnd()
    : [rollStep(die), ...m.rollAlso, assign(ref(rolled), true), cmd('log', bin('+', bin('+', nameAnd(' rolls '), call('str', face)), lit('.'))), ...none]
  return {
    ...parts,
    vars: [{ id: rolled, label: 'Has rolled', scope: 'shared', type: 'toggle', initial: false, show: false }],
    actions: move => [
      { id: ctx.id('actions', 'roll'), label: 'Roll', params: [], require: [{ when: `not ${rolled}`, message: 'Move first.' }, ...costTests(rowsOf(def, m.rollFx))], effect },
      move,
    ],
  }
}

const offLit = (o: Offset): string => (typeof o === 'string' ? text(o) : `[${o[0]}, ${o[1]}]`)
const listLit = (l: Offset[]): string => `[${l.map(offLit).join(', ')}]`

/** A move to painted squares of a grid or hex board, with its jump. */
export function reachPainted(ctx: GenCtx, m: MoveSet): Reach | { error: string } {
  const def = ctx.def
  const comp = def.components.find(c => c.id === m.piece)
  const board = (def.boards ?? []).find(b => b.id === m.to)
  if (!comp) return { error: 'That piece is not here any more.' }
  if (!board || !boardKindOf(board)) return { error: 'Pick a grid or hex board.' }
  const hex = boardKindOf(board) === 'hex'
  if (m.offs.length === 0) return { error: 'Paint at least one square.' }
  const owned = comp.scope === 'player'
  const jump = m.jump && owned && !m.slide
  const foe = m.onto === 'foe' && owned
  const takes = jump || foe
  if (takes && !(def.zones ?? []).some(z => z.id === m.taken)) return { error: 'Pick where captured pieces go.' }
  const chain = jump && m.chain && m.turn !== 'on'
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
  const word = def.actions.some(a => a.label === 'Move') ? `Move ${p}` : 'Move'
  const drag = { drag: { piece: 'piece', to: 'to' } }

  const then = writeArrival(rowsOf(def, m.fx.map(f => ({ ...f, need: false }))), board.id, 'to')
  const stepFrom = must ? `${anyJump}(me) ? [] : filter(${own}(me), c => count(${steps}(c)) > 0)`
    : chain ? `${chainId} != null ? [] : filter(${own}(me), c => count(${steps}(c)) > 0)`
      : `filter(${own}(me), c => count(${steps}(c)) > 0)`
  const grab = foe ? `if (count(to) > 0) {\n  move(last(to), ${m.taken});\n  log(me.name + " captures a piece.");\n}\n` : ''
  const jumpAction = (pass: string): ActionDef => {
    const after = chain
      ? `\nif (count(${jumps}(piece)) > 0) {\n  ${chainId} = piece;\n  log(me.name + " must jump again.");\n} else {\n  ${chainId} = null;\n  ${PASS_TURN}\n}`
      : pass
    return {
      id: ctx.id('actions', `${p}Jump`), label: `Jump`,
      params: [
        { name: 'piece', label: 'Piece', from: chain ? `${chainId} != null ? [${chainId}] : filter(${own}(me), c => count(${jumps}(c)) > 0)` : `filter(${own}(me), c => count(${jumps}(c)) > 0)` },
        { name: 'to', label: 'Land on', from: `${jumps}(piece)` },
      ],
      input: drag, require: [],
      effect: `var start = spaceOf(piece);\nvar dir = first(filter(${dirs}(piece), d => ${land}(piece, d) == to));\nmove(last(${nb}(start, dir)), ${m.taken});\nmove(piece, to);\n${then}log(me.name + " jumps to " + to.label + " and captures a piece.");${after}`,
    }
  }
  return {
    id: `${p}Move`, label: word,
    params: [{ name: 'piece', label: 'Piece', from: stepFrom }, { name: 'to', label: 'Move to', from: `${steps}(piece)` }],
    input: drag, require: [], head: grab, what: 'piece', dest: 'to', then, log: `" moves to " + to.label + "."`, after: '', functions, vars,
    actions: main => (jump ? [main, jumpAction(m.turn === 'on' ? '' : `\n${turnLine(m.turn)}`)] : [main]),
  }
}
