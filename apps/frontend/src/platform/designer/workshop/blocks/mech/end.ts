// "Ends when" tiles. Each one writes whole rules that end the game: standing (`on: always`), or after a move (`on: acted`) for "becomes empty", which a place that starts empty must not trigger before anything was dealt.
import type { GameDefinition, RuleDef } from '../../../../../engine/types'
import type { Question } from '../types'
import { andJoin, call, cmd, not, ref } from '../../sentence/ast'
import { baseEnv } from '../../sentence/env'
import { writePattern } from '../../sentence/patterns'
import { findTotal } from '../../total'
import { keepOf, KEEP, wantsMore } from './keepRule'
import { DONE, doneRuleOf, nobodyActs } from '../turn'
import { int, labelOf, mine, opts, pickZone, shared, str, tellingProp, text, yesno } from './kit'
import { MOVE, startSpace } from './move'
import { ROUND } from './keepRule'
import { validBlocks } from '../blockRead'
import { dieSets } from '../../sentence/dice'
import type { BlockKind, GenCtx, Output, Settings } from '../types'

/** Values each player has that a number can be read from. */
export const playerValues = (d: GameDefinition): { id: string; label?: string }[] => (d.vars ?? []).filter(v => v.scope === 'player' && (v.type === undefined || v.type === 'number' || v.type === 'any'))

/** The end script: a log line, then the winner (the winner block's function, else the default the tile offers). */
function ending(ctx: GenCtx, lead: string, fallback: string): string {
  const winners = ctx.winnerFn ? `${ctx.winnerFn}()` : fallback
  return `${lead}endGame(${winners});`
}

const ofPlayers = (d: GameDefinition, place: string): boolean => (d.zones ?? []).some(z => z.id === place && z.scope === 'player')

/** A place runs out: a shared one ends the game as it is; a player's own ends it for one player emptying theirs, or (`all`) everyone. */
export const endEmpty: BlockKind = {
  kind: 'end.empty', group: 'end', title: 'Is empty', icon: '\u25A4', tip: 'The game ends when a place has no pieces left', derived: true,
  line: (d, s) => `${ofPlayers(d, str(s, 'place')) ? (s.all === true ? 'Every ' : 'A player\u2019s ') : ''}${labelOf(d.zones ?? [], str(s, 'place'))} is empty`,
  winsBy: (d, s) => (s.all === true || !ofPlayers(d, str(s, 'place')) ? '' : `the player whose ${labelOf(d.zones ?? [], str(s, 'place'))} is empty`),
  start: (d): { set: Settings } | { reason: string } => (shared(d).length > 0 ? { set: { place: pickZone(shared(d), /deck|draw|pile|stock/i), all: true } } : mine(d).length > 0 ? { set: { place: pickZone(mine(d), /hand/i) } } : { reason: 'Add a shared place first' }),
  controls: (d, s): Question[] => [{ id: 'place', label: 'Place', kind: 'choice', options: opts([...shared(d), ...mine(d)]), default: str(s, 'place') }, ...(ofPlayers(d, str(s, 'place')) ? [{ id: 'all', label: 'Every player\u2019s is empty', kind: 'yesno' as const, default: s.all === true }] : [])],
  generate(ctx, s): Output | { error: string } {
    const z = str(s, 'place')
    if (!(ctx.def.zones ?? []).some(x => x.id === z)) return { error: 'Pick a place that exists.' }
    const label = labelOf(ctx.def.zones ?? [], z)
    const rule = (id: string, test: string, body: string): Output => ({ rules: [{ id: ctx.id('rules', id), on: 'acted', if: test, do: body }] })
    const own = label.toLowerCase()
    if (!ofPlayers(ctx.def, z)) return rule('pileEmpty', `count(${z}) == 0`, ending(ctx, `log(${text(`${label} is empty.`)});\n`, '[me]'))
    // Every player's (a round played out): nobody wins by it, the winner is said separately.
    if (s.all === true) return rule('handsEmpty', `all(players, p => count(p.${z}) == 0)`, ending(ctx, `log(${text(`Every ${own} is empty.`)});\n`, '[]'))
    return rule('handEmpty', `any(players, p => count(p.${z}) == 0)`, `var emptied = filter(players, p => count(p.${z}) == 0);\n${ending(ctx, `log(first(emptied).name + ${text(` has no ${own} left.`)});\n`, 'emptied')}`)
  },
}

