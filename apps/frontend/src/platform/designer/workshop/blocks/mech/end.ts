// "Ends when" tiles. Each one writes whole rules that end the game: standing (`on: always`), or after a move (`on: acted`) for "becomes empty", which a place that starts empty must not trigger before anything was dealt.
import type { GameDefinition } from '../../../../../engine/types'
import type { Question } from '../types'
import { andJoin, not } from '../../sentence/ast'
import { findTotal } from '../../total'
import { keepOf, KEEP, wantsMore } from './keepRule'
import { nobodyActs } from '../turn'
import type { BlockKind, GenCtx, Output, Settings } from '../types'

export const optionsOf = (list: { id: string; label?: string }[]): { value: string; label: string }[] => list.map(x => ({ value: x.id, label: x.label || x.id }))
export const sharedPlaces = (d: GameDefinition): { id: string; label?: string }[] => (d.zones ?? []).filter(z => z.scope === 'shared')
export const playerPlaces = (d: GameDefinition): { id: string; label?: string }[] => (d.zones ?? []).filter(z => z.scope === 'player')
/** Values each player has that a number can be read from. */
export const playerValues = (d: GameDefinition): { id: string; label?: string }[] => (d.vars ?? []).filter(v => v.scope === 'player' && (v.type === undefined || v.type === 'number' || v.type === 'any'))

const str = (s: Settings, k: string): string => String(s[k] ?? '')
const num = (s: Settings, k: string, d: number): number => { const v = Number(s[k]); return Number.isFinite(v) ? Math.trunc(v) : d }
const text = (s: string): string => JSON.stringify(s)
const labelOf = (list: { id: string; label?: string }[], id: string): string => list.find(x => x.id === id)?.label || id

/** The end script: a log line, then the winner (the winner block's function, else the default the tile offers). */
function ending(ctx: GenCtx, lead: string, fallback: string): string {
  const winners = ctx.winnerFn ? `${ctx.winnerFn}()` : fallback
  return `${lead}endGame(${winners});`
}

const pick = (_d: GameDefinition, list: { id: string }[], pref: RegExp): string => (list.find(x => pref.test(x.id)) ?? list[0])?.id ?? ''

