// Tricks: each player plays one piece to the middle in turn; you must follow the led suit if you can; the highest piece of the
// led suit (or of the trump suit) takes the trick and leads the next. Writes values, a power function and one action.
import type { ActionDef, FunctionDef, GameDefinition, Json, VarDef } from '../../../../../engine/types'
import type { BlockKind, Output } from '../types'
import { bool, choice, columnsOf, hasZone, mine, opts, pickZone, rawValues, shared, str, yesno } from './kit'

const lit = (v: Json): string => JSON.stringify(v)
const first = (cols: string[], re: RegExp): string => cols.find(c => re.test(c)) ?? ''

/** The rank values lowest to highest: the sheet's order, with the chosen top rank moved to the end. */
function ladder(d: GameDefinition, rank: string, top: string): Json[] {
  const vals = rawValues(d, rank)
  const at = vals.findIndex(v => String(v) === top)
  return at < 0 ? vals : [...vals.slice(0, at), ...vals.slice(at + 1), vals[at]]
}

export const tricks: BlockKind = {
  kind: 'mech.tricks', group: 'mech', lib: 'cards', title: 'Tricks', icon: '\u2660', tip: 'Play one piece each; follow the led suit; the highest takes the trick',
  start: d => {
    if (shared(d).length === 0 || mine(d).length === 0) return { reason: 'Add a hand and a pile first' }
    const cols = columnsOf(d)
    const suit = first(cols, /suit|colou?r/i); const rank = first(cols, /rank|value|number/i)
    if (!suit || !rank) return { reason: 'Add pieces first' }
    const vals = rawValues(d, rank).map(String)
    const deck = pickZone(shared(d), /deck|draw|stock/i)
    return { set: { hand: pickZone(mine(d), /hand/i), trick: pickZone(shared(d), /trick|table|play|centre|center/i, deck), taken: '', suit, rank, top: vals.includes('A') ? 'A' : vals[vals.length - 1] ?? '', trump: '', follow: true } }
  },
  controls: (d, s) => {
    const cols = columnsOf(d)
    const suit = str(s, 'suit')
    return [
      choice('hand', 'Hand', opts(mine(d)), str(s, 'hand')),
      choice('trick', 'Played to', opts(shared(d)), str(s, 'trick')),
      choice('taken', 'Won pieces go to', [{ value: '', label: 'Out of the game' }, ...opts(shared(d).filter(z => z.id !== str(s, 'trick')))], str(s, 'taken')),
      choice('suit', 'Suit', cols.map(c => ({ value: c, label: c })), suit),
      choice('rank', 'Rank', cols.map(c => ({ value: c, label: c })), str(s, 'rank')),
      choice('top', 'Highest rank', rawValues(d, str(s, 'rank')).map(v => ({ value: String(v), label: String(v) })), str(s, 'top')),
      choice('trump', 'Trump', [{ value: '', label: 'None' }, ...rawValues(d, suit).map(v => ({ value: String(v), label: String(v) }))], str(s, 'trump')),
      yesno('follow', 'Must follow suit', bool(s, 'follow', true)),
    ]
  },
  generate(ctx, s): Output | { error: string } {
    const d = ctx.def
    const hand = str(s, 'hand'); const trick = str(s, 'trick'); const taken = str(s, 'taken')
    const suit = str(s, 'suit'); const rank = str(s, 'rank'); const trump = str(s, 'trump')
    if (!hasZone(d, hand, 'player')) return { error: 'Pick a hand that exists.' }
    if (!hasZone(d, trick, 'shared')) return { error: 'Pick a place to play to.' }
    if (taken !== '' && (!hasZone(d, taken, 'shared') || taken === trick)) return { error: 'Pick another place for won pieces.' }
    if (!columnsOf(d).includes(suit) || !columnsOf(d).includes(rank) || suit === rank) return { error: 'Pick a suit and a rank that exist.' }
    const steps = ladder(d, rank, str(s, 'top'))
    if (steps.length === 0) return { error: 'The rank has no values yet.' }

    const led = ctx.id('vars', 'led'); const played = ctx.id('vars', 'trickCard'); const won = ctx.id('vars', 'tricks')
    const vars: VarDef[] = [
      { id: led, label: 'Led suit', scope: 'global', type: 'text', initial: '', show: false },
      { id: played, label: 'Played', scope: 'player', type: 'piece', initial: null, show: false },
      { id: won, label: 'Tricks', scope: 'player', type: 'number', initial: 0, show: true },
    ]
    const power = ctx.id('functions', 'trickPower')
    const base = `indexOf([${steps.map(lit).join(', ')}], c.${rank})`
    const body = trump === ''
      ? `c.${suit} == ${led} ? ${base} : -1`
      : `c.${suit} == ${lit(trump)} ? 100 + ${base} : c.${suit} == ${led} ? ${base} : -1`
    const fn: FunctionDef = { id: power, params: ['c'], body }
    const clear = taken === '' ? `foreach (c in concat(${trick}, [])) {\n    destroy(c);\n  }` : `moveAll(${trick}, ${taken});`
    const action: ActionDef = {
      id: ctx.id('actions', 'playTrick'), label: 'Play to the trick', params: [{ name: 'card', label: 'Piece', from: `me.${hand}` }],
      require: bool(s, 'follow', true) ? [{ when: `${led} == "" or card.${suit} == ${led} or not any(me.${hand}, c => c.${suit} == ${led})`, message: 'Follow the led suit if you can.' }] : [],
      effect: [
        `move(card, ${trick});`,
        `me.${played} = card;`,
        `if (${led} == "") {`,
        `  ${led} = card.${suit};`,
        '}',
        `if (count(filter(players, p => p.${played} != null)) < count(players)) {`,
        '  current = next(me);',
        '} else {',
        `  var winner = maxBy(players, p => ${power}(p.${played}));`,
        `  winner.${won} += 1;`,
        '  log(winner.name + " takes the trick.");',
        `  foreach (p in players) {\n    p.${played} = null;\n  }`,
        `  ${clear}`,
        `  ${led} = "";`,
        '  current = winner;',
        '}',
      ].join('\n'),
    }
    return { vars, functions: [fn], actions: [action] }
  },
}
