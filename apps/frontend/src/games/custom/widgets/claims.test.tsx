// A per-player place with a widget of its own is drawn once: You and Players leave it out (unless their `show` asks for it).
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import CustomGame from '../components/CustomGame'
import { FIXTURE_ME, euchre } from '../__fixtures__/views'
import type { CustomView, WidgetView } from '../../../engine/types'
import { claimedBy } from './context'

const rect = (x: number, y: number) => ({ x, y, w: 8, h: 4 })
const table = (widgets: WidgetView[]): CustomView => ({ ...euchre, table: { areas: [], phone: null, playerPanel: null, groups: [], widgets } })
const html = (view: CustomView) => renderToStaticMarkup(<CustomGame state={view} players={[]} myPlayerId={FIXTURE_ME} roomId="r" dispatch={() => undefined} />)
/** How many hand zones the table draws: each ZoneView is a labelled group "Hand". */
const hands = (out: string): number => out.split('aria-label="Hand').length - 1 + (out.split('>Hand<').length - 1)

describe('a place that has its own widget is not drawn again in You or Players', () => {
  const me: WidgetView = { id: 'me', type: 'me', wide: rect(1, 1) }
  const players: WidgetView = { id: 'players', type: 'players', wide: rect(9, 1) }

  it('claims by seat: mine, the others, or both', () => {
    const c = claimedBy([
      { type: 'zone', of: 'hand', seat: 'me' }, { type: 'zone', of: 'played', seat: 'others' }, { type: 'zone', of: 'both', seat: 'all' }, { type: 'zone', of: 'noseat' },
      { type: 'board', of: 'b' }, { type: 'log' },
    ])
    expect([...c.me].sort()).toEqual(['both', 'hand', 'noseat'])
    expect([...c.others].sort()).toEqual(['both', 'played'])
  })

  it('my own hand widget takes the hand out of You', () => {
    const without = html(table([me, players]))
    const withHand = html(table([me, players, { id: 'hand', type: 'zone', of: 'hand', seat: 'me', wide: rect(1, 5) }]))
    // Before: the hand is in You and in each opponent's panel. After: only the opponents' panels still show theirs.
    expect(hands(withHand)).toBe(hands(without))
    expect(withHand).toContain('data-widget="zone"')
    expect(withHand.split('data-widget="me"')[1].split('data-widget=')[0]).not.toContain('Hand')
  })

  it('a hand widget for the others takes theirs out of Players, not mine out of You', () => {
    const out = html(table([me, players, { id: 'hands', type: 'zone', of: 'hand', seat: 'others', wide: rect(1, 5) }]))
    expect(out.split('data-widget="me"')[1].split('data-widget=')[0]).toContain('Hand')
    expect(out.split('data-widget="players"')[1].split('data-widget=')[0]).not.toContain('Hand')
  })

  it('a widget hidden in this layout claims nothing', () => {
    const out = html(table([me, players, { id: 'hand', type: 'zone', of: 'hand', seat: 'me', wide: 'hide' }]))
    expect(out.split('data-widget="me"')[1].split('data-widget=')[0]).toContain('Hand')
  })

  it('a show list that names the place asks for it, so it stays', () => {
    const asked: WidgetView = { ...me, show: ['hand'] }
    const out = html(table([asked, players, { id: 'hand', type: 'zone', of: 'hand', seat: 'me', wide: rect(1, 5) }]))
    expect(out.split('data-widget="me"')[1].split('data-widget=')[0]).toContain('Hand')
  })
})
