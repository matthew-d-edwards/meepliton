// The sentences drawn for every rule of the 18 example games (rendered on the server side, no browser): nothing throws, nothing
// reads "undefined", and no fixed list (a select) has more than 15 entries. The typed menus are closed here; they are measured in slotTypes.test.ts.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { loadExamples } from '../../../../../scripts/exampleGames'
import fixture from './__fixtures__/example-asts.json'
import { Env, baseEnv, envForAction, envForRule } from './env'
import { FormulaSlot } from './Formula'
import { typeOf } from './slotTypes'
import { CondLines, StepList, renderStep } from './Steps'

const examples = loadExamples()
type Item = { game: string; where: string; kind: 'expr' | 'script'; key: string }
const items = (fixture as unknown as { items: Item[] }).items
const texts = (fixture as unknown as { texts: Record<string, Expr | Stmt[]> }).texts

function envFor(def: GameDefinition, where: string): Env {
  const [head] = where.split('.')
  const [kind, id] = head.split(':')
  if (kind === 'action') { const a = def.actions.find(x => x.id === id); if (a) return envForAction(def, a as unknown as Parameters<typeof envForAction>[1]) }
  if (kind === 'rule') { const r = (def.rules ?? []).find(x => x.id === id); if (r) return envForRule(def, r) }
  if (kind === 'function') { const f = (def.functions ?? []).find(x => x.id === id); if (f) return baseEnv(def, { inputVars: f.params }) }
  if (kind === 'procedure') { const p = (def.procedures ?? []).find(x => x.id === id); if (p) return baseEnv(def, { inputVars: p.params }) }
  return baseEnv(def)
}

const widest = (html: string): number => Math.max(0, ...[...html.matchAll(/<select[^>]*>(.*?)<\/select>/gs)].map(m => (m[1].match(/<option/g) ?? []).length))

describe('every sentence of the example games draws', () => {
  it.each([...new Set(items.map(i => i.game))])('%s', game => {
    const def = examples.get(game) as GameDefinition
    let drawn = 0
    let most = 0
    for (const it of items.filter(x => x.game === game)) {
      const env = envFor(def, it.where)
      const node = texts[it.key]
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
