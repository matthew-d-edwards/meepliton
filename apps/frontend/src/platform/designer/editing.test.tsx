// @vitest-environment jsdom
// Editing while the server is slow or busy: what is sent, which revision it builds on, and when the designer is asked.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GameDefinition } from '../../engine/types'
import { Library } from './studio/Looks'
import { addAsset } from './studio/model/looks'
import { blank } from './studio/model/objects'
import { useDefinitionEditor, type DefinitionEditor } from './useDefinitionEditor'
import { useTry, type TryState } from './useTry'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const wait = (ms = 0) => act(() => new Promise<void>(done => setTimeout(done, ms)))
function show<T>(use: () => T): { now: () => T } {
  let value!: T
  const Probe = () => { value = use(); return null }
  act(() => createRoot(document.createElement('div')).render(<Probe />))
  return { now: () => value }
}
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = '' })

describe('saving', () => {
  it('keeps one save waiting, and builds on the revision a replaced picture answered with', async () => {
    const revisions: number[] = []
    let release = () => {}
    let revision = 3
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      if (init.method === 'GET') return json(200, { content: blank('g'), revision, myRole: 'owner' })
      if (init.method !== 'PUT') return json(200, { diagnostics: [] })
      revisions.push((JSON.parse(init.body as string) as { revision: number }).revision)
      if (revisions.length === 1) await new Promise<void>(done => { release = done })
      return json(200, { revision: ++revision, diagnostics: [] })
    }))
    const editor = show<DefinitionEditor>(() => useDefinitionEditor('g'))
    await wait()
    let all: Promise<unknown> = Promise.resolve()
    await act(async () => { all = Promise.all([editor.now().save(), editor.now().save(), editor.now().save(), editor.now().save()]) })
    await act(async () => { release(); await all })
    expect(revisions.length).toBeLessThanOrEqual(2)
    await act(async () => { await editor.now().moveOn(async () => ({ revision: ++revision })) })
    await act(async () => { await editor.now().save() })
    expect(revisions.at(-1)).toBe(revision - 1)
    expect(editor.now().saveState).toBe('saved')
  })
})

describe('Try it', () => {
  it('waits out a busy server without saying anything', async () => {
    let sent = 0
    vi.stubGlobal('fetch', vi.fn(async () => (sent++ === 0 ? json(429, { message: 'busy' }) : json(200, { views: {}, rejection: null, players: 2, diagnostics: [] }))))
    const def = blank('g') as unknown as GameDefinition
    const t = show<TryState>(() => useTry(def, true, 2))
    await wait(200)
    expect([sent, t.now().error]).toEqual([1, null])
    await wait(700)
    expect([sent, t.now().error, t.now().loading]).toEqual([2, null, false])
  })
})

describe('deleting a picture', () => {
  const def = addAsset(blank('g'), { name: 'star', id: 'a1' }).def
  const press = async (answer: object, yes = true) => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, answer)))
    const confirm = vi.fn(() => yes)
    vi.stubGlobal('confirm', confirm)
    const commit = vi.fn(), note = vi.fn()
    const host = document.body.appendChild(document.createElement('div'))
    act(() => createRoot(host).render(<Library def={def} gameId="g" commit={commit} onNote={note} />))
    await act(async () => { host.querySelector<HTMLButtonElement>('[aria-label="Delete picture star"]')!.click() })
    await wait()
    return { confirm, commit, note }
  }
  it('is refused with where it is used', async () => {
    const { commit, note, confirm } = await press({ uses: ['the cover', 'the backs'], usesCount: 2, mayBeUsedByRules: true })
    expect(note).toHaveBeenCalledWith('star is used by: the cover, the backs')
    expect([commit.mock.calls.length, confirm.mock.calls.length]).toEqual([0, 0])
  })
  it('asks once when rules may use it', async () => {
    const no = await press({ uses: [], usesCount: 0, mayBeUsedByRules: true }, false)
    expect(no.confirm).toHaveBeenCalledWith('Rules may use this picture. Delete?')
    expect(no.commit).not.toHaveBeenCalled()
    const yes = await press({ uses: [], usesCount: 0, mayBeUsedByRules: true })
    expect([yes.confirm.mock.calls.length, yes.commit.mock.calls.length]).toEqual([1, 1])
  })
  it('just deletes one nothing uses', async () => {
    const { confirm, commit } = await press({ uses: [], usesCount: 0, mayBeUsedByRules: false })
    expect([confirm.mock.calls.length, commit.mock.calls.length]).toEqual([0, 1])
  })
})
