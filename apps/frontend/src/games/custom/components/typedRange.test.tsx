// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { InputForm } from './InputForm'
import type { FormState } from '../useActionPicker'
import type { Json } from '../../../engine/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const form = (n: Json): FormState => ({
  action: { type: 'bid', label: 'Bid', params: {}, inputs: [{ name: 'n', label: 'Number', kind: 'number', min: 0, max: 6 }] },
  values: { n }, active: null, error: null,
}) as unknown as FormState

describe('a typed number out of range', () => {
  it('is handed on as typed, and refused with the range', () => {
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    const given: unknown[] = []
    const draw = (n: Json) => act(() => root.render(<InputForm form={form(n)} ix={{} as never} onChange={(_, v) => given.push(v)} onActive={() => undefined} onConfirm={() => undefined} onCancel={() => undefined} />))
    draw(0)
    const box = host.querySelector('input')!
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, '11')
      box.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(given).toEqual([11])
    draw(11)
    expect(box.value).toBe('11')
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Number: enter a number from 0 to 6')
    expect(host.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true)
  })
})
