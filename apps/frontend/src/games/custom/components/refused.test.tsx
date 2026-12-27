// @vitest-environment jsdom
// Section 13.7: a refused choice is shown after the legal ones, can be focused, says why, and sends nothing.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import CustomGame from './CustomGame'
import { FIXTURE_ME, crazyEights, fourInARow } from '../__fixtures__/views'
import { buildActionBar, pickTarget } from '../useActionPicker'
import { collectTargets } from '../targets'
import { describeCard } from './Cards'
import type { CustomView, LegalAction, RefusedAction } from '../../../engine/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const go = (card: string, to: string): LegalAction => ({ type: 'go', label: 'Move', params: { card, to }, paramLabels: { card: 'Worker', to } })
const no = (card: string, to: string): RefusedAction => ({ ...go(card, to), reason: `No ${to}.` })

const host = document.createElement('div')
document.body.appendChild(host)
const root = createRoot(host)
afterEach(() => { act(() => root.render(null)) })

describe('refused choices', () => {
  it('are shown with their reason, stay focusable and send nothing', () => {
    const view: CustomView = {
      ...crazyEights,
      legalActions: [{ type: 'pass', label: 'Pass', params: {}, paramLabels: {} }],
      refusedActions: [{ type: 'draw', label: 'Draw', params: {}, paramLabels: {}, reason: 'You have a card you can play.' }],
    }
    const sent: unknown[] = []
    act(() => root.render(<MemoryRouter><CustomGame state={view} players={[]} myPlayerId={FIXTURE_ME} roomId="r" dispatch={a => sent.push(a)} /></MemoryRouter>))
    const button = host.querySelector('button[aria-disabled="true"]') as HTMLButtonElement
    expect(button.textContent).toBe('Draw \u2014 You have a card you can play.')
    button.focus()
    expect(document.activeElement).toBe(button)
    act(() => { button.click() })
    expect(sent).toEqual([])
    expect(host.textContent).toContain('Draw: You have a card you can play.')
  })

  it('are said when a piece with no legal move is pressed', () => {
    const card = crazyEights.zones.find(z => z.owner === FIXTURE_ME)!.cards![0].id
    // With a detail line the card also opens the detail strip when pressed.
    const zones = crazyEights.zones.map(z => ({ ...z, cards: z.cards && z.cards.map(c => ({ ...c, detail: 'Value 2\nRed' })) }))
    const view: CustomView = { ...crazyEights, zones, legalActions: [{ type: 'pass', label: 'Pass', params: {}, paramLabels: {} }], refusedActions: [{ type: 'play', label: 'Play', params: { this: card }, paramLabels: {}, reason: 'Row is full' }] }
    act(() => root.render(<MemoryRouter><CustomGame state={view} players={[]} myPlayerId={FIXTURE_ME} roomId="r" dispatch={() => undefined} /></MemoryRouter>))
    const said = () => [...host.querySelectorAll('[role="status"]')].map(e => e.textContent).join(' | ')
    expect(said()).not.toContain('Play: Row is full')
    act(() => { host.querySelector<HTMLElement>(`[data-drop="${card}"]`)!.click() })
    expect(said()).toContain('Play: Row is full')
  })

  it('wait for the click on a piece that can be clicked', () => {
    const { index } = collectTargets(crazyEights, describeCard)
    const [card, other] = crazyEights.zones.flatMap(z => z.cards ?? []).map(c => c.id)
    const on = (type: string, id: string) => ({ type, label: type, params: { this: id }, paramLabels: {} })
    const refused = [card, other].map(id => ({ ...on('play', id), reason: 'Needs more coins' }))
    const texts = (selected: Parameters<typeof buildActionBar>[1], legal = [on('spend', card)]) => buildActionBar(legal, selected, index, refused).refused.map(r => r.action.params.this)
    expect(texts([])).toEqual([other])
    expect(texts(pickTarget([on('spend', card)], [], card, index, refused).selected)).toEqual([card])
  })

  it('name a destination once, and not while some piece can still reach it', () => {
    const { index } = collectTargets(crazyEights, describeCard)
    const texts = (legal: LegalAction[], refused: RefusedAction[]) => buildActionBar(legal, [], index, refused).refused.map(r => r.text)
    expect(texts([go('a', 'Forest')], [no('a', 'Market'), no('b', 'Market'), no('b', 'Forest')])).toEqual(['Market'])
  })

  it('leave a piece on the table to say why itself while others may still be taken', () => {
    const { index } = collectTargets(crazyEights, describeCard)
    const [card, other] = crazyEights.zones.flatMap(z => z.cards ?? []).map(c => c.id)
    const flip = (id: string) => ({ type: 'flip', label: 'Flip', params: { this: id }, paramLabels: {} })
    expect(buildActionBar([flip(other)], [], index, [{ ...flip(card), reason: 'Already face up' }]).refused).toEqual([])
  })

  it('stop a click taking the only legal action while another is refused for that piece', () => {
    const { index } = collectTargets(crazyEights, describeCard)
    const card = crazyEights.zones.flatMap(z => z.cards ?? [])[0].id
    const on = (type: string, id: string) => ({ type, label: type, params: { this: id }, paramLabels: {} })
    const sent = (refused: RefusedAction[]) => pickTarget([on('spend', card)], [], card, index, refused).dispatch?.type ?? null
    expect(sent([{ ...on('play', card), reason: 'Needs more coins' }])).toBeNull()
    expect(sent([{ ...on('play', 'other'), reason: 'Needs more coins' }])).toBe('spend')
    expect(sent([{ ...on('spend', card), reason: 'No.' }])).toBe('spend')
  })

  it('never takes a space for the player, and keeps refused spaces until a piece is picked', () => {
    const index = { ids: new Set(['p', 'field@0,0', 'field@0,1']), parts: new Set<string>() }
    const step = (target: string) => ({ type: 'step', label: 'Step', params: { this: 'p', target }, paramLabels: {} })
    const picked = pickTarget([step('field@0,1')], [], 'p', index)
    expect(picked.dispatch).toBeNull()
    expect(pickTarget([step('field@0,1')], picked.selected, 'field@0,1', index).dispatch).toEqual(step('field@0,1'))
    const refused = [{ ...step('field@0,0'), reason: 'Roll first' }]
    expect(buildActionBar([], [], index, refused).refused).toEqual([])
    expect(buildActionBar([step('field@0,1')], picked.selected, index, refused).refused.map(r => r.action.reason)).toEqual(['Roll first'])
  })

  it('of one button do not stall another that was pressed, nor grey one that can be pressed', () => {
    const press = (type: string, label: string, target: string): LegalAction => ({ type, label, params: { target }, paramLabels: { target }, input: { button: true } })
    const view: CustomView = {
      ...fourInARow,
      legalActions: [press('plant', 'Plant', 'grid@0,1'), press('pick', 'Pick', 'grid@0,0'), press('pick', 'Pick', 'grid@0,1')],
      refusedActions: [{ ...press('plant', 'Plant', 'grid@0,0'), reason: 'That square is taken' }],
    }
    const sent: unknown[] = []
    act(() => root.render(<MemoryRouter><CustomGame state={view} players={[]} myPlayerId={view.currentPlayerId!} roomId="r" dispatch={a => sent.push(a)} /></MemoryRouter>))
    expect(host.textContent).not.toContain('That square is taken')
    act(() => { [...host.querySelectorAll('button')].find(b => b.textContent === 'Pick')!.click() })
    act(() => { host.querySelector<HTMLElement>('button[data-target="grid@0,0"]')!.click() })
    expect(sent).toEqual([{ type: 'pick', params: { target: 'grid@0,0' } }])
  })
})
