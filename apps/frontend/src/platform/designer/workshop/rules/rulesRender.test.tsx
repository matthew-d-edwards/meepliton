// The rule card and the move card drawn (on the server side, no browser) for every rule, every stage and every action of the example games.
import { setRuleText } from '../advanced'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { loadExamples } from '../../../../../scripts/exampleGames'
import { DesignerContext, type DesignerCtx } from '../../context'
import { MoveCard } from './MoveCard'
import { RuleSentenceView, StageSentenceView } from '../RuleCards'

const examples = loadExamples()
const noop = (): void => undefined
const ctx = (definition: GameDefinition): DesignerCtx => ({
  definitionId: 'x', catalog: null, definition, readOnly: false, diagnostics: [], expanded: null, setExpanded: noop, focusRequest: null, base: null, baseProblem: null, options: [], previewValues: {},
})
setRuleText(true)
const draw = (def: GameDefinition, node: JSX.Element): string => renderToStaticMarkup(<DesignerContext.Provider value={ctx(def)}>{node}</DesignerContext.Provider>)

describe('the rule card of every example rule', () => {
  it.each([...examples.keys()])('%s', game => {
    const def = examples.get(game) as GameDefinition
    for (let i = 0; i < (def.rules ?? []).length; i++) {
      const html = draw(def, <RuleSentenceView def={def} index={i} update={noop} readOnly={false} />)
      expect(html, `${game} rule ${i}`).not.toMatch(/undefined|NaN|\[object/)
      for (const word of ['>When<', '>If<', '>Do<']) expect(html).toContain(word)
      expect(html).toContain('Rule text')
    }
  })
})

describe('the rule cards of every stage of the example games', () => {
  it.each([...examples.keys()])('%s', game => {
    const def = examples.get(game) as GameDefinition
    def.phases.forEach((ph, i) => {
      const html = draw(def, <StageSentenceView def={def} index={i} update={noop} readOnly={false} />)
      expect(html, `${game} stage ${ph.id}`).not.toMatch(/undefined|NaN|\[object/)
      // A stage's rules are the same cards as any rule: one When, If and Do for each.
      expect(html.split('aria-label="When"').length - 1, `${game} stage ${ph.id}`).toBe((ph.rules ?? []).length)
    })
  })
})

describe('the move card of every example action', () => {
  it.each([...examples.keys()])('%s', game => {
    const def = examples.get(game) as GameDefinition
    for (let i = 0; i < def.actions.length; i++) {
      const html = draw(def, <MoveCard def={def} index={i} update={noop} readOnly={false} />)
      expect(html, `${game} action ${def.actions[i].id}`).not.toMatch(/undefined|NaN|\[object/)
      for (const word of ['>Picks<', '>Does<', 'Confirm and keys', 'Rule text']) expect(html).toContain(word)
    }
  })
})

describe('the rule text', () => {
  it('is out of the way until it is asked for', () => {
    const def = examples.get('crazy-eights') as GameDefinition
    setRuleText(false)
    const html = draw(def, <MoveCard def={def} index={0} update={noop} readOnly={false} />)
    setRuleText(true)
    expect(html).not.toContain('Rule text')
    expect(html).not.toContain('Fine-tune')
  })
})
