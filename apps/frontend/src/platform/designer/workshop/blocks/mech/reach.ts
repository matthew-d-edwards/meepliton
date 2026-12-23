// What a move is made of, worked out from where its pieces are: who may choose what, the test for it, where it lands and what is said.
import type { ActionDef, ActionInputDef, VarDef } from '../../../../../engine/types'
import { singular, tokensIn } from '../../sentence/picks'
import { spaced } from '../../sentence/words'
import type { GenCtx } from '../types'
import { propsOf, text } from './kit'
import { MoveSet, NO_MORE, at, isPlayer, matchTest, moveOut, valuesOf } from './move'

export interface Reach {
  id: string; label: string
  params: ActionDef['params']; input?: ActionInputDef
  require: NonNullable<ActionDef['require']>
  /** `move(what, dest)`, then `then`, `log(me.name + log)` and `after`. */
  what: string; dest: string; then: string; log: string; after: string
  vars: VarDef[]
  /** The moves beside the main one, given the line that passes the turn. */
  more: (pass: string) => ActionDef[]
}

/** A move between two places. `name` is what the designer calls it. */
export function reachPlace(ctx: GenCtx, m: MoveSet, name: string): Reach | { error: string } {
  const def = ctx.def
  const from = def.zones.find(z => z.id === m.from)
  const to = def.zones.find(z => z.id === m.to)
  if (!from) return { error: 'Pick where they come from.' }
  if (!to || to === from) return { error: 'Pick where they go.' }
  const held = from.scope === 'player'
  const comp = def.components.find(c => c.id === m.piece)
  if (held && !comp) return { error: 'That piece is not here any more.' }
  const [F, T] = [at(def, from.id), at(def, to.id)]
  const taken = !held && isPlayer(def, to.id)
  const fill = m.many === 'fill'
  // What the pieces are called: by the kind that starts where they come from, else the kind moved.
  const kind = def.components.find(c => c.zone === from.id)?.id ?? comp?.id ?? 'cards'
  const plural = spaced(kind).toLowerCase()
  const one = plural.replace(/s$/, '')
  const cols = propsOf(comp ?? def.components.find(c => c.id === kind))
  const tokens = tokensIn(def, from.id)
  const match = m.match.filter(k => cols.includes(k))
  const wild = m.wildProp !== '' && cols.includes(m.wildProp) && m.wildIs !== ''
  const names = wild && m.names !== '' && cols.includes(m.names) ? m.names : ''
  const named = names && comp ? ctx.id('vars', `${comp.id}Named`) : ''
  const wildTest = (v: string): string => `str(${v}.${m.wildProp}) == ${text(m.wildIs)}`
  const shown = [...new Set([...match, ...cols])].slice(0, 2).map(k => `str(card.${k})`).join(' + " " + ')

  // Pieces that are all alike and counted (tokens) are taken, not drawn: the move and its button are named from the piece.
  const called = name || (held ? (cols.length > 0 ? 'Play' : `Move a ${singular(plural)} to ${to.label || to.id}`)
    : !taken ? `Move to ${to.label || to.id}` : fill ? `Draw up to ${m.n}` : tokens ? `Take ${tokens}` : m.which === 'top' ? 'Draw' : 'Take')
  const what = m.which === 'choose' ? 'card' : m.which === 'all' ? F : `take(reverse(${F}), ${fill ? `${m.n} - count(${T})` : m.many === 'upto' ? 'howMany' : '1'})`
  const noun = cols.length > 0 ? 'Card' : one[0].toUpperCase() + one.slice(1)
  const params = m.which === 'choose' ? [{ name: 'card', label: noun, ...(held ? {} : { kind: 'pick' as const }), from: names ? `filter(${F}, c => not (${wildTest('c')}))` : F }]
    : m.many === 'upto' ? [{ name: 'howMany', label: 'How many', kind: 'number' as const, min: '1', max: `min(${m.n}, count(${F}))` }] : []
  const log = m.many === 'upto' ? `" takes " + str(howMany) + (howMany == 1 ? ${text(` ${one}.`)} : ${text(` ${plural}.`)})`
    : !held ? text(`: ${called}`)
      : cols.length > 0 ? `" plays " + ${shown} + "."` : text(` moves a ${singular(plural)} to ${to.label || to.id}.`)

  const refill = m.empty !== '' && m.empty !== from.id && def.zones.some(z => z.id === m.empty && z.scope === 'shared') ? m.empty : null
  const need = { when: refill ? `count(${F}) > 0 or count(${refill}) > 1` : `count(${F}) > 0`, message: `${from.label || from.id} is empty.` }
  const out = m.onlyStuck && isPlayer(def, to.id) ? moveOut(def, to.id) : null
  const require: Reach['require'] = [
    ...(fill ? [{ when: `count(${T}) < ${m.n}`, message: `${to.label || to.id} is full.` }, need]
      // A move that ends the turn is allowed with nothing to take (it passes), unless the designer says it stops.
      : (held && m.which === 'choose') || (m.endsTurn && m.empty !== NO_MORE) ? [] : [need]),
    ...(match.length > 0 ? [{ when: matchTest(def, m, 'card', named), message: `It must match the ${match.join(m.any ? ' or ' : ' and ')} of the ${m.at} card there${m.ifCan ? ' if you can' : ''}${wild ? `, or be ${m.wildIs}` : ''}.` }] : []),
    ...(out ? [{ when: `not any(${T}, c => ${matchTest(def, out.m, 'c', out.named)})`, message: 'You have a card you can play.' }] : []),
  ]
  const input: ActionInputDef | undefined = held
    ? m.which === 'choose' ? { ...(to.scope === 'shared' ? { drag: { piece: 'card', to: to.id } } : {}), gesture: 'doubleClick' } : undefined
    : fill || !taken ? undefined : { key: tokens ? 't' : 'd' }
  const id = held ? `${comp?.id}Play` : !taken ? 'move' : fill ? 'drawUp' : 'draw'
  return {
    // A number is asked for with its limits, which the type of a pick does not list.
    id, label: called, params: params as ActionDef['params'], ...(input ? { input } : {}), require, what, dest: T, log,
    then: names ? `${named} = card.${names};\n` : '',
    after: refill ? `\nif (count(${from.id}) == 0 and count(${refill}) > 1) {\n  var keep = last(${refill});\n  move(${refill}, ${from.id});\n  move(keep, ${refill});\n  shuffle(${from.id});\n}` : '',
    vars: names ? [{ id: named, scope: 'shared', initial: '', type: 'text', label: `${names} to match`, show: false }] : [],
    more: pass => (names ? [{
      id: ctx.id('actions', `${comp?.id}PlayWild`), label: `Play ${m.wildIs}`,
      params: [
        { name: 'card', label: 'Card', from: `filter(${F}, c => ${wildTest('c')})` },
        { name: 'named', label: `New ${names}`, from: `[${valuesOf(comp, names).map(text).join(', ')}]` },
      ],
      input, require: [],
      effect: `move(card, ${T});\n${named} = named;\nlog(me.name + " plays " + ${shown} + " and names " + named + ".");${pass}`,
    }] : []),
  }
}
