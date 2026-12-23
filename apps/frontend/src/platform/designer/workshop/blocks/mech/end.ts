// "Ends when" tiles. Each one writes whole rules that end the game: standing (`on: always`), or after a move (`on: acted`) for "becomes empty", which a place that starts empty must not trigger before anything was dealt.
import type { GameDefinition } from '../../../../../engine/types'
import type { Question } from '../types'
import { andJoin, cmd, not, ref } from '../../sentence/ast'
import { baseEnv } from '../../sentence/env'
import { writePattern } from '../../sentence/patterns'
import { findTotal } from '../../total'
import { keepOf, KEEP, wantsMore } from './keepRule'
import { nobodyActs } from '../turn'
import { int, labelOf, mine, opts, pickZone, shared, str, strs, tellingProp, text, yesno } from './kit'
import { MOVE } from './move'
import { dieSets } from '../../sentence/dice'
import type { BlockKind, GenCtx, Output, Settings } from '../types'

/** Values each player has that a number can be read from. */
export const playerValues = (d: GameDefinition): { id: string; label?: string }[] => (d.vars ?? []).filter(v => v.scope === 'player' && (v.type === undefined || v.type === 'number' || v.type === 'any'))

/** The end script: a log line, then the winner (the winner block's function, else the default the tile offers). */
function ending(ctx: GenCtx, lead: string, fallback: string): string {
  const winners = ctx.winnerFn ? `${ctx.winnerFn}()` : fallback
  return `${lead}endGame(${winners});`
}

export const endPile: BlockKind = {
  kind: 'end.pile', group: 'end', title: 'Is empty', icon: '\u25A4', tip: 'The game ends when a shared place has no pieces left', derived: true,
  askWinner: true,
  line: (d, s) => `${labelOf(d.zones ?? [], str(s, 'place'))} is empty`,
  start: d => (shared(d).length === 0 ? { reason: 'Add a shared place first' } : { set: { place: pickZone(shared(d), /deck|draw|pile|stock/i) } }),
  controls: (d, s): Question[] => [{ id: 'place', label: 'Place', kind: 'choice', options: opts(shared(d)), default: str(s, 'place') }],
  generate(ctx, s): Output | { error: string } {
    const z = str(s, 'place')
    if (!(ctx.def.zones ?? []).some(x => x.id === z)) return { error: 'Pick a place that exists.' }
    const label = labelOf(ctx.def.zones ?? [], z)
    return { rules: [{ id: ctx.id('rules', 'pileEmpty'), on: 'acted', if: `count(${z}) == 0`, do: ending(ctx, `log(${text(`${label} is empty.`)});\n`, '[me]') }] }
  },
}

export const endHand: BlockKind = {
  kind: 'end.hand', group: 'end', title: 'Is empty', icon: '\u25AD', tip: 'The game ends when a player (or every player) has nothing left in a place of their own', derived: true,
  line: (d, s) => `${s.all === true ? 'Every' : 'A player\u2019s'} ${labelOf(d.zones ?? [], str(s, 'place'))} is empty`,
  winsBy: (d, s) => (s.all === true ? '' : `the player whose ${labelOf(d.zones ?? [], str(s, 'place'))} is empty`),
  start: d => (mine(d).length === 0 ? { reason: 'Add a place for each player first' } : { set: { place: pickZone(mine(d), /hand/i) } }),
  controls: (d, s): Question[] => [{ id: 'place', label: 'Place', kind: 'choice', options: opts(mine(d)), default: str(s, 'place') }, { id: 'all', label: 'Every player\u2019s is empty', kind: 'yesno', default: s.all === true }],
  generate(ctx, s): Output | { error: string } {
    const z = str(s, 'place')
    if (!(ctx.def.zones ?? []).some(x => x.id === z)) return { error: 'Pick a place that exists.' }
    const label = labelOf(ctx.def.zones ?? [], z).toLowerCase()
    // Every player's (a round played out): nobody wins by it, the winner is said separately.
    if (s.all === true) return { rules: [{ id: ctx.id('rules', 'handsEmpty'), on: 'acted', if: `all(players, p => count(p.${z}) == 0)`, do: ending(ctx, `log(${text(`Every ${label} is empty.`)});\n`, '[]') }] }
    const done = `filter(players, p => count(p.${z}) == 0)`
    return {
      rules: [{
        id: ctx.id('rules', 'handEmpty'), on: 'acted', if: `any(players, p => count(p.${z}) == 0)`,
        do: `var emptied = ${done};\n${ending(ctx, `log(first(emptied).name + ${text(` has no ${label} left.`)});\n`, 'emptied')}`,
      }],
    }
  },
}

