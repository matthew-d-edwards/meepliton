import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../engine/types'
import { isBlankTemplate } from './recipes'

// What "New game" makes: a name, a player range and one empty stage.
const blank = (): GameDefinition => ({
  schemaVersion: 5, meta: { name: 'X', minPlayers: 2, maxPlayers: 4, teams: 'none' }, components: [], zones: [], vars: [], functions: [], setup: '',
  phases: [{ id: 'play', label: 'Play', active: 'current', prompt: '', actions: [] }], actions: [], view: {},
} as unknown as GameDefinition)

describe('a blank game', () => {
  it('is blank', () => {
    expect(isBlankTemplate(blank())).toBe(true)
  })
  it('stops being blank once it has a move, a description or a piece', () => {
    expect(isBlankTemplate({ ...blank(), meta: { ...blank().meta, description: 'x' } })).toBe(false)
    expect(isBlankTemplate({ ...blank(), actions: [{ id: 'a', label: 'A', params: [], require: [], effect: '' }] } as GameDefinition)).toBe(false)
    expect(isBlankTemplate({ ...blank(), components: [{ id: 'c', zone: 'z', count: 1 }] } as GameDefinition)).toBe(false)
  })
})
