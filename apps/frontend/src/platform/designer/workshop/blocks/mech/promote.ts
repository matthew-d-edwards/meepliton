// Promote: a rule on arrival (no player acts). A piece that reaches the far row gets a yes/no value switched on.
// The text reads like the example game checkers.
import type { BlockKind } from '../types'
import { opts, str, tellingProp } from './kit'
import { boardKindOf, stepBoards, togglesOf } from './move'
import type { ComponentSet, GameDefinition } from '../../../../../engine/types'

/** The test for this kind among what is on a board, when there are others. */
export function kindTest(def: GameDefinition, comp: ComponentSet, v: string): string {
  const k = (def.components ?? []).length < 2 ? undefined : tellingProp(def, comp)
  return k ? ` and ${v}.${k[0]} == ${JSON.stringify(k[1])}` : ''
}

export const promoteKind: BlockKind = {
  kind: 'verb.promote', group: 'verb', title: 'Promote', icon: '\u265B', tip: 'A piece that reaches the far row gets a yes/no value switched on',
  start(d, who) {
    const board = stepBoards(d)[0]
    const comp = (d.components ?? []).find(c => c.scope === 'player' && togglesOf(c).length > 0 && (!who?.piece || c.id === who.piece))
    if (!board) return { reason: 'Add a grid or hex board first' }
    if (!comp) return { reason: 'Give a player piece a yes/no value first' }
    return { set: { piece: comp.id, board: board.id, flag: togglesOf(comp)[0] } }
  },
  controls(d, s) {
    const comp = d.components.find(c => c.id === str(s, 'piece'))
    return [
      { id: 'piece', label: 'Piece', kind: 'choice', options: opts((d.components ?? []).filter(c => c.scope === 'player')), default: str(s, 'piece') },
      { id: 'board', label: 'Board', kind: 'choice', options: opts(stepBoards(d)), default: str(s, 'board') },
      { id: 'flag', label: 'Reaching the far row sets', kind: 'choice', options: togglesOf(comp).map(t => ({ value: t, label: t })), default: str(s, 'flag') },
    ]
  },
  generate(ctx, s) {
    const comp = ctx.def.components.find(c => c.id === str(s, 'piece'))
    const board = (ctx.def.boards ?? []).find(b => b.id === str(s, 'board'))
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
