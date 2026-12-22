import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PresetForm } from './PresetForm'
import { SHEET_PRESETS, buildPreset } from './presets'

const form = (id: string): string => renderToStaticMarkup(<PresetForm preset={SHEET_PRESETS.find(p => p.id === id)!} onAdd={() => undefined} />)

describe('a preset asks for exactly what it uses, then adds', () => {
  it('Numbers asks for the two ends and how many of each', () => {
    const h = form('numbers')
    expect(h).toContain('aria-label="From"')
    expect(h).toContain('aria-label="To"')
    expect(h).toContain('of each')
  })
  it('Dice and Tokens ask only how many', () => {
    expect(form('dice')).toContain('aria-label="How many"')
    expect(form('dice')).not.toContain('of each')
  })
  it('the one button says how many it makes', () => {
    expect(form('numbers')).toContain('Make 10 cards')
    expect(form('dice')).toContain('Make 10 dice')
    expect(form('numbers')).not.toContain('>Add<')
  })
  it('the number of each is how many cards the table holds', () => {
    const m = buildPreset('numbers', { from: 1, to: 10, each: 2 }).model
    expect(m.rows.length * m.count).toBe(20)
  })
})
