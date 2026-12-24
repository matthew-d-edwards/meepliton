import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../engine/types'
import { editKey, firstChange } from './useHistory'

const def = { zones: [{ id: 'deck', label: 'Draw pile', scope: 'shared' }] } as unknown as GameDefinition
const withZone = (patch: Record<string, unknown>): GameDefinition => ({ ...def, zones: [{ ...def.zones[0], ...patch }] }) as GameDefinition

describe('one edit, one undo step', () => {
  it('names where two games first differ', () => {
    expect(firstChange(def, def)).toBe('')
    expect(firstChange(def, withZone({ scope: 'player' }))).toBe('zones.0.scope')
  })
  it('typing in one field keeps one key; another field or control is another step', () => {
    const a = editKey('place:0', def, withZone({ label: 'K' }))
    expect(editKey('place:0', withZone({ label: 'K' }), withZone({ label: 'Ke' }))).toBe(a)
    expect(editKey('place:0', withZone({ label: 'Ke' }), withZone({ label: 'Ke', scope: 'player' }))).not.toBe(a)
  })
  it('every change to the game goes through the one door (StudioPage commit) and so is one history entry', () => {
    const files = import.meta.glob('./**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const bypass = Object.entries(files).filter(([f, src]) => !/\.test\.|(StudioPage\.tsx|useDefinitionEditor\.ts)$/.test(f) && /replaceDefinition|setDefinition\(|history\.(push|reset|jump)/.test(src)).map(([f]) => f)
    expect(bypass).toEqual([])
  })
})