export const endReach: BlockKind = {
  kind: 'end.reach', group: 'end', title: 'Reaches a number', icon: '\u2691', tip: 'The game ends when a player\u2019s value reaches a number', derived: true,
  winsBy: (d, s) => `the player who reaches ${int(s, 'n', 10)} ${labelOf(d.vars ?? [], str(s, 'value')).toLowerCase()}`,
  start: d => (playerValues(d).length === 0 ? { reason: 'Add a value for each player first' } : { set: { value: pickZone(playerValues(d), /score|point/i), n: 10 } }),
  controls: (d, s): Question[] => [
    { id: 'value', label: 'Value', kind: 'choice', options: opts(playerValues(d)), default: str(s, 'value') },
    { id: 'n', label: 'At least', kind: 'number', min: -1000000, max: 1000000, default: int(s, 'n', 10) },
  ],
  generate(ctx, s): Output | { error: string } {
    const v = str(s, 'value'); const n = int(s, 'n', 10)
    if (!(ctx.def.vars ?? []).some(x => x.id === v && x.scope === 'player')) return { error: 'Pick a value that exists.' }
    // The number is said once, in the condition. The winner and the log line read the player's own value, so nothing can disagree with it.
    return {
      rules: [{
        id: ctx.id('rules', 'reachesTarget'), on: 'always', if: `any(players, p => p.${v} >= ${n})`,
        do: `var reached = [maxBy(players, p => p.${v})];\n${ending(ctx, `log(first(reached).name + " reaches " + str(first(reached).${v}) + ".");\n`, 'reached')}`,
      }],
    }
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

export const endKeep: BlockKind = {
  kind: 'end.keep', group: 'end', title: 'Stops drawing', icon: '\u21E9', tip: 'The game ends when a place that keeps drawing has finished', derived: true,
  askWinner: true,
  start: d => (keeping(d).length === 0 ? { reason: 'Add Keep drawing first' } : { set: { place: keeping(d)[0].id } }),
  controls: (d, s): Question[] => [{ id: 'place', label: 'Place', kind: 'choice', options: opts(keeping(d)), default: str(s, 'place') }],
  generate(ctx, s): Output | { error: string } {
    const z = str(s, 'place')
    const k = keepOf(ctx.def, z)
    if (!k || k.set.when !== 'done') return { error: 'Pick a place that keeps drawing.' }
    const total = findTotal(ctx.def, { place: z, prop: String(k.set.prop ?? '') })
    if (!total) return { error: 'The total it keeps is gone.' }
    const more = wantsMore(String(k.set.from), int(k.set, 'n', 1), total.id)
    return { rules: [{ id: ctx.id('rules', 'stopsDrawing'), on: 'always', if: andJoin([nobodyActs(), not(more)]), do: ending(ctx, `log(${text(`${labelOf(ctx.def.zones ?? [], z)} has finished drawing.`)});\n`, '[]') }] }
  },
}

/** The game ends the moment the last player is done (a round of stands and busts), when nothing else has to happen first. */
export const endDone: BlockKind = {
  kind: 'end.done', group: 'end', title: 'Everyone is finished for this round', icon: '\u2713', tip: 'The game ends when every player is finished for the round', derived: true,
  askWinner: true,
  start: () => ({ set: {} }),
  controls: (): Question[] => [],
  generate(ctx): Output {
    return { rules: [{ id: ctx.id('rules', 'whenEveryoneIsFinishedForThisRound'), on: 'turn', if: nobodyActs(), do: ending(ctx, `log(${text('Everyone is finished for this round.')});\n`, '[]') }] }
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
  kind: 'end.all', group: 'end', title: 'All pieces there', icon: '\u2302', tip: 'A player wins when all their pieces are in one place', derived: true,
  winsBy: (d, s) => `the player whose ${oneOf(str(s, 'piece'))}s are all on ${labelOf(goals(d), str(s, 'place'))}`,
  start: d => {
    const piece = playerPieces(d)[0]
    const place = goals(d)[0]
    return piece && place ? { set: { piece: piece.id, place: place.id } } : { reason: 'Add a piece each player has first' }
  },
  controls: (d, s): Question[] => [{ id: 'piece', label: 'All of a player\u2019s', kind: 'choice', options: opts(playerPieces(d)), default: str(s, 'piece') }, { id: 'place', label: 'Are on', kind: 'choice', options: opts(goals(d)), default: str(s, 'place') }],
  generate(ctx, s): Output | { error: string } {
    const comp = ctx.def.components.find(c => c.id === str(s, 'piece') && c.scope === 'player')
    const goal = goals(ctx.def).find(g => g.id === str(s, 'place'))
    if (!comp || !goal) return { error: 'Pick a piece and a place.' }
    const track = (ctx.def.boards ?? []).some(b => b.id === goal.id)
    const zone = ctx.def.zones.find(z => z.id === goal.id)
    const there = track ? `space(${goal.id}, str(count(spaces(${goal.id})) - 1))` : zone?.scope === 'player' ? `p.${goal.id}` : goal.id
    // Another kind of piece in the same place is told apart by a fixed value.
    const kind = tellingProp(ctx.def, comp)
    const home = `count(${there}, x => x.owner == p${kind ? ` and x.${kind[0]} == ${text(kind[1] as string)}` : ''}) == ${comp.count ?? 1}`
    return { rules: [{ id: ctx.id('rules', 'allPiecesThere'), on: 'always', if: `any(players, p => ${home})`, do: `var there = filter(players, p => ${home});\n${ending(ctx, `log(first(there).name + ${text(` has every ${oneOf(comp.id)} there.`)});\n`, 'there')}` }] }
  },
}

/** Where moved pieces go back to at a new round: each kind of piece that moves, the places it can have gone to and where it started. */
function goingBack(d: GameDefinition): { back: string; home: string }[] {
  const dice = dieSets(d).map(x => x.id)
  const kinds = (d.components ?? []).filter(c => !dice.includes(c.id))
  return kinds.flatMap(c => {
    const home = d.zones.find(z => z.id === c.zone)
    const moves = (d.builder?.blocks ?? []).filter(b => b.kind === MOVE && b.set.piece === c.id)
    const gone = [...new Set(moves.flatMap(b => [String(b.set.to), ...strs(b.set, 'also')]))].filter(id => id !== c.zone && d.zones.some(z => z.id === id && z.scope === 'shared'))
    if (!home || gone.length === 0) return []
    const all = `flatten([${gone.join(', ')}])`
    // With several kinds about, only this one goes back here.
    const these = kinds.length > 1 ? `filter(${all}, x => x.kind == ${text(c.id)})` : all
    return [{ back: `foreach (x in ${these}) {\n  move(x, ${home.scope === 'player' ? `x.owner.${home.id}` : home.id});\n}\n`, home: home.label || home.id }]
  })
}

/** Whoever has no move is skipped. When nobody has one, the game ends or a new round starts (`canAct`, format reference 13.7). */
export const endNobody: BlockKind = {
  kind: 'end.nobody', group: 'end', title: 'Nobody can do anything', icon: '\u2298', tip: 'Anyone with no move is skipped', derived: true,
  askWinner: true,
  line: (_d, s) => (s.again !== true ? 'Nobody can do anything' : `Nobody can do anything: a new round${s.count === false || !int(s, 'rounds', 0) ? '' : `, ends after round ${int(s, 'rounds', 0)}`}`),
  start: () => ({ set: {} }),
  controls: (d, s): Question[] => {
    const again: Question = { id: 'again', label: 'Then', kind: 'choice', look: 'buttons', default: '', options: [{ value: '', label: 'The game ends', set: { again: false } }, { value: 'again', label: 'A new round starts', set: { again: true } }] }
    if (s.again !== true) return [again]
    const homes = goingBack(d).map(g => g.home).join(', ')
    return [again, ...(homes ? [yesno('back', `Pieces go back to ${homes}`, true)] : []), yesno('count', 'Round goes up by 1', true), ...(s.count === false ? [] : [{ id: 'rounds', label: 'Ends after round', kind: 'number' as const, min: 1, max: 40, default: int(s, 'rounds', 0) || null }])]
  },
  generate: (ctx, s) => {
    const nobody = 'not any(order, p => canAct(p))'
    const skip = { id: ctx.id('rules', 'skipWhoCannot'), on: 'always' as const, if: 'current != null and not canAct(current)', do: `log(current.name + ${text(' cannot move.')});\ncurrent = next(current);` }
    const over = (test: string) => ({ id: ctx.id('rules', 'nobodyCanAct'), on: 'always' as const, if: test, do: ending(ctx, `log(${text('Nobody can do anything.')});\n`, '[]') })
    if (s.again !== true) return { rules: [over(nobody), skip] }
    // A number the designer already called Round is the counter: one counter, one box.
    const own = ctx.def.vars.find(v => v.scope === 'shared' && /^round$/i.test(v.label || v.id))
    const round = s.count === false ? null : own?.id ?? ctx.id('vars', 'round')
    // Blank until typed: no last round yet.
    const rounds = int(s, 'rounds', 0)
    const last = rounds + Number(own?.initial ?? 1) - 1
    const back = s.back === false ? '' : goingBack(ctx.def).map(g => g.back).join('')
    return {
      ...(round && !own ? { vars: [{ id: round, label: 'Round', scope: 'shared' as const, initial: 1, show: true }] } : {}),
      // The end comes first, or a new round would start after the last one.
      rules: [
        ...(round && rounds ? [over(`${nobody} and ${round} >= ${last}`)] : []),
        { id: ctx.id('rules', 'newRound'), on: 'always', if: nobody, do: `${back}${round ? `${round} += 1;\nlog("Round " + str(${round}) + ".");` : 'log("A new round.");'}` },
        skip,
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
  kind: 'end.full', group: 'end', title: 'Is full', icon: '\u25A6', tip: 'The game ends with no winner when a board is full', derived: true,
  start: d => (lineBoards(d).length === 0 ? { reason: 'Add a grid or hex board first' } : { set: { board: lineBoards(d)[0].id } }),
  controls: (d, s): Question[] => [boardQ(lineBoards(d), s)],
  generate(ctx, s): Output | { error: string } {
    if (!lineBoards(ctx.def).some(b => b.id === str(s, 'board'))) return { error: 'Pick a grid or hex board.' }
    return { rules: [{ id: ctx.id('rules', 'boardIsFull'), on: 'always', if: writePattern('full', { board: ref(str(s, 'board')) }, baseEnv(ctx.def)), do: [cmd('endGame', { op: 'list', items: [] })] }] }
  },
}

export const END_KINDS: BlockKind[] = [endPile, endHand, endReach, endTurns, endKeep, endDone, endAll, endNobody, endLine, endFull]