/** The round block that counts in this value, if one does. */
const roundOf = (d: GameDefinition, value: string) => validBlocks(d).find(b => b.kind === ROUND && (b.owns.vars?.includes(value) || b.set.counter === value))
const sharedCounts = (d: GameDefinition): { id: string; label?: string }[] => (d.vars ?? []).filter(v => v.scope === 'shared' && (v.type === undefined || v.type === 'number'))
/** When a round is over: nobody has a move, or (`done`) every player is finished for it. */
const roundOver = (s: Settings): string => (s.when === 'done' ? 'current == null' : 'not any(order, p => canAct(p))')

export const endReach: BlockKind = {
  kind: 'end.reach', group: 'end', title: 'Reaches a number', icon: '\u2691', tip: 'The game ends when a value reaches a number', derived: true,
  line: (d, s) => (roundOf(d, str(s, 'value')) ? `After round ${int(s, 'n', 4)}` : null),
  winsBy: (d, s) => (playerValues(d).some(v => v.id === s.value) ? `the player who reaches ${int(s, 'n', 10)} ${labelOf(d.vars ?? [], str(s, 'value')).toLowerCase()}` : ''),
  start: d => (playerValues(d).length === 0 ? { reason: 'Add a value for each player first' } : { set: { value: pickZone(playerValues(d), /score|point/i), n: 10 } }),
  controls: (d, s): Question[] => [
    { id: 'value', label: 'Value', kind: 'choice', options: opts([...playerValues(d), ...sharedCounts(d)]), default: str(s, 'value') },
    { id: 'n', label: roundOf(d, str(s, 'value')) ? 'After round' : 'At least', kind: 'number', min: -1000000, max: 1000000, default: int(s, 'n', 10) },
  ],
  generate(ctx, s): Output | { error: string } {
    const v = str(s, 'value'); const n = int(s, 'n', 10)
    const value = (ctx.def.vars ?? []).find(x => x.id === v)
    if (!value) return { error: 'Pick a value that exists.' }
    const id = ctx.id('rules', 'reachesTarget')
    const rule = (test: string, body: string): Output => ({ rules: [{ id, on: 'always', if: test, do: body }] })
    // The round count: the game ends when that round is over, not when it starts.
    const round = roundOf(ctx.def, v)
    if (round) return rule(`${v} >= ${n} and ${roundOver(round.set)}`, ending(ctx, `log(${text(`Round ${n} is over.`)});\n`, '[]'))
    if (value.scope !== 'player') return rule(`${v} >= ${n}`, ending(ctx, `log(${text(`${value.label || v} reaches ${n}.`)});\n`, '[]'))
    // The number is said once, in the condition. The winner and the log line read the player's own value, so nothing can disagree with it.
    return rule(`any(players, p => p.${v} >= ${n})`, `var reached = [maxBy(players, p => p.${v})];\n${ending(ctx, `log(first(reached).name + " reaches " + str(first(reached).${v}) + ".");\n`, 'reached')}`)
  },
}

export const endTurns: BlockKind = {
  kind: 'end.turns', group: 'end', title: 'After some turns', icon: '\u21BB', tip: 'The game ends after a number of turns', derived: true,
  askWinner: true,
  start: () => ({ set: { n: 20 } }),
  controls: (_d, s): Question[] => [{ id: 'n', label: 'Turns', kind: 'number', min: 1, max: 10000, default: int(s, 'n', 20) }],
  generate(ctx, s): Output | { error: string } {
    const n = Math.max(1, int(s, 'n', 20))
    const counter = ctx.id('vars', 'turnsPlayed')
    return {
      vars: [{ id: counter, scope: 'shared', initial: 0, label: 'Turns played', show: false }],
      rules: [
        { id: ctx.id('rules', 'countTurn'), on: 'turn', do: `${counter} += 1;` },
        { id: ctx.id('rules', 'turnsUp'), on: 'always', if: `${counter} >= ${n}`, do: ending(ctx, `log(${text(`${n} turns are up.`)});\n`, '[]') },
      ],
    }
  },
}

/** The places that keep drawing by themselves once everyone is done: the game can end when one of them stops. */
const keeping = (d: GameDefinition): { id: string; label?: string }[] => (d.builder?.blocks ?? []).filter(b => b.kind === KEEP && b.set.when === 'done').map(b => ({ id: String(b.set.to), label: labelOf(d.zones ?? [], String(b.set.to)) }))

