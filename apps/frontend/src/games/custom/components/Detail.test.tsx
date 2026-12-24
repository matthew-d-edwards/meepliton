// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AboutStrip } from './Detail'

describe('the About strip', () => {
  const open = { name: 'Red Token', detail: 'Worth 2' }
  it('stops saying what a piece does once that piece is out of sight', () => {
    const hidden = { name: 'Blue Token', detail: 'Worth 7' }
    expect(renderToStaticMarkup(<AboutStrip shown={open} all={[open]} />)).toContain('<strong')
    expect(renderToStaticMarkup(<AboutStrip shown={hidden} all={[open]} />)).not.toContain('Worth 7')
  })
})
