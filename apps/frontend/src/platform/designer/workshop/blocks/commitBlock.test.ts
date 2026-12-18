import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameDefinition, Stmt } from '../../../../engine/types'
import type { ModelResult } from './blockModel'
import { SETUP_TEXT } from './blockModel'

// A plain function (not a spy), so a rejected promise is not also tracked by the mock library, which reports it as unhandled.
const reader = vi.hoisted(() => ({ calls: [] as string[], impl: (_t: string): Promise<unknown> => Promise.resolve(null) }))
vi.mock('../boardEdit/placing', () => ({ setupSteps: (t: string) => { reader.calls.push(t); return reader.impl(t) } }))
import { UNREADABLE_SETUP, commitBlock } from './commitBlock'

type Cmd = (d: GameDefinition) => { def: GameDefinition; message: string } | null
const flush = (): Promise<void> => new Promise(r => setTimeout(r, 0))

/** A tiny stand-in for the workshop: `commit` runs the command on the current definition and keeps the result. */
function workshop(def: GameDefinition) {
  const state = { def, commits: [] as string[], said: [] as string[] }
  const ws = {
    get def() { return state.def },
    announce: (m: string) => { state.said.push(m) },
    commit: (label: string, cmd: Cmd): boolean => {
      const r = cmd(state.def)
      if (!r) return false
      state.def = r.def
      state.commits.push(label)
      return true
    },
  }
  return { ws, state }
}
const base = (setup: unknown): GameDefinition => ({ schemaVersion: 1, meta: { name: 'T' }, components: [], zones: [], vars: [], actions: [], phases: [], setup }) as unknown as GameDefinition
const SAY: Stmt[] = [{ op: 'do', fn: 'log', args: [{ op: 'lit', value: 'hi' }] }]

beforeEach(() => { reader.calls.length = 0; reader.impl = () => Promise.resolve(null) })

describe('commitBlock', () => {
  it('commits at once when the block can be added', () => {
    const { ws, state } = workshop(base([]))
    const ok = commitBlock(ws, 'Add', d => ({ def: { ...d, meta: { ...d.meta, name: 'Changed' } }, message: 'Done' }))
    expect(ok).toBe(true)
    expect(state.def.meta.name).toBe('Changed')
    expect(state.commits).toEqual(['Add'])
    expect(reader.calls).toEqual([])
  })
  it('announces an error that is not about text start steps, and changes nothing', () => {
    const { ws, state } = workshop(base([]))
    const ok = commitBlock(ws, 'Add', () => ({ error: 'No room.' }))
    expect(ok).toBe(false)
    expect(state.said).toEqual(['No room.'])
    expect(state.commits).toEqual([])
    expect(reader.calls).toEqual([])
  })
  it('does not read the text when the start steps are already steps', () => {
    const { ws, state } = workshop(base([]))
    const ok = commitBlock(ws, 'Add', () => ({ error: SETUP_TEXT }))
    expect(ok).toBe(false)
    expect(reader.calls).toEqual([])
    expect(state.said).toEqual([])
  })
  it('reads the start text into steps, then adds the block in a second commit', async () => {
    reader.impl = () => Promise.resolve(SAY)
    const { ws, state } = workshop(base('log("hi");'))
    const seen: unknown[] = []
    const fn = (d: GameDefinition): ModelResult => {
      seen.push(d.setup)
      return Array.isArray(d.setup) ? { def: { ...d, setup: [...d.setup, ...SAY] }, message: 'Added' } : { error: SETUP_TEXT }
    }
    expect(commitBlock(ws, 'Add', fn)).toBe(true)
    expect(state.commits).toEqual([])
    await flush()
    expect(reader.calls).toEqual(['log("hi");'])
    expect(state.commits).toEqual(['Add'])
    expect(state.def.setup).toHaveLength(2)
    expect(seen[0]).toBe('log("hi");')
    expect(state.said).toEqual([])
  })
  it('tells the designer when the text cannot be read, and changes nothing', async () => {
    reader.impl = () => Promise.resolve(null)
    const { ws, state } = workshop(base('what is this'))
    expect(commitBlock(ws, 'Add', () => ({ error: SETUP_TEXT }))).toBe(true)
    await flush()
    expect(state.said).toEqual([UNREADABLE_SETUP])
    expect(state.commits).toEqual([])
    expect(state.def.setup).toBe('what is this')
  })
  it('tells the designer when reading the text fails outright', async () => {
    reader.impl = () => Promise.reject(new Error('offline'))
    const { ws, state } = workshop(base('log("hi");'))
    commitBlock(ws, 'Add', () => ({ error: SETUP_TEXT }))
    await flush()
    expect(state.said).toEqual([UNREADABLE_SETUP])
    expect(state.commits).toEqual([])
  })
  it('drops the second commit when the text changed while it was being read', async () => {
    let release: (s: Stmt[]) => void = () => undefined
    reader.impl = () => new Promise<Stmt[] | null>(r => { release = r })
    const { ws, state } = workshop(base('log("hi");'))
    commitBlock(ws, 'Add', () => ({ error: SETUP_TEXT }))
    state.def = base('log("edited meanwhile");')
    release(SAY)
    await flush()
    expect(state.commits).toEqual([])
    expect(state.def.setup).toBe('log("edited meanwhile");')
  })
  it('announces an error from the second try', async () => {
    reader.impl = () => Promise.resolve(SAY)
    const { ws, state } = workshop(base('log("hi");'))
    commitBlock(ws, 'Add', d => (Array.isArray(d.setup) ? { error: 'Too many.' } : { error: SETUP_TEXT }))
    await flush()
    expect(state.said).toEqual(['Too many.'])
    expect(state.commits).toEqual([])
  })
})
