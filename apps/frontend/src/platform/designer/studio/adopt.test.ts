// A game written without the editor opens in it: each pinned game with its `builder` section taken away.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { adopt, editorReport, opened } from './model/adopt'
import { allRefs, linesOf, sync, type Def } from './model/objects'

const dir = new URL('./__built__/', import.meta.url)
const games = readdirSync(dir).map(f => [f.replace('.json', ''), JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Def] as const).filter(([, def]) => !!def.components)
const raw = (def: Def) => allRefs(def).flatMap(at => linesOf(def, at).filter(l => l.kind === 'raw').map(() => at))
const stripped = ({ builder: _, ...def }: Def): Def => def

describe.each(games)('%s with its builder section stripped', (_name, pinned) => {
  const read = adopt(stripped(pinned))
  it('opens with no Advanced line', () => {
    expect(opened(stripped(pinned))).not.toBeNull()
    expect(editorReport(stripped(pinned))).toMatchObject({ opens: true, advanced: [], notShown: [] })
    expect(raw(read)).toEqual([])
    expect(allRefs(read).sort()).toEqual(allRefs(pinned).sort())
  })
  it('keeps the rules and the looks when the editor writes it again', () => {
    const again = sync(read)
    const kept = (d: Def) => ({ ...stripped(d), view: undefined, boards: d.boards?.map(({ view: _v, ...b }) => b), functions: d.functions })
    expect(kept(again)).toEqual(kept(pinned))
    const face = (d: Def) => d.view?.card && (({ label: _l, detail: _d, ...rest }) => rest)(d.view.card)
    expect(face(again)).toEqual(face(pinned))
    expect(again.boards?.map(b => b.view)).toEqual(pinned.boards?.map(b => b.view))
  })
  it('is left alone when it has its notes', () => expect(adopt(pinned)).toBe(pinned))
})