export const endPile: BlockKind = {
  kind: 'end.pile', group: 'end', title: 'Is empty', icon: '\u25A4', tip: 'The game ends when a shared place has no pieces left', derived: true,
  askWinner: true,
  line: (d, s) => `${labelOf(d.zones ?? [], str(s, 'place'))} is empty`,
  start: d => (sharedPlaces(d).length === 0 ? { reason: 'Add a shared place first' } : { set: { place: pick(d, sharedPlaces(d), /deck|draw|pile|stock/i) } }),
  controls: (d, s): Question[] => [{ id: 'place', label: 'Place', kind: 'choice', options: optionsOf(sharedPlaces(d)), default: str(s, 'place') }],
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
  start: d => (playerPlaces(d).length === 0 ? { reason: 'Add a place for each player first' } : { set: { place: pick(d, playerPlaces(d), /hand/i) } }),
  controls: (d, s): Question[] => [{ id: 'place', label: 'Place', kind: 'choice', options: optionsOf(playerPlaces(d)), default: str(s, 'place') }, { id: 'all', label: 'Every player\u2019s is empty', kind: 'yesno', default: s.all === true }],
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
  winsBy: (d, s) => `the player who reaches ${num(s, 'n', 10)} ${labelOf(d.vars ?? [], str(s, 'value')).toLowerCase()}`,
  start: d => (playerValues(d).length === 0 ? { reason: 'Add a value for each player first' } : { set: { value: pick(d, playerValues(d), /score|point/i), n: 10 } }),
  controls: (d, s): Question[] => [
    { id: 'value', label: 'Value', kind: 'choice', options: optionsOf(playerValues(d)), default: str(s, 'value') },
    { id: 'n', label: 'At least', kind: 'number', min: -1000000, max: 1000000, default: num(s, 'n', 10) },
  ],
  generate(ctx, s): Output | { error: string } {
    const v = str(s, 'value'); const n = num(s, 'n', 10)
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
  controls: (_d, s): Question[] => [{ id: 'n', label: 'Turns', kind: 'number', min: 1, max: 10000, default: num(s, 'n', 20) }],
  generate(ctx, s): Output | { error: string } {
    const n = Math.max(1, num(s, 'n', 20))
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
  controls: (d, s): Question[] => [{ id: 'place', label: 'Place', kind: 'choice', options: optionsOf(keeping(d)), default: str(s, 'place') }],
  generate(ctx, s): Output | { error: string } {
    const z = str(s, 'place')
    const k = keepOf(ctx.def, z)
    if (!k || k.set.when !== 'done') return { error: 'Pick a place that keeps drawing.' }
    const total = findTotal(ctx.def, { place: z, prop: String(k.set.prop ?? '') })
    if (!total) return { error: 'The total it keeps is gone.' }
    const more = wantsMore(String(k.set.from), num(k.set, 'n', 17), total.id)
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
  controls: (d, s): Question[] => [{ id: 'piece', label: 'All of a player\u2019s', kind: 'choice', options: optionsOf(playerPieces(d)), default: str(s, 'piece') }, { id: 'place', label: 'Are on', kind: 'choice', options: optionsOf(goals(d)), default: str(s, 'place') }],
  generate(ctx, s): Output | { error: string } {
    const comp = ctx.def.components.find(c => c.id === str(s, 'piece') && c.scope === 'player')
    const goal = goals(ctx.def).find(g => g.id === str(s, 'place'))
    if (!comp || !goal) return { error: 'Pick a piece and a place.' }
    const track = (ctx.def.boards ?? []).some(b => b.id === goal.id)
    const zone = ctx.def.zones.find(z => z.id === goal.id)
    const there = track ? `space(${goal.id}, str(count(spaces(${goal.id})) - 1))` : zone?.scope === 'player' ? `p.${goal.id}` : goal.id
    // Another kind of piece in the same place is told apart by a fixed value.
    const kind = Object.entries(comp.props ?? {}).find(([k, v]) => ctx.def.components.every(o => o === comp || o.props?.[k] !== v))
    const home = `count(${there}, x => x.owner == p${kind ? ` and x.${kind[0]} == ${text(kind[1] as string)}` : ''}) == ${comp.count ?? 1}`
    return { rules: [{ id: ctx.id('rules', 'allPiecesThere'), on: 'always', if: `any(players, p => ${home})`, do: `var there = filter(players, p => ${home});\n${ending(ctx, `log(first(there).name + ${text(` has every ${oneOf(comp.id)} there.`)});\n`, 'there')}` }] }
  },
}

/** Whoever has no move is skipped, and the game ends when nobody has one (`canAct`, format reference 13.7). */
export const endNobody: BlockKind = {
  kind: 'end.nobody', group: 'end', title: 'Nobody can do anything', icon: '\u2298', tip: 'Anyone with no move is skipped; the game ends when nobody has one', derived: true,
  askWinner: true,
  start: () => ({ set: {} }),
  controls: (): Question[] => [],
  generate: ctx => ({
    rules: [
      { id: ctx.id('rules', 'nobodyCanAct'), on: 'always', if: 'not any(order, p => canAct(p))', do: ending(ctx, `log(${text('Nobody can do anything.')});\n`, '[]') },
      { id: ctx.id('rules', 'skipWhoCannot'), on: 'always', if: 'current != null and not canAct(current)', do: `log(current.name + ${text(' cannot move.')});\ncurrent = next(current);` },
    ],
  }),
}

export const END_KINDS: BlockKind[] = [endPile, endHand, endReach, endTurns, endKeep, endDone, endAll, endNobody]
