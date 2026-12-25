// @vitest-environment jsdom
// Whose a token or a link is, and what a map space joins, are not told by colour or by drawn lines alone.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { BoardView } from './BoardView'
import { TableContext, type TableState } from '../TableContext'
import { useContext } from 'react'
import type { BoardView as Board, CardView, LinkView, PlayerView, SpaceView } from '../../../engine/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const players = [{ id: 'p1', name: 'Ada', seat: 0 }, { id: 'p2', name: 'Bo', seat: 1 }] as PlayerView[]
const pawn: CardView = { id: 'c1', label: "Bo's Pawn", color: 'blue', image: null, outline: 'round', aspect: 100, rotation: 0, props: {} }
const sp = (id: string, label: string, x: number, cards: CardView[] = []): SpaceView => ({ key: `map@${id}`, id, label, x, y: 50, w: 12, h: 24, outline: 'round', cards })
const link: LinkView = { key: null, id: 'ab', from: 'a', to: 'b', kind: 'link', label: '2', color: null, drawn: true, cards: [], state: { owner: 'p2' }, stateLabels: {} }
const board: Board = { id: 'map', label: 'Map', aspect: 1, spaces: [sp('a', 'Ayr', 10, [pawn]), sp('b', 'Bath', 70)], links: [link] }

function Table() {
  const base = useContext(TableContext)
  const table: TableState = { ...base, players }
  return <TableContext.Provider value={table}><BoardView board={board} selectable={new Map()} selectedIds={new Set()} actionNames={new Map()} onPick={() => undefined} players={players} /></TableContext.Provider>
}

describe('marks that do not rest on colour', () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  act(() => createRoot(host).render(<Table />))
  const marks = () => [...host.querySelectorAll('[class*="ownerMark"]')].map(m => m.textContent)

  it('numbers the seat on a round token and on a held link', () => {
    expect(marks().filter(m => m === '2')).toHaveLength(2)
    expect(host.textContent).toContain('P')
  })

  it('says what a map space is linked to', () => {
    expect(host.textContent).toContain('Linked to Bath (owner: Bo)')
    expect(host.textContent).toContain('Linked to Ayr (owner: Bo)')
  })
})
