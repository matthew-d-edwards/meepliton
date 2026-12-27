// @vitest-environment jsdom
// Signing in goes back to the page that asked for it.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import SignInPage from './SignInPage'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

vi.mock('./AuthContext', () => ({ useAuth: () => ({ user: { id: 'u' }, loading: false, login: async () => undefined }) }))

const landed = (from: string): string => {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const Where = () => <>{useLocation().pathname}</>
  act(() => root.render(<MemoryRouter initialEntries={[from]}><Routes><Route path="/sign-in" element={<SignInPage />} /><Route path="*" element={<Where />} /></Routes></MemoryRouter>))
  const path = host.textContent!
  act(() => root.unmount()); host.remove()
  return path
}

describe('signing in', () => {
  it('returns to the address asked for, and only one of this site', () => {
    expect(landed('/sign-in?next=%2Fdesigner%2Fabc')).toBe('/designer/abc')
    expect(landed('/sign-in')).toBe('/lobby')
    expect(landed('/sign-in?next=%2F%2Fexample.com')).toBe('/lobby')
  })
})
