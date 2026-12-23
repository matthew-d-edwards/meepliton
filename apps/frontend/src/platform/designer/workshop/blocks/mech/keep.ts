// Keep drawing: a place takes the top piece of a pile, by itself and again and again, until its total is high enough. Written as one standing
// rule (format 36.1): it goes on while the total is under the number and the pile has pieces, started by "nobody is left to act" (or at any time).
// A dealer who draws to 17, a market that is topped up to 5, a bank that takes cards until it holds enough.
import type { GameDefinition, RuleDef } from '../../../../../engine/types'
import { andJoin, ref } from '../../sentence/ast'
import { dealFromTop, faceUpStep } from '../../sentence/patterns'
import { findTotal, numberProps, preferredNumber, presetOf, totalVar } from '../../total'
import { KEEP, wantsMore } from './keepRule'
import { nobodyActs } from '../turn'
import { zoneLabel } from '../../sentence/env'
import type { BlockKind, Output } from '../types'
import { bool, choice, hasZone, int, number, opts, pickZone, shared, str, yesno } from './kit'

const WHEN = [{ value: 'done', label: 'Everyone is finished for this round' }, { value: 'always', label: 'At any time' }, { value: 'leaves', label: 'A piece leaves it' }]

/** The pieces of the place, added up (or counted): a value the game already has, or the one the block makes. */
function totalOf(d: GameDefinition, place: string, prop: string, newId: () => string): { id: string; vars: ReturnType<typeof totalVar>[] } {
  const mine = findTotal(d, { place, prop })
  if (mine) return { id: mine.id, vars: [] }
  const id = newId()
  return { id, vars: [totalVar(d, id, { place, prop })] }
}

export const keep: BlockKind = {
  kind: KEEP, group: 'mech', lib: 'cards', title: 'Keep drawing', icon: '\u21E9', tip: 'A place takes pieces from a pile by itself until its total reaches a number',
  line: (_d, s) => (s.when === 'leaves' ? 'Refill' : null),
  start: d => {
    if (shared(d).length < 2) return { reason: 'Add a pile and a place first' }
    const from = pickZone(shared(d), /deck|draw|pile|stock/i)
    return { set: { from, to: pickZone(shared(d), /dealer|bank|market|table|row/i, from), prop: preferredNumber(d), n: presetOf(d, preferredNumber(d))?.stop ?? 1, when: 'done' } }
  },
  controls: (d, s) => [
    choice('from', 'Keep drawing from', opts(shared(d)), str(s, 'from')),
    choice('to', 'to', opts(shared(d)), str(s, 'to')),
    ...(s.when === 'leaves' ? [] : [choice('prop', 'until the total of', [{ value: '', label: 'How many pieces' }, ...numberProps(d).map(p => ({ value: p, label: p }))], str(s, 'prop'))]),
    number('n', s.when === 'leaves' ? 'back up to' : 'is at least', -1000000, 1000000, int(s, 'n', 1)),
    choice('when', 'Starts when', WHEN, str(s, 'when', 'done')),
    ...(s.when === 'leaves' ? [] : [yesno('reveal', 'Turn its cards face up first', bool(s, 'reveal', false))]),
  ],
  generate(ctx, s): Output | { error: string } {
    const from = str(s, 'from'); const to = str(s, 'to'); const prop = str(s, 'prop'); const when = str(s, 'when', 'done'); const n = int(s, 'n', 1)
    if (!hasZone(ctx.def, from, 'shared') || !hasZone(ctx.def, to, 'shared')) return { error: 'Pick places that exist.' }
    if (from === to) return { error: 'Pick two different places.' }
    if (prop !== '' && !numberProps(ctx.def).includes(prop)) return { error: 'Pick a number that exists.' }
    if (when === 'leaves') return { rules: [{ id: ctx.id('rules', `whenACardLeaves${zoneLabel(ctx.def, to).replace(/\W/g, '')}`), on: 'moved', if: `from == ${to} and count(${to}) < ${n}`, do: `move(take(reverse(${from}), ${n} - count(${to})), ${to});` }] }
    const t = totalOf(ctx.def, to, prop, () => ctx.id('vars', 'total'))
    const rule: RuleDef = {
      id: ctx.id('rules', 'keepDrawing'), on: 'always',
      if: when === 'done' ? andJoin([nobodyActs(), wantsMore(from, n, t.id)]) : wantsMore(from, n, t.id),
      do: [dealFromTop(ref(from), ref(to), 1)],
    }
    // Cards dealt face down are turned up once, when the last player is done, before the drawing starts.
    const up: RuleDef[] = bool(s, 'reveal', false) && when === 'done' ? [{ id: ctx.id('rules', 'turnItsCardsUp'), on: 'turn', if: nobodyActs(), do: [faceUpStep(ref(to))] }] : []
    return { rules: [...up, rule], ...(t.vars.length > 0 ? { vars: t.vars } : {}) }
  },
}

