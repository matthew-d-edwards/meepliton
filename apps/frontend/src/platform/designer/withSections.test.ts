import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../scripts/exampleGames'
import type { GameDefinition } from '../../engine/types'
import { absentSections, stripAbsent, withSections } from './withSections'

const raw = (x: unknown): GameDefinition => x as GameDefinition

describe('withSections', () => {
  it('fills the lists an add-on leaves out', () => {
    const d = withSections(raw({ schemaVersion: 1, meta: { name: 'x' }, extends: 'example-pig' }))
    expect(d.components).toEqual([])
    expect(d.zones).toEqual([])
    expect(d.vars).toEqual([])
    expect(d.phases).toEqual([])
    expect(d.actions).toEqual([])
  })
  it('keeps a full definition as it is', () => {
    const full = raw({ schemaVersion: 1, meta: { name: 'x' }, components: [], zones: [], vars: [], phases: [], actions: [] })
    expect(withSections(full)).toBe(full)
  })
  it('round-trips an add-on byte for byte when nothing was edited', () => {
    const pig = loadExampleFiles().get('pig-coin-rush') as GameDefinition
    const json = JSON.stringify(pig)
    const absent = absentSections(pig)
    expect(absent).toContain('vars')
    const opened = withSections(pig)
    expect(JSON.stringify(opened)).not.toBe(json)
    expect(JSON.stringify(stripAbsent(opened, absent))).toBe(json)
  })
  it('keeps a list that has since got something in it', () => {
    const d = withSections(raw({ schemaVersion: 1, meta: { name: 'x' } }))
    const edited = { ...d, vars: [{ id: 'a' }] } as unknown as GameDefinition
    const out = stripAbsent(edited, ['vars', 'zones'])
    expect(out.vars).toHaveLength(1)
    expect('zones' in out).toBe(false)
  })
})
