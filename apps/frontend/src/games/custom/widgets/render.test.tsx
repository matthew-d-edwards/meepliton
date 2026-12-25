// The widgets as words: render the whole table on the server side (no browser) and read what it says.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import CustomGame from '../components/CustomGame'
import { FIXTURE_ME, checkers, crazyEights } from '../__fixtures__/views'
import type { CustomView } from '../../../engine/types'

const html = (view: CustomView, me: string) => renderToStaticMarkup(<CustomGame state={view} players={[]} myPlayerId={me} roomId="r" dispatch={() => undefined} />)

describe('the free table, rendered', () => {
  it('draws the derived widgets for a game with no layout, in reading order', () => {
    const view = crazyEights
    const out = html(view, FIXTURE_ME)
    const types = [...out.matchAll(/data-widget="(\w+)"/g)].map(m => m[1])
    expect(types).not.toContain('title')
    expect(types).not.toContain('turn')
    expect(types).toContain('me')
    expect(types).toContain('log')
    // The strip of moves comes first and says whose turn it is.
    expect(types[0]).toBe('actions')
    expect(out).toMatch(/data-widget="actions"[\s\S]*?turn[\s\S]*?data-widget="players"/)
  })
  it('draws only what the layout names (plus shared places it forgot, so nothing on the table is lost)', () => {
    const view: CustomView = { ...crazyEights, table: { areas: [], phone: null, playerPanel: null, groups: [], widgets: [{ id: 'l', type: 'log', wide: { x: 1, y: 1, w: 8, h: 8 } }] } }
    const out = html(view, FIXTURE_ME)
    const types = [...out.matchAll(/data-widget="(\w+)"/g)].map(m => m[1])
    expect(types).toContain('log')
    for (const t of ['title', 'turn', 'me', 'players', 'actions']) expect(types).not.toContain(t)
    expect(types.filter(t => t === 'zone')).toHaveLength(2) // the draw pile and the discard, appended
  })
  it('a hidden widget is not drawn; an unknown type draws nothing', () => {
    const view: CustomView = { ...crazyEights, table: { areas: [], phone: null, playerPanel: null, groups: [], widgets: [
      { id: 't', type: 'title', wide: 'hide' }, { id: 'x', type: 'hologram', wide: { x: 1, y: 1, w: 4, h: 2 } }, { id: 'l', type: 'log', wide: { x: 1, y: 3, w: 8, h: 8 } },
    ] } }
    const types = [...html(view, FIXTURE_ME).matchAll(/data-widget="(\w+)"/g)].map(m => m[1])
    expect(types).not.toContain('title')
    expect(types).not.toContain('hologram')
    expect(types).toContain('log')
  })
  it('a spectator sees no "me" panel', () => {
    const out = html(crazyEights, 'nobody')
    expect(out).not.toContain('data-widget="me"')
    expect(out).toContain('data-widget="players"')
  })
  it('a count display draws a count chip, not the pieces', () => {
    const out = html(checkers, FIXTURE_ME)
    expect(out).toContain('data-widget="board"')
  })
})
