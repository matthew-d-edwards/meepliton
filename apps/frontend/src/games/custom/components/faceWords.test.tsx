import { describe, expect, it } from 'vitest'
import type { CardView } from '../../../engine/types'
import { describeCard } from './Cards'

const card = (more: Partial<CardView>): CardView => ({ id: 'a', label: 'Card', color: 'plain', image: null, outline: 'rect', aspect: 70, rotation: 0, props: {}, ...more })

describe('what a face shows', () => {
  it('is in the name when nothing else says it', () => {
    expect(describeCard(card({ shows: [{ at: 'face', as: 'image', text: 'moon castle' }, { at: 'bottom', as: 'text', text: 'Take two' }] }))).toBe('Card, moon castle, Take two')
  })
  it('is not said twice', () => {
    expect(describeCard(card({ label: 'Anvil', detail: 'Cost 2\n', shows: [{ at: 'top', as: 'text', text: 'Anvil' }, { at: 'bottom', as: 'badge', text: '2' }, { at: 'bottom', as: 'text', text: 'Cost' }] }))).toBe('Anvil')
  })
})
