import { createRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { WorkshopBar } from './WorkshopBar'

const bar = (tryFirst?: () => void): string => renderToStaticMarkup(
  <MemoryRouter>
    <WorkshopBar name="Race" chip={null} onMakeCopy={() => undefined} readOnly={false} save={{ text: 'Saved', icon: '', state: 'saved', dirty: false, run: () => undefined }}
      undo={{ can: false, label: '', run: () => undefined }} redo={{ can: false, label: '', run: () => undefined }}
      problems={{ total: 0, todo: 0, hasError: false, checking: false, open: false, toggle: () => undefined, popover: null, buttonRef: createRef() }}
      play={{ label: 'Play now', busy: false, run: () => undefined, tryFirst }} onBack={() => undefined}
      more={{ entries: [], buttonRef: createRef(), historyPopover: null }} />
  </MemoryRouter>)

describe('the bar of a game that needs other players', () => {
  it('leads with Try it, and Play now is the quiet button', () => {
    const html = bar(() => undefined)
    expect(html.indexOf('Try it')).toBeGreaterThan(-1)
    expect(html.indexOf('Try it')).toBeLessThan(html.indexOf('Play now'))
    expect(html).toMatch(/btn-secondary[^"]*dz-play/)
  })
  it('a game for one has only Play now, as the lead', () => {
    const html = bar()
    expect(html).not.toContain('Try it')
    expect(html).toMatch(/btn-primary dz-cta[^"]*dz-play/)
  })
})
