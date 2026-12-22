// The sentences drawn for every rule of the example games (rendered on the server side, no browser): nothing throws, nothing
// reads "undefined", and no fixed list (a select) has more than 15 entries. The typed menus are closed here; they are measured in slotTypes.test.ts.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { loadExamples } from '../../../../../scripts/exampleGames'
import { examplePieces, nodeOf } from './exampleAsts'
import { baseEnv } from './env'
import { FormulaSlot } from './Formula'
import { typeOf } from './slotTypes'
import { CondLines, StepList, renderStep } from './Steps'

const examples = loadExamples()
const pieces = examplePieces(examples)

const widest = (html: string): number => Math.max(0, ...[...html.matchAll(/<select[^>]*>(.*?)<\/select>/gs)].map(m => (m[1].match(/<option/g) ?? []).length))

describe('every sentence of the example games draws', () => {
  it.each([...examples.keys()])('%s', game => {
    let drawn = 0
    let most = 0
    for (const it of pieces.filter(x => x.game === game)) {
      const env = it.env
      const node = nodeOf(it)
      const html = it.kind === 'script'
        ? renderToStaticMarkup(<StepList steps={node as Stmt[]} env={env} ro={false} onChange={() => undefined} />)
        : typeOf(node as Expr, env) === 'bool'
          ? renderToStaticMarkup(<CondLines expr={node as Expr} env={env} ro={false} optional={false} onChange={() => undefined} />)
          : renderToStaticMarkup(<FormulaSlot label="Value" node={node as Expr} env={env} mode="any" ro={false} onChange={() => undefined} />)
      expect(html, `${it.where}`).not.toMatch(/undefined|NaN|\[object/)
      most = Math.max(most, widest(html))
      drawn++
    }
    expect(drawn).toBeGreaterThan(0)
    expect(most).toBeLessThanOrEqual(15)
  })
  it('a step with a sentence of its own draws one', () => {
    const noop = (): void => undefined
    const def = examples.get('crazy-eights') as GameDefinition
    const env = baseEnv(def)
    expect(renderStep({ op: 'do', fn: 'shuffle', args: [{ op: 'ref', name: 'deck' }] }, env, noop, false, () => null)).not.toBeNull()
  })
})

describe('the one Draw verb', () => {
  it('draws as a sentence with the player, the count and the places as chips', () => {
    const def = examples.get('crazy-eights') as GameDefinition
    const env = baseEnv(def)
    const draw = { op: 'do', fn: 'move', args: [{ op: 'call', fn: 'take', args: [{ op: 'call', fn: 'reverse', args: [{ op: 'ref', name: 'deck' }] }, 2] }, { op: 'get', target: { op: 'call', fn: 'next', args: [{ op: 'ref', name: 'me' }] }, prop: 'hand' }] } as unknown as Stmt
    const html = renderToStaticMarkup(<StepList steps={[draw]} env={env} ro={false} onChange={() => undefined} />)
    expect(html).toMatch(/aria-label="Who draws: [^"]+"/)
    expect(html).toMatch(/aria-label="How many[^"]*"|How many/)
    expect(html).toContain('draws')
  })
})
