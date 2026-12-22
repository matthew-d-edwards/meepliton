import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { WorkshopContext, type WorkshopCtx } from '../ctx'
import { Section } from './Section'

const ws = { readOnly: false, line: { open: null, setOpen: () => undefined } } as unknown as WorkshopCtx
const html = (readOnly = false): string => renderToStaticMarkup(
  <WorkshopContext.Provider value={{ ...ws, readOnly }}>
    <Section title="Game start" keys={[]} line={() => null} plus={{ entries: [], run: () => undefined }} />
  </WorkshopContext.Provider>,
)

describe('a section head', () => {
  it('shows its + even when it is empty and nothing is on offer yet', () => {
    expect(html()).toContain('aria-label="Add to Game start"')
  })
  it('shows no + when the game is read-only', () => {
    expect(html(true)).not.toContain('Add to Game start')
  })
})