/** Everyone is finished for the round: the game ends there, or (`first`) once the place that then draws by itself has stopped. */
export const endFinished: BlockKind = {
  kind: 'end.finished', group: 'end', title: 'Everyone is finished for this round', icon: '\u2713', tip: 'The game ends when every player is finished for the round', derived: true,
  askWinner: true,
  line: (_d, s) => (s.first ? 'Stops drawing' : null),
  start: () => ({ set: {} }),
  controls: (d, s): Question[] => (s.first ? [{ id: 'first', label: 'Place', kind: 'choice', options: opts(keeping(d)), default: str(s, 'first') }] : []),
  generate(ctx, s): Output | { error: string } {
    const z = str(s, 'first')
    const rule = (id: string, on: 'turn' | 'always', test: RuleDef['if'], said: string): Output => ({ rules: [{ id: ctx.id('rules', id), on, if: test, do: ending(ctx, `log(${text(said)});\n`, '[]') }] })
    if (!z) return rule('whenEveryoneIsFinishedForThisRound', 'turn', nobodyActs(), 'Everyone is finished for this round.')
    const k = keepOf(ctx.def, z)
    if (!k || k.set.when !== 'done') return { error: 'Pick a place that keeps drawing.' }
    const total = findTotal(ctx.def, { place: z, prop: String(k.set.prop ?? '') })
    if (!total) return { error: 'The total it keeps is gone.' }
    const more = wantsMore(String(k.set.from), int(k.set, 'n', 1), total.id)
    return rule('stopsDrawing', 'always', andJoin([nobodyActs(), not(more)]), `${labelOf(ctx.def.zones ?? [], z)} has finished drawing.`)
  },
}

/** Where all of a player's pieces can end up: the last space of a track, or a place (a store, a home). */
const goals = (d: GameDefinition): { id: string; label: string }[] => [
  ...(d.boards ?? []).filter(b => b.generate?.kind === 'track' && !b.generate.loop).map(b => ({ id: b.id, label: `the last space of ${b.label || b.id}` })),
  ...(d.zones ?? []).map(z => ({ id: z.id, label: z.label || z.id })),
]
const playerPieces = (d: GameDefinition): { id: string; label?: string }[] => (d.components ?? []).filter(c => c.scope === 'player')

const oneOf = (id: string): string => id.replace(/s$/, '').toLowerCase()

export const endAll: BlockKind = {
  kind: 'end.all', group: 'end', title: 'Pieces get there', icon: '\u2302', tip: 'The game ends when one, or all, of a player\u2019s pieces get somewhere', derived: true,
  line: (d, s) => (s.one === true ? `A ${oneOf(str(s, 'piece'))} reaches ${labelOf(goals(d), str(s, 'place'))}` : 'All pieces there'),
  winsBy: (d, s) => (s.one === true ? `the player whose ${oneOf(str(s, 'piece'))} gets there` : `the player whose ${oneOf(str(s, 'piece'))}s are all on ${labelOf(goals(d), str(s, 'place'))}`),
  start: d => {
    const piece = playerPieces(d)[0]
    const place = goals(d)[0]
    return piece && place ? { set: { piece: piece.id, place: place.id } } : { reason: 'Add a piece each player has first' }
  },
  controls: (d, s): Question[] => [{ id: 'piece', label: s.one === true ? 'A player\u2019s' : 'All of a player\u2019s', kind: 'choice', options: opts(playerPieces(d)), default: str(s, 'piece') }, { id: 'place', label: s.one === true ? 'Gets to' : 'Are on', kind: 'choice', options: opts(goals(d)), default: str(s, 'place') }, yesno('one', 'One is enough', false)],
  generate(ctx, s): Output | { error: string } {
    const comp = ctx.def.components.find(c => c.id === str(s, 'piece') && c.scope === 'player')
    const goal = goals(ctx.def).find(g => g.id === str(s, 'place'))
    if (!comp || !goal) return { error: 'Pick a piece and a place.' }
    const track = (ctx.def.boards ?? []).some(b => b.id === goal.id)
    const zone = ctx.def.zones.find(z => z.id === goal.id)
    const there = track ? `space(${goal.id}, str(count(spaces(${goal.id})) - 1))` : zone?.scope === 'player' ? `p.${goal.id}` : goal.id
    // Another kind of piece in the same place is told apart by a fixed value.
    const kind = tellingProp(ctx.def, comp)
    const home = `count(${there}, x => x.owner == p${kind ? ` and x.${kind[0]} == ${text(kind[1] as string)}` : ''}) ${s.one === true ? '> 0' : `== ${comp.count ?? 1}`}`
    return { rules: [{ id: ctx.id('rules', s.one === true ? 'getsThere' : 'allPiecesThere'), on: 'always', if: `any(players, p => ${home})`, do: `var there = filter(players, p => ${home});\n${ending(ctx, `log(first(there).name + ${text(s.one !== true ? ` has every ${oneOf(comp.id)} there.` : track ? ' reaches the last space.' : ` gets a ${oneOf(comp.id)} there.`)});\n`, 'there')}` }] }
  },
}

