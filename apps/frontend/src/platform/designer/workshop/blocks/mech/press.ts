// A press that needs no choice: a button, or a die rolled. What it does is the same rows a move has, then whose turn it is.
import type { ActionDef, GameDefinition, Stmt } from '../../../../../engine/types'
import { assign, bin, call, cmd, get, lit, ref } from '../../sentence/ast'
import { dieSets, rollOf, rollStep, type DieSet } from '../../sentence/dice'
import { spaced } from '../../sentence/words'
import { doneStep, passStep } from '../turn'
import type { BlockKind, GenCtx, Option, Output, Question, Settings } from '../types'
import { int, str, yesno } from './kit'
import { Fx, ROLL, costs, fxOf, numbersOf } from './fx'

export const PRESS = 'press'

export function readPress(d: GameDefinition, s: Settings) {
  const die: DieSet | undefined = dieSets(d).find(x => x.id === s.die)
  const turn = s.turn === 'on' || s.turn === 'done' || s.turn === 'ends' ? s.turn : die ? 'on' : 'ends'
  const fx = Array.isArray(s.fx) ? (s.fx as unknown as Fx[]) : []
  return { die, turn, fx, shows: die ? int(s, 'shows', 1) : 0, stop: s.stop === true, name: str(s, 'name').trim() || (die ? 'Roll' : turn === 'done' ? 'Done' : 'End turn') }
}

/** `when`: the card, or the prompt that makes it (which asks the name, and says the turn in words). */
export function pressQuestions(d: GameDefinition, s: Settings, when: 'card' | 'ask'): Question[] {
  const p = readPress(d, s)
  const numbers = numbersOf(d)
  const places = [{ value: '', label: '' }, ...(p.die ? [{ value: 'if', label: `If it shows ${p.shows}` }] : [])]
  const turns: Option[] = [{ value: 'ends', label: 'ends' }, { value: 'on', label: 'goes on' }, ...(p.die ? [] : [{ value: 'done', label: 'is finished for this round' }])]
  const amounts = [...(p.die ? [{ value: ROLL, label: 'add the roll' }] : []), ...numbers.map(v => ({ value: v.value, label: `add ${v.label}` }))]
  const shows: Question[] = !p.die ? [] : [{ id: 'shows', label: 'If it shows', kind: 'number', min: 1, max: p.die.many ? 99 : p.die.sides, default: 1 }]
  return [
    ...(when === 'ask' ? [{ id: 'name', label: 'Name', kind: 'text' as const, default: '' }] : []),
    ...shows,
    ...(numbers.length > 0 ? [{ id: 'fx', label: p.die ? 'What it does' : 'Pressing it', kind: 'effects' as const, places, values: numbers, amounts, default: p.fx }] : []),
    ...(p.die ? [yesno('stop', `If it shows ${p.shows}: their turn ends`, false)] : []),
    { id: 'turn', label: when === 'ask' ? 'then their turn' : 'Then their turn', kind: 'choice', look: 'buttons', options: turns, default: p.turn },
  ]
}

/** The answers in words: what Yes will write. */
export function pressLines(d: GameDefinition, s: Settings): string[] {
  const p = readPress(d, s)
  const rows = fxOf(d, p.fx)
  const said = (to: string): string[] => rows.filter(f => f.to === to).map(f => f.words)
  const under = p.die ? [...said('if'), ...(p.stop ? ['their turn ends'] : [])] : []
  return [
    ...(said('').length > 0 ? [`${p.name}: ${said('').join(', ')}`] : []),
    ...(under.length > 0 ? [`If it shows ${p.shows}: ${under.join(', ')}`] : []),
    `${p.name}: ${p.turn === 'ends' ? 'their turn ends' : p.turn === 'on' ? 'their turn goes on' : 'finished for this round'}`,
  ]
}

function generate(ctx: GenCtx, s: Settings): Output {
  const d = ctx.def
  const p = readPress(d, s)
  const face = p.die ? rollOf(p.die) : 0
  const rows = fxOf(d, p.fx)
  const value = (name: string) => (name.startsWith('me.') ? get(ref('me'), name.slice(3)) : ref(name))
  const steps = (to: string): Stmt[] => rows.filter(f => f.to === to).map(f => {
    const t = value(f.ref)
    return assign(t, f.set ? f.n : bin(f.n < 0 && !f.of ? '-' : '+', t, f.of === ROLL ? face : f.of ? value(f.from) : Math.abs(f.n)))
  })
  const said = (words: string) => bin('+', get(ref('me'), 'name'), lit(words))
  const hit = bin('==', face, p.shows)
  const under = p.die ? [...steps('if'), ...(p.stop ? [passStep()] : [])] : []
  const pass = p.turn === 'done' ? [doneStep(ref('me'))] : p.turn === 'ends' ? [passStep()] : []
  const effect: Stmt[] = [
    ...(p.die ? [rollStep(p.die), cmd('log', bin('+', bin('+', said(' rolls '), call('str', face)), lit('.')))] : [cmd('log', said(`: ${p.name}`))]),
    ...steps(''),
    ...(under.length > 0 ? [{ op: 'if', cond: hit, then: under } as Stmt] : []),
    // The turn is not passed twice.
    ...(pass.length > 0 && p.die && p.stop ? [{ op: 'if', cond: bin('!=', face, p.shows), then: pass } as Stmt] : pass),
  ]
  const require = costs(rows.filter(f => f.to === '')).map(f => ({ when: `${f.ref} >= ${f.v.min - f.n}`, message: `Needs ${f.v.min - f.n} ${f.v.label}.` }))
  const action: ActionDef = { id: ctx.was ?? ctx.id('actions', p.die ? 'roll' : 'action'), label: p.name, params: [], require, effect }
  return { actions: [action] }
}

export const pressKind: BlockKind = {
  kind: PRESS, group: 'verb', title: 'Button', icon: '\u25C9', tip: 'A button or a roll',
  start: () => ({ reason: 'Made from a button or a die' }),
  controls: (d, s) => pressQuestions(d, s, 'card'),
  generate,
}
/** "Roll Die": what the prompt asks for a die. */
export const rollAsk = (die: DieSet): string => `Let players roll ${spaced(die.id)}?`
