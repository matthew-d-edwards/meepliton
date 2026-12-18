import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../scripts/exampleGames'
import type { GameDefinition } from '../../engine/types'
import { absentSections, stripAbsent, withSections } from './withSections'

const raw = (x: unknown): GameDefinition => x as GameDefinition

describe('withSections', () => {
  it('fills the lists an add-on leaves out', () => {
    const d = withSections(raw({ schemaVersion: 4, meta: { name: 'x' }, extends: 'example-pig' }))
    expect(d.components).toEqual([])
    expect(d.zones).toEqual([])
    expect(d.vars).toEqual([])
    expect(d.phases).toEqual([])
    expect(d.actions).toEqual([])
  })
  it('keeps a full definition as it is', () => {
    const full = raw({ schemaVersion: 4, meta: { name: 'x' }, components: [], zones: [], vars: [], phases: [], actions: [] })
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
    const d = withSections(raw({ schemaVersion: 4, meta: { name: 'x' } }))
    const edited = { ...d, vars: [{ id: 'a' }] } as unknown as GameDefinition
    const out = stripAbsent(edited, ['vars', 'zones'])
    expect(out.vars).toHaveLength(1)
    expect('zones' in out).toBe(false)
  })
})

describe('withSections edge cases', () => {
  it('treats a list that is not an array as missing, and replaces it with an empty one', () => {
    const d = raw({ schemaVersion: 4, meta: { name: 'x' }, components: [], zones: null, vars: {}, phases: [], actions: 'no' })
    expect(absentSections(d)).toEqual(['zones', 'vars', 'actions'])
    const out = withSections(d)
    expect(out.zones).toEqual([])
    expect(out.vars).toEqual([])
    expect(out.actions).toEqual([])
  })
  it('does not change the definition it was given, and keeps lists already there', () => {
    const d = raw({ schemaVersion: 4, meta: { name: 'x' }, zones: [{ id: 'z' }] })
    const before = JSON.stringify(d)
    const out = withSections(d)
    expect(JSON.stringify(d)).toBe(before)
    expect(out.zones).toEqual([{ id: 'z' }])
    expect(out).not.toBe(d)
  })
  it('lists the missing lists in the fixed order', () => {
    expect(absentSections(raw({ schemaVersion: 4, meta: { name: 'x' } }))).toEqual(['components', 'zones', 'vars', 'phases', 'actions'])
  })
  it('stripAbsent returns the same object when nothing was absent or nothing is empty any more', () => {
    const d = raw({ schemaVersion: 4, meta: { name: 'x' }, vars: [{ id: 'a' }] })
    expect(stripAbsent(d, [])).toBe(d)
    expect(stripAbsent(d, ['vars'])).toBe(d)
  })
  it('stripAbsent never drops a list that was not marked absent, even when empty', () => {
    const d = raw({ schemaVersion: 4, meta: { name: 'x' }, vars: [], zones: [] })
    const out = stripAbsent(d, ['vars'])
    expect('vars' in out).toBe(false)
    expect(out.zones).toEqual([])
  })
})