/**
 * Where pieces go home from at a new round: every piece a move moves goes from every other place and board back to where it starts (the place it
 * is made in, or the one space all of them are set up on).
 */
function goingBack(d: GameDefinition): { back: string; home: string }[] {
  const dice = dieSets(d)
  const kinds = (d.components ?? []).filter(c => !dice.some(x => x.id === c.id))
  return kinds.flatMap(c => {
    const home = d.zones.find(z => z.id === c.zone)
    if (!home || !validBlocks(d).some(b => b.kind === MOVE && b.set.piece === c.id)) return []
    const start = (d.boards ?? []).flatMap(b => { const at = startSpace(d, c.id, b.id); return at === undefined ? [] : [`space(${b.id}, ${text(at)})`] })[0]
    const from = [
      ...d.zones.filter(z => (z.id !== home.id || start) && z.id !== 'table' && !dice.some(x => x.zone === z.id)).map(z => (z.scope === 'player' ? `flatten(map(players, p => p.${z.id}))` : z.id)),
      ...(d.boards ?? []).map(b => `flatten(spaces(${b.id}))`),
    ]
    if (from.length === 0) return []
    const all = `flatten([${from.join(', ')}])`
    // With several kinds about, only this one goes back here.
    const these = kinds.length > 1 ? `filter(${all}, x => x.kind == ${text(c.id)})` : all
    return [{ back: `foreach (x in ${these}) {\n  move(x, ${start ?? (home.scope === 'player' ? `x.owner.${home.id}` : home.id)});\n}\n`, home: home.label || home.id }]
  })
}

/** Whoever has no move is skipped (`canAct`, format reference 13.5). `guard`: only while someone has one, so an end rule after this is reached. */
const skipRule = (ctx: GenCtx, guard = '') => ({ id: ctx.id('rules', 'skipWhoCannot'), on: 'always' as const, if: `current != null and not canAct(current)${guard}`, do: `log(current.name + ${text(' cannot move.')});\ncurrent = next(current);` })
const stuck = (ctx: GenCtx): string => ending(ctx, `log(${text('Nobody can do anything.')});\n`, '[]')

export const endNobody: BlockKind = {
  kind: 'end.nobody', group: 'end', title: 'Nobody can do anything', icon: '\u2298', tip: 'Anyone with no move is skipped', derived: true,
  askWinner: true,
  start: () => ({ set: {} }),
  controls: () => [],
  generate: ctx => ({ rules: [{ id: ctx.id('rules', 'nobodyCanAct'), on: 'always', if: 'not any(order, p => canAct(p))', do: stuck(ctx) }, skipRule(ctx)] }),
}

