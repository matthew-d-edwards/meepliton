// A press that needs no choice: a button, or a die rolled. What it does is the same rows a move has, then whose turn it is.
import type { ActionDef, GameDefinition } from '../../../../../engine/types'
import { dieSets, rollText, type DieSet } from '../../sentence/dice'
import { spaced } from '../../sentence/words'
import type { BlockKind, GenCtx, Output, Question, Settings } from '../types'
import { str, text } from './kit'
import { CMPS, END, Fx, TURNS, costTests, effectsQuestion, fxOfSettings, rowsOf, showsWords, turnLine, turnOf, turnQuestion, whenKey, writeRows } from './effects'

export const PRESS = 'press'

export function readPress(d: GameDefinition, s: Settings) {
  const die: DieSet | undefined = dieSets(d).find(x => x.id === s.die)
  const turn = turnOf(s, die ? 'on' : 'ends')
  return { die, turn, fx: fxOfSettings(s).filter(f => !f.at && (die || f.shows === undefined)), name: str(s, 'name').trim() || (die ? 'Roll' : turn === 'done' ? 'Done' : 'End turn') }
}

/** `when`: the card, or the prompt that makes it (which asks the name, and says the turn in words). */
export function pressQuestions(d: GameDefinition, s: Settings, when: 'card' | 'ask'): Question[] {
  const p = readPress(d, s)
  const rows = effectsQuestion(d, p.die ? 'What it does' : 'Pressing it', p.fx, [{ value: '', label: '' }], p.die)
  return [
    ...(when === 'ask' ? [{ id: 'name', label: 'Name', kind: 'text' as const, default: '' }] : []),
    ...(rows ? [rows] : []),
    turnQuestion(when === 'ask' ? 'then their turn' : 'Then their turn', p.turn),
  ]
}

/** What a die decides: each "if it shows" of the rows, with what it does and whether it ends the turn. */
function branches(d: GameDefinition, fx: Fx[]) {
  const rows = rowsOf(d, fx)
  const conds = fx.filter(f => f.shows !== undefined)
  return [...new Set(conds.map(whenKey))].map(key => {
    const here = conds.filter(f => whenKey(f) === key)
    return { when: here[0], rows: rows.filter(f => whenKey(f) === key), ends: here.some(f => f.how === END) }
  }).filter(b => b.rows.length > 0 || b.ends)
}

/** The answers in words: what Yes will write. */
export function pressLines(d: GameDefinition, s: Settings): string[] {
  const p = readPress(d, s)
  const always = rowsOf(d, p.fx).filter(f => f.shows === undefined).map(f => f.words)
  return [
    ...(always.length > 0 ? [`${p.name}: ${always.join(', ')}`] : []),
    ...branches(d, p.fx).map(b => `${showsWords(b.when)}: ${[...b.rows.map(f => f.words), ...(b.ends ? ['their turn ends'] : [])].join(', ')}`),
    `${p.name}: ${TURNS.find(t => t.value === p.turn)?.said}`,
  ]
}

const block = (test: string, body: string): string => `if (${test}) {\n  ${body.trimEnd().replace(/\n/g, '\n  ')}\n}\n`

/**
 * The script of a press: the roll if it has one, what it does, then `after` (whose turn it is; a move's Roll goes on to move instead), which a
 * face that ended the turn skips.
 */
export function pressScript(d: GameDefinition, p: ReturnType<typeof readPress>, after: string = turnLine(p.turn)): string {
  const face = p.die ? rollText(p.die) : ''
  const rolls = !p.die ? '' : p.die.many ? `foreach (d in ${p.die.zone}) {\n  d.face = random(1, ${p.die.sides});\n}\n` : `${face} = random(1, ${p.die.sides});\n`
  const said = p.die ? `log(me.name + " rolls " + str(${face}) + ".");\n` : `log(me.name + ${text(`: ${p.name}`)});\n`
  const under = branches(d, p.fx).map(b => ({ ...b, test: `${face} ${CMPS.find(c => c.value === (b.when.cmp ?? 'is'))?.op} ${b.when.shows}` }))
  const ends = under.filter(b => b.ends).map(b => b.test)
  return rolls + said + writeRows(rowsOf(d, p.fx).filter(f => f.shows === undefined), face)
    + under.map(b => block(b.test, writeRows(b.rows, face) + (b.ends ? turnLine('ends') : ''))).join('')
    + (after === '' ? '' : ends.length > 0 ? block(`not (${ends.join(' or ')})`, after) : after)
}

function generate(ctx: GenCtx, s: Settings): Output {
  const p = readPress(ctx.def, s)
  const action: ActionDef = { id: ctx.was ?? ctx.id('actions', p.die ? 'roll' : 'action'), label: p.name, params: [], require: costTests(rowsOf(ctx.def, p.fx)), effect: pressScript(ctx.def, p).trimEnd() }
  return { actions: [action] }
}

export const pressKind: BlockKind = {
  kind: PRESS, group: 'verb', title: 'Button or roll', icon: '\u25C9', tip: 'A button or a roll',
  start: () => ({ reason: 'Made from a button or a die' }),
  controls: (d, s) => pressQuestions(d, s, 'card'),
  generate,
}
/** "Roll Die": what the prompt asks for a die. */
export const rollAsk = (die: DieSet): string => `Let players roll ${spaced(die.id).replace(/^./, c => c.toUpperCase())}?`
