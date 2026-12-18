import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { BoardView as Board, LinkView, SpaceView } from '../../../engine/types'
import { BoardView } from './BoardView'
import { cutNotice } from '../widgets/Actions'

const corner = (id: string, label: string, x: number, y: number): SpaceView => ({ key: `b@${id}`, id, label, x, y, w: 15, h: 15, outline: 'point', cards: [] })
const cell: SpaceView = { key: 'b@0,0', id: '0,0', label: 'row 1, column 1', x: 50, y: 50, w: 100, h: 100, outline: 'rect', cards: [] }
const side = (extra: Partial<LinkView> = {}): LinkView => ({ key: 'b@~v0,0-v0,1', id: 'v0,0-v0,1', from: 'v0,0', to: 'v0,1', kind: 'side', label: null, color: null, drawn: true, cards: [], ...extra })
const board = (links: LinkView[]): Board => ({ key: 'b', id: 'b', owner: null, label: 'Board', aspect: 1, spaces: [cell, corner('v0,0', 'corner 1, 1', 0, 0), corner('v0,1', 'corner 1, 2', 100, 0)], links })
const players = [{ id: 'bob', name: 'Bob', seat: 0, team: null, vars: [] }, { id: 'jan', name: 'Jan', seat: 1, team: null, vars: [] }]

const html = (b: Board, selectable = new Map<string, string>()) => renderToStaticMarkup(
  <MemoryRouter><BoardView board={b} selectable={selectable} selectedIds={new Set()} actionNames={new Map([...selectable].map(([k, v]) => [k, [v]]))} onPick={() => undefined} players={players} /></MemoryRouter>,
)

describe('a board with corners and sides', () => {
  it('draws a corner as a point with a name a screen reader can use, and makes it a button when it can be chosen', () => {
    const out = html(board([side()]), new Map([['b@v0,1', 'Build']]))
    expect(out).toContain('data-outline="point"')
    expect(out).toMatch(/aria-label="corner 1, 2, empty, Build"/)
    expect(out).not.toMatch(/aria-label="corner 1, 1/)
  })
  it('names a side by its two corners and makes it a button when it can be chosen', () => {
    const out = html(board([side()]), new Map([['b@~v0,0-v0,1', 'Build road']]))
    expect(out).toMatch(/aria-label="side between corner 1, 1 and corner 1, 2, empty, Build road"/)
  })
  it('shows who holds a side in their seat colour, and a count for a number', () => {
    const out = html(board([side({ state: { owner: 'jan', built: 2 } })]))
    expect(out).toContain('data-color="blue"')
    expect(out).toMatch(/class="[^"]*linkValue[^"]*"[^>]*>2</)
    expect(out).toContain('owner: Jan')
  })
  it('does not write the generated corner names on the board', () => {
    const out = html(board([side()]))
    expect(out).not.toMatch(/class="[^"]*tag[^"]*"/)
  })
})

describe('a board the viewer may not look into', () => {
  const hidden = (): Board => ({
    key: 'mat|bob', id: 'mat', owner: 'bob', visibility: 'owner', label: 'Mat', aspect: 1,
    spaces: [{ ...cell, key: 'mat|bob@0,0', cards: null, count: 2 }, { ...cell, key: 'mat|bob@0,1', id: '0,1', cards: null, count: 0 }, corner('v0,0', 'corner 1, 1', 0, 0), corner('v0,1', 'corner 1, 2', 100, 0)],
    links: [side({ cards: null, count: 1 })],
  })
  it('draws the pieces face down with their number, and says so aloud', () => {
    const out = html(hidden())
    expect(out).toMatch(/class="[^"]*faceDown[^"]*"[^>]*>2</)
    expect(out).toContain('2 pieces, face down')
    expect(out).toContain('1 piece, face down')
  })
  it('draws a hidden place that holds nothing as nothing', () => {
    expect(html(hidden()).match(/faceDown/g)?.length).toBe(2) // the space with two pieces and the side with one
  })
})

describe('a cut list of moves', () => {
  it('is said in one short line', () => {
    expect(cutNotice('count')).toBe('Only the first 500 moves are listed.')
    expect(cutNotice('steps').length).toBeLessThan(50)
  })
})
