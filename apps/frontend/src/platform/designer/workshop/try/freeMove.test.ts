import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import type { PreviewResponse } from '../previewApi'
import { forPreview, freeType, withoutHidden } from './freeMove'

const game = { schemaVersion: 4, meta: { name: 'T' }, components: [], zones: [
  { id: 'pile', scope: 'shared', visibility: 'hidden' }, { id: 'hand', scope: 'player', visibility: 'owner' },
], vars: [], actions: [{ id: 'a', label: 'A', params: [], require: [], effect: [] }], phases: [{ id: 'play', actions: ['a'] }] } as unknown as GameDefinition

describe('a free move', () => {
  it('is a hidden move of the previewed copy, allowed in every stage, and never in the saved game', () => {
    const t = freeType('pile', 'hand')
    const { def, hidden } = forPreview(game, [{ action: { type: t } }])
    expect(hidden).toEqual([t])
    expect(def.phases[0].actions).toContain(t)
    expect(def.actions.find(a => a.id === t)?.effect).toBe('move(take(reverse(pile), 1), me.hand);')
    expect(game.actions).toHaveLength(1)
  })
  it('leaves a game with no free moves as it was (a stage with no moves still gets its to-do move)', () => {
    expect(forPreview(game, []).def).toBe(game)
    const empty = { ...game, phases: [{ id: 'play', actions: [] }] } as GameDefinition
    expect(forPreview(empty, []).def.actions).toHaveLength(2)
  })
  it('names a board\u2019s space with characters a move\u2019s name may have', () => {
    const t = freeType('hand', 'board@1,2')
    expect(t).toMatch(/^[A-Za-z0-9_]+$/)
    expect(forPreview(game, [{ action: { type: t } }]).def.actions.at(-1)?.effect).toBe('move(take(reverse(me.hand), 1), space(board, "1,2"));')
  })
  it('is not listed as something players can do', () => {
    const t = freeType('pile', 'hand')
    const r = { views: { 0: { legalActions: [{ type: t }, { type: 'a' }] } }, explain: [{ action: t }, { action: 'a' }], trace: [] } as unknown as PreviewResponse
    const out = withoutHidden(r, [t])
    expect(out.views['0'].legalActions.map(a => a.type)).toEqual(['a'])
    expect(out.explain?.map(e => e.action)).toEqual(['a'])
  })
})
