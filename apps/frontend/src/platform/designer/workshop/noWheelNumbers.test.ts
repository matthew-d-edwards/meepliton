// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { blurOnWheel } from './noWheelNumbers'

describe('a number field under the wheel', () => {
  it('loses focus, so the wheel cannot change it', () => {
    const n = document.createElement('input'); n.type = 'number'; document.body.append(n); n.focus()
    expect(document.activeElement).toBe(n)
    blurOnWheel({ target: n })
    expect(document.activeElement).not.toBe(n)
  })
  it('leaves a text field alone', () => {
    const t = document.createElement('input'); t.type = 'text'; document.body.append(t); t.focus()
    blurOnWheel({ target: t })
    expect(document.activeElement).toBe(t)
  })
})