/** A new round: pieces go home, whoever was finished is back in, the round goes up. If still nobody can act, the game ends there. */
export const round: BlockKind = {
  kind: ROUND, group: 'end', title: 'New round', icon: '\u21BB', tip: 'When a round is over, another starts', derived: true,
  line: (_d, s) => `A new round when ${s.when === 'done' ? 'everyone is finished' : 'nobody can do anything'}`,
  start: d => ({ set: { when: 'nobody', back: true, counter: d.vars.find(v => v.scope === 'shared' && /^round$/i.test(v.id))?.id ?? '' } }),
  controls: (d, s): Question[] => {
    const homes = goingBack(d).map(g => g.home).join(', ')
    return [
      ...(doneRuleOf(d) ? [{ id: 'when', label: 'When', kind: 'choice' as const, look: 'buttons' as const, default: str(s, 'when', 'nobody'), options: [{ value: 'nobody', label: 'Nobody can act' }, { value: 'done', label: 'Everyone is finished' }] }] : []),
      ...(homes ? [yesno('back', `Pieces go back to ${homes}`, true)] : []),
    ]
  },
  generate(ctx, s): Output {
    // One counter, found by its id; made here when the game has none.
    const own = ctx.def.vars.find(v => v.scope === 'shared' && v.id === s.counter)
    const count = own?.id ?? ctx.id('vars', 'round')
    // The last round, where an end rule names one: no round starts after it.
    const last = Math.min(...validBlocks(ctx.def).filter(b => b.kind === 'end.reach' && b.set.value === count).map(b => int(b.set, 'n', 4)))
    const back = s.back === false ? '' : goingBack(ctx.def).map(g => g.back).join('')
    const again = doneRuleOf(ctx.def) ? `foreach (p in players) {\n  p.${DONE} = false;\n}\norder = players;\nif (current == null) {\n  current = first(players);\n}\n` : ''
    return {
      ...(own ? {} : { vars: [{ id: count, label: 'Round', scope: 'shared' as const, initial: 1, show: true }] }),
      rules: [
        { id: ctx.id('rules', 'newRound'), on: 'always', if: `${roundOver(s)}${Number.isFinite(last) ? ` and ${count} < ${last}` : ''}`, do: `${back}${again}${count} += 1;\nlog("Round " + str(${count}) + ".");\nif (not any(order, p => canAct(p))) {\n  ${stuck(ctx).replace(/\n/g, '\n  ')}\n}` },
        skipRule(ctx, ' and any(order, p => canAct(p))'),
      ],
    }
  },
}

/** The boards with spaces to line up on. */
export const lineBoards = (d: GameDefinition): { id: string; label?: string }[] => (d.boards ?? []).filter(b => b.generate?.kind === 'grid' || b.generate?.kind === 'hex')
const boardQ = (list: { id: string; label?: string }[], s: Settings): Question => ({ id: 'board', label: 'Board', kind: 'choice', options: opts(list), default: str(s, 'board') })

export const endLine: BlockKind = {
  kind: 'end.line', group: 'end', title: 'In a row', icon: '\u22EF', tip: 'A player with enough pieces in a row wins', derived: true,
  start: d => (lineBoards(d).length === 0 ? { reason: 'Add a grid or hex board first' } : playerPieces(d).length === 0 ? { reason: 'Add a piece each player has first' } : { set: { board: lineBoards(d)[0].id, n: 3 } }),
  controls: (d, s): Question[] => [{ id: 'n', label: 'In a row', kind: 'number', min: 2, max: 100, default: int(s, 'n', 3) }, boardQ(lineBoards(d), s)],
  generate(ctx, s): Output | { error: string } {
    if (!lineBoards(ctx.def).some(b => b.id === str(s, 'board'))) return { error: 'Pick a grid or hex board.' }
    const env = baseEnv(ctx.def)
    const blanks = { n: int(s, 'n', 3), board: ref(str(s, 'board')) }
    return { rules: [{ id: ctx.id('rules', 'inALine'), on: 'always', if: writePattern('anyLine', blanks, env), do: [cmd('endGame', writePattern('lineWinners', blanks, env))] }] }
  },
}

export const endFull: BlockKind = {
  kind: 'end.full', group: 'end', title: 'Is full', icon: '\u25A6', tip: 'The game ends when a board is full', derived: true,
  askWinner: true,
  start: d => (lineBoards(d).length === 0 ? { reason: 'Add a grid or hex board first' } : { set: { board: lineBoards(d)[0].id } }),
  controls: (d, s): Question[] => [boardQ(lineBoards(d), s)],
  generate(ctx, s): Output | { error: string } {
    if (!lineBoards(ctx.def).some(b => b.id === str(s, 'board'))) return { error: 'Pick a grid or hex board.' }
    return { rules: [{ id: ctx.id('rules', 'boardIsFull'), on: 'always', if: writePattern('full', { board: ref(str(s, 'board')) }, baseEnv(ctx.def)), do: [cmd('endGame', ctx.winnerFn ? call(ctx.winnerFn) : { op: 'list', items: [] })] }] }
  },
}

export const END_KINDS: BlockKind[] = [endEmpty, endReach, endTurns, endFinished, endAll, endNobody, round, endLine, endFull]
