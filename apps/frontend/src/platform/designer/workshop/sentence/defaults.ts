// New steps and conditions the "Add a step" and "Add a condition" menus start from. Each is a whole, valid piece the designer then edits.
import type { Expr, Stmt } from '../../../../engine/types'
import { assign, bin, call, cmd, get, hasOneOfYours, isCall, isNothing, isRef, isSomething, keyOf, lambda, lit, not, ref } from './ast'
import { dealFromTop, directionsOfBoard, writePattern } from './patterns'
import { amountKinds, generalNoun, itemsOf, pickClass, pluralOf } from './picks'
import { Env, freshName, isPiecePick, bestColumn, declaredChoices, describe, firstColumnValue, knownProps, rebindMe, withPiece, withPlayer, zoneLabel } from './env'
import { spaced } from './words'
import { bindElem, elemKindOf, listChoices, varType } from './slotTypes'
import { formulaCondition } from './Formula'
import { plainWords } from './plainText'

export type Need = 'hand' | 'pile' | 'pick' | 'value'
export interface Starter<T> { id: string; label: string; description?: string; disabled?: string; /** With `disabled`: the missing thing the entry can make on the spot, then do its step. */ fix?: Need; make?: () => T; /** Picking it opens the value list of the new line straight away. */ opensValue?: boolean; /** A second level: this entry opens a short list of its own. */ children?: Starter<T>[] }

const sharedPlaces = (env: Env): string[] => env.def.zones.filter(z => z.scope === 'shared').map(z => z.id)
const playerPlaces = (env: Env): string[] => env.def.zones.filter(z => z.scope === 'player').map(z => z.id)

/** The place pieces start in, if that place is shared; else the first shared place. */
function stockPlace(env: Env): string | undefined {
  const fromSet = env.def.components.find(c => c.scope !== 'player' && env.def.zones.some(z => z.id === c.zone && z.scope === 'shared'))?.zone
  return fromSet ?? sharedPlaces(env)[0]
}
function somePlace(env: Env): Expr | undefined {
  const s = stockPlace(env); if (s) return ref(s)
  const p = playerPlaces(env)[0]; return p ? get(ref('me'), p) : undefined
}
function otherPlace(env: Env, not1: Expr | undefined): Expr | undefined {
  const own = playerPlaces(env)[0]
  if (own) return get(ref('me'), own)
  const sh = sharedPlaces(env).find(id => !(not1 && isRef(not1, id)))
  return sh ? ref(sh) : undefined
}
export { freshName }

const noPlace = 'Needs a place first. Add one from the Add tab.'

/** The pieces a rule can name: ones the player chose, and the one an event is about. */
function pieceNouns(env: Env): string[] {
  return [...env.params.filter(p => isPiecePick(p, env)).map(p => p.name), ...env.pieceVars]
}

/**
 * The steps "Add step" offers: a short list, the common ones first, the rest one level down. Each makes a whole, valid step with
 * nothing in it the designer did not ask for (a step that holds steps starts empty).
 */
function stepStartersRaw(env: Env): Starter<Stmt>[] {
  const a = somePlace(env)
  const b = a ? otherPlace(env, a) : undefined
  const piece: Expr | undefined = env.params.find(p => isPiecePick(p, env)) ? ref(env.params.find(p => isPiecePick(p, env))?.name ?? '') : env.pieceVars[0] ? ref(env.pieceVars[0]) : a ? call('last', a) : undefined
  const v = env.def.vars.find(x => x.compute === undefined)
  const target: Expr | undefined = v ? (v.scope === 'shared' ? ref(v.id) : get(ref('me'), v.id)) : undefined
  const needValue = 'Needs a value first. Add one from the Add tab.'
  const mk = <T,>(f: () => T): (() => T) => f
  const stock = stockPlace(env)
  const own = playerPlaces(env)[0]
  // A rule that reacts to a move runs after the move's own steps. When those passed the turn, `current` is already the player after the
  // one who played; when they did not, it is still the one who played; when it depends on the move, both are offered.
  const draws: Starter<Stmt>[] = []
  if (stock && own) {
    const from = zoneLabel(env.def, stock)
    const draw = (id: string, label: string, who: () => Expr, n: number): void => { draws.push({ id, label, make: mk(() => dealFromTop(ref(stock), get(who(), own), n)) }) }
    const me = (): Expr => ref('me')
    if (env.noMe && env.turnPassed !== undefined) {
      const kept = (suffix: string, id: string): void => {
        draw(`drawPlayed${id}`, `The player who played draws${suffix} from ${from}`, me, 1)
        draw(`drawNext${id}`, `The player whose turn is next draws${suffix} from ${from}`, () => call('next', ref('me')), 1)
        draw(`drawNext2${id}`, `The player whose turn is next draws${suffix} 2 from ${from}`, () => call('next', ref('me')), 2)
      }
      const passed = (suffix: string, id: string): void => {
        draw(`drawPlayed${id}`, `The player who played draws${suffix} from ${from}`, () => call('prev', ref('me')), 1)
        draw(`drawNext${id}`, `The player whose turn is next draws${suffix} from ${from}`, me, 1)
        draw(`drawNext2${id}`, `The player whose turn is next draws${suffix} 2 from ${from}`, me, 2)
      }
      if (env.turnPassed === 'yes') passed('', '')
      else if (env.turnPassed === 'no') kept('', '')
      else { kept(' (the move leaves the turn)', ''); passed(' (the move passes the turn)', 'P') }
    } else {
      draw('drawMe', `You draw from ${from}`, me, 1)
      draw('drawNext', `Next player draws from ${from}`, () => call('next', ref('me')), 1)
      // The count is part of the entry for the usual case, so "the next player draws 2" is one pick, not a pick and a stepper press.
      draw('drawNext2', `Next player draws 2 from ${from}`, () => call('next', ref('me')), 2)
    }
  }
  const group = (id: string, label: string, children: Starter<Stmt>[]): Starter<Stmt>[] => (children.length > 0 ? [{ id, label: `${label}\u2026`, children }] : [])
  // The shapes the example games move pieces in, each an ordinary Move step with its blanks filled in (no new command).
  const pile = stock
  const others = sharedPlaces(env).filter(id => id !== pile)
  const hand = playerPlaces(env).find(id => /hand/i.test(id)) ?? own
  const name = (x: Expr): string => describe(x, env) ?? 'it'
  const pickedPiece = env.params.find(p => isPiecePick(p, env))
  const handed: Expr | undefined = pickedPiece ? ref(pickedPiece.name) : env.pieceVars[0] ? ref(env.pieceVars[0]) : undefined
  const to = others[0] ?? pile
  const space = env.params.find(p => pickClass(p) === 'one' && !p.numeric && itemsOf(p.from, env.def) === 'space')
  const noun = generalNoun(env.def)
  const needs = (ok: unknown, what: string): string | undefined => (ok ? undefined : `Needs ${what}`)
  const canPick = env.actionId !== undefined
  /** What one click can make when the entry is greyed: the first thing it lacks. */
  const fixes = (...lacks: [unknown, Need | null][]): Need | undefined => lacks.find(([ok, n]) => !ok && n !== null)?.[1] ?? undefined
  const pickFix: Need | null = canPick ? 'pick' : null
  const deals: Starter<Stmt>[] = []
  if (pile && hand) {
    const nm = freshName(env, 'p')
    deals.push({ id: 'deal', label: `Deal 5 from ${zoneLabel(env.def, pile)} to each ${zoneLabel(env.def, hand)}`, make: mk(() => ({ op: 'foreach', var: nm, in: ref('players'), do: [dealFromTop(ref(pile), get(ref(nm), hand), 5)] } as Stmt)) })
  } else deals.push({ id: 'deal', label: 'Deal to each player', disabled: needs(pile, 'a pile') ?? 'Needs a hand', fix: pile ? 'hand' : 'pile' })
  const moves: Starter<Stmt>[] = [
    { id: 'play', label: handed && to ? `Play ${name(handed)} to ${zoneLabel(env.def, to)}` : `Play a ${noun} to a place`, disabled: needs(handed, 'a pick') ?? needs(to, 'a place'), fix: fixes([handed, pickFix], [to, 'pile']), make: mk(() => cmd('move', handed as Expr, ref(to as string))) },
    { id: 'gather', label: pile && others[0] ? `Gather ${zoneLabel(env.def, others[0])} into ${zoneLabel(env.def, pile)}` : 'Gather a place into another', disabled: needs(pile && others[0], 'two places'), fix: fixes([pile && others[0], 'pile']), make: mk(() => cmd('move', ref(others[0]), ref(pile as string))) },
    // A supply each player has: the move takes the top piece of it, so no pick of the piece is needed.
    { id: 'onSpace', label: !handed && own && space && (env.def.boards ?? []).length > 0 ? `Put the top ${noun} of ${zoneLabel(env.def, own)} on a space` : handed ? `Put ${name(handed)} on a space` : `Put a ${noun} on a space`, disabled: needs((env.def.boards ?? []).length > 0, 'a board') ?? (own && space ? undefined : needs(handed, 'a pick')), fix: (env.def.boards ?? []).length > 0 && !(own && space) ? fixes([handed, pickFix]) : undefined, make: mk(() => (!handed && own && space ? dealFromTop(get(ref('me'), own), ref(space.name), 1) : cmd('move', handed as Expr, space ? ref(space.name) : null))) },
    { id: 'layout', label: pile && others[0] ? `Lay out 3 from ${zoneLabel(env.def, pile)} to ${zoneLabel(env.def, others[0])}` : `Lay out ${pluralOf(noun)} from a pile`, disabled: needs(pile && others[0], 'two places'), fix: fixes([pile && others[0], 'pile']), make: mk(() => dealFromTop(ref(pile as string), ref(others[0]), 3)) },
    ...draws,
    ...deals,
    { id: 'shuffle', label: pile ? `Shuffle ${zoneLabel(env.def, pile)}` : 'Shuffle a place', disabled: needs(a, 'a place'), fix: fixes([a, 'pile']), make: mk(() => cmd('shuffle', a ?? null)) },
    { id: 'remove', label: handed ? `Remove ${name(handed)}` : `Remove a ${noun}`, disabled: needs(handed, 'a pick'), fix: fixes([handed, pickFix]), make: mk(() => cmd('destroy', handed as Expr)) },
    // Anything else: the Move step with its blanks to fill in.
    { id: 'move', label: 'Move to a place', make: mk(() => cmd('move', piece ?? null, b ?? a ?? null)) },
    ...amountMoveStarters(env, a, b),
  ]
  return [
    ...group('g-move', 'Move', moves),
    ...group('g-value', 'Change a value', [
      { id: 'add', label: 'Add to a value', disabled: target ? undefined : needValue, fix: target ? undefined : 'value', make: mk(() => assign(target as Expr, bin('+', target as Expr, 1))) },
      { id: 'sub', label: 'Take away from a value', disabled: target ? undefined : needValue, fix: target ? undefined : 'value', make: mk(() => assign(target as Expr, bin('-', target as Expr, 1))) },
      { id: 'set', label: 'Set a value', disabled: target ? undefined : needValue, fix: target ? undefined : 'value', make: mk(() => assign(target as Expr, firstOf(env, v?.id))) },
      ...setChoiceStarters(env),
      ...setToggleStarters(env),
    ]),
    { id: 'pass', label: 'Pass the turn to the next player', make: mk(() => assign(ref('current'), call('next', ref('me')))) },
    { id: 'if', label: 'Do something only if\u2026', make: mk(() => ({ op: 'if', cond: defaultCondition(env), then: [] } as Stmt)) },
    { id: 'ifElse', label: 'Do one thing if\u2026, otherwise another', make: mk(() => ({ op: 'if', cond: defaultCondition(env), then: [], else: [] } as Stmt)) },
    ...group('g-repeat', 'Repeat', [
      { id: 'foreach', label: 'For each player', make: mk(() => { const nm = freshName(env, 'p'); return { op: 'foreach', var: nm, in: ref('players'), do: [] } as Stmt }) },
      {
        id: 'foreachMatch', label: `For each ${generalNoun(env.def)} that matches a test`, disabled: a ? undefined : noPlace, fix: a ? undefined : 'pile',
        make: mk(() => { const nm = freshName(env, 'c'); const e2 = withPiece(env, nm); return { op: 'foreach', var: nm, in: call('filter', a as Expr, lambda(nm, defaultCondition(e2))), do: [] } as Stmt }),
      },
    ]),
    ...group('g-notes', 'Dice and notes', [
      { id: 'roll', label: 'Roll a die', make: mk(() => ({ op: 'var', name: freshName(env, 'roll'), value: call('random', 1, 6) } as Stmt)) },
      { id: 'remember', label: 'Remember a value for the steps after this', description: 'Work something out once, give it a name, and use the name later.', make: mk(() => ({ op: 'var', name: freshName(env, 'total'), value: 0 } as Stmt)) },
      { id: 'log', label: 'Write a message in the game log', make: mk(() => cmd('log', lit('Something happened.'))) },
    ]),
    ...group('g-game', 'Game and stages', [
      { id: 'end', label: 'End the game', description: 'You win. Change who wins afterwards.', make: mk(() => cmd('endGame', { op: 'list', items: [ref('me')] })) },
      { id: 'goto', label: 'Go to another stage', disabled: env.def.phases.length > 0 ? undefined : 'Needs a stage first.', make: mk(() => cmd('goto', lit(env.def.phases[0]?.id ?? ''))) },
    ]),
    ...group('g-ask', 'Ask a question', [
      ...questionStarters(env, piece),
      ...(env.inPrompt ? [
        { id: 'resume', label: 'Go ahead with the move the player was about to make', description: 'For a question asked before a move.', make: mk(() => cmd('resume')) },
        { id: 'cancel', label: 'Cancel the move the player was about to make', make: mk(() => cmd('cancel')) },
      ] : []),
    ]),
    ...group('g-routine', 'Run a routine', env.procedures.map(p => ({ id: `proc-${p.id}`, label: `Run the routine ${p.id}`, make: mk(() => cmd(p.id, ...p.params.map(() => 0 as Expr))) }))),
  ]
}

/** "Move the amounts chosen from a place to another": one for each pick of amounts. */
function amountMoveStarters(env: Env, a: Expr | undefined, b: Expr | undefined): Starter<Stmt>[] {
  return env.params.filter(p => pickClass(p) === 'amounts').map(p => {
    const from = playerPlaces(env)[0] ? get(ref('me'), playerPlaces(env)[0]) : a
    const to = b && from && keyOf(b) !== keyOf(from) ? b : a && from && keyOf(a) !== keyOf(from) ? a : b ?? a
    const by = amountKinds(p, env.def)?.by
    return { id: `moveAmounts-${p.name}`, label: `Move ${describe(ref(p.name), env) ?? p.name} to a place`, disabled: from && to ? undefined : noPlace, make: () => cmd('moveAmounts', from as Expr, to as Expr, ref(p.name), ...(by ? [lit(by)] : [])) } as Starter<Stmt>
  })
}

/** "Ask a player a question": one entry for each question the game has. */
function questionStarters(env: Env, piece: Expr | undefined): Starter<Stmt>[] {
  const prompts = env.def.prompts ?? []
  if (prompts.length === 0) return [{ id: 'ask', label: 'Ask a player a question', disabled: 'Needs a question first. Add one from the Add tab.' }]
  const given = (n: number): Expr[] => Array.from({ length: n }, () => piece ?? 0)
  const said = (p: { id: string; text: Expr }): string => {
    const w = plainWords(p.text)
    return w ? `\u201C${w.length > 50 ? `${w.slice(0, 47)}...` : w}\u201D` : p.id
  }
  return [
    ...prompts.filter(p => p.id).map(p => ({ id: `ask-${p.id}`, label: `Ask the player a question: ${said(p)}`, make: () => cmd('prompt', ref('me'), lit(p.id), ...given((p.params ?? []).length)) } as Starter<Stmt>)),
    ...(env.canHold ? prompts.filter(p => p.id).map(p => ({
      id: `hold-${p.id}`, label: `First ask ${said(p)}, then carry on`, description: 'Holds this move until the player answers. It goes first.',
      make: () => cmd('hold', lit(p.id), ...given((p.params ?? []).length)),
    } as Starter<Stmt>)) : []),
  ]
}

/** What a value is first set to: its first declared choice, else 0. */
function firstOf(env: Env, id: string | undefined): Expr {
  const dc = id ? declaredChoices(env.def, id) : null
  if (!dc) return 0
  return typeof dc.values[0] === 'number' ? dc.values[0] : lit(String(dc.values[0]))
}

/** One "Set <value> to yes" entry for each yes-or-no value, and one for each text value. */
function setToggleStarters(env: Env): Starter<Stmt>[] {
  const target = (x: { id: string; scope: string }): Expr => (x.scope === 'shared' ? ref(x.id) : get(ref('me'), x.id))
  return [
    ...env.def.vars.filter(x => x.compute === undefined && (x.type === 'toggle' || typeof x.initial === 'boolean')).slice(0, 8).map(x => ({ id: `settoggle-${x.id}`, label: `Set ${x.label || x.id} to yes or no`, make: () => assign(target(x), true) } as Starter<Stmt>)),
    ...env.def.vars.filter(x => x.compute === undefined && x.type === 'text' && !declaredChoices(env.def, x.id)).slice(0, 8).map(x => ({ id: `settext-${x.id}`, label: `Set ${x.label || x.id} to some words`, make: () => assign(target(x), lit('')) } as Starter<Stmt>)),
  ]
}

/** One "Set <value> to a choice" entry for each value that has declared choices, so a choice is one click away. */
function setChoiceStarters(env: Env): Starter<Stmt>[] {
  return env.def.vars.filter(x => x.compute === undefined && declaredChoices(env.def, x.id)).slice(0, 8).map(x => ({
    id: `setchoice-${x.id}`, label: `Set ${x.label || x.id} to one of its choices`,
    make: () => assign(x.scope === 'shared' ? ref(x.id) : get(ref('me'), x.id), firstOf(env, x.id)),
  } as Starter<Stmt>))
}

/** A first test to edit: the first piece in hand is a first value of its best column, else the first place is not empty, else a value is at least 1. */
function defaultConditionRaw(env: Env): Expr {
  const noun = pieceNouns(env)[0]
  const col = bestColumn(env.def)
  if (noun && col) return bin('==', get(ref(noun), col), firstColumnValue(env.def, col))
  const a = somePlace(env)
  if (a) return isSomething(a)
  const v = env.def.vars.find(x => x.compute === undefined)
  if (v) return bin('>=', v.scope === 'shared' ? ref(v.id) : get(ref('me'), v.id), 1)
  return bin('==', 1, 1)
}

const sentenceCase = (t: string): string => (t.length > 0 ? t[0].toUpperCase() + t.slice(1) : t)

/** The most entries "Add condition" shows at once; the rest sit behind "More\u2026". */
export const CONDITION_CAP = 8

/** Piece columns that tell pieces apart (two or more values), the most telling first. */
function tellingColumns(def: Env['def']): string[] {
  return [...knownProps(def)].filter(([, vs]) => vs.length > 1).sort((a, b) => b[1].length - a[1].length).map(([k]) => k)
}

/**
 * The tests "Add condition" offers, each a whole "subject, test, value" sentence in the game's own words, typed to what the rule is about:
 * a rule about a piece (a card played, a card chosen) offers that piece's columns first, a rule about a changed value offers the new value first.
 * Past `CONDITION_CAP` the rest go behind "More\u2026".
 */
/** The tests a walk can ask of one link or one space: each value it has. */
function subjectStarters(env: Env): Starter<Expr>[] {
  const out: Starter<Expr>[] = []
  for (const [nm, sub] of Object.entries(env.subjects ?? {})) {
    const who = sentenceCase(sub.word)
    for (const col of sub.cols) {
      const dc = declaredChoices(env.def, col)
      const bv = (env.def.boards ?? []).flatMap(b => b.vars ?? []).find(v => v.id === col)
      const first: Expr = dc ? (typeof dc.values[0] === 'number' ? dc.values[0] : lit(String(dc.values[0]))) : bv?.type === 'toggle' || typeof bv?.initial === 'boolean' ? true : bv?.type === 'number' || typeof bv?.initial === 'number' ? 1 : lit('')
      out.push({ id: `is-${nm}-${col}`, label: `${who}\u2019s ${spaced(col)} is\u2026`, opensValue: true, make: () => bin('==', get(ref(nm), col), first) })
    }
  }
  return out
}

/** For every space a rule can name (a pick of a space, the item of "only those that", a walk's space): it is empty, it has a piece, it has one of yours (when pieces can belong to a player). */
function spaceStarters(env: Env): Starter<Expr>[] {
  const mine = env.def.components.some(c => c.scope === 'player')
  const noun = generalNoun(env.def)
  const names: { name: string; who: string }[] = [
    ...env.params.filter(p => pickClass(p) === 'one' && !p.numeric && itemsOf(p.from, env.def) === 'space').map(p => ({ name: p.name, who: sentenceCase(describe(ref(p.name), env) ?? p.name) })),
    ...(env.placeVars ?? []).map(nm => ({ name: nm, who: sentenceCase(describe(ref(nm), env) ?? nm) })),
    ...Object.entries(env.subjects ?? {}).filter(([, sub]) => sub.kind === 'space').map(([nm, sub]) => ({ name: nm, who: sentenceCase(sub.word) })),
  ]
  return names.flatMap(({ name, who }) => [
    { id: `spaceEmpty-${name}`, label: `${who} is empty`, make: () => isNothing(ref(name)) },
    { id: `spaceHas-${name}`, label: `${who} has a ${noun}`, make: () => isSomething(ref(name)) },
    ...(mine ? [{ id: `spaceMine-${name}`, label: `${who} has one of yours`, make: () => hasOneOfYours(ref(name)) }] : []),
  ] as Starter<Expr>[])
}

/** "Any of a list…", "Every one of a list…", "None of a list…": a test over the spaces of the board (else the first list in reach), to change to the list and test wanted. */
function quantifierStarters(env: Env): Starter<Expr>[] {
  const board = (env.def.boards ?? []).find(b => b.id && b.scope !== 'player')
  const L = board ? call('spaces', ref(board.id)) : listChoices(env)[0]?.node
  if (L === undefined) return []
  const make = (quant: 'any' | 'all' | 'none') => (): Expr => {
    const nm = freshName(env, 'x')
    const ek = elemKindOf(L, env)
    const c = call(quant === 'all' ? 'all' : 'any', L, lambda(nm, formulaCondition(bindElem(env, nm, ek))))
    return quant === 'none' ? not(c) : c
  }
  return [{ id: 'anyOf', label: 'Any of a list\u2026', make: make('any') }, { id: 'allOf', label: 'Every one of a list\u2026', make: make('all') }, { id: 'noneOf', label: 'None of a list\u2026', make: make('none') }]
}

/** What a board can be asked once it holds pieces: it is full, and (with pieces that belong to players) any player has a line of them. */
function boardStarters(env: Env): Starter<Expr>[] {
  const b = (env.def.boards ?? []).find(x => x.id && x.scope !== 'player')
  if (!b) return []
  const board = ref(b.id)
  const name = b.label || spaced(b.id)
  const out: Starter<Expr>[] = [{ id: 'boardFull', label: `${sentenceCase(name)} is full`, make: () => writePattern('full', { board }, env) }]
  if (env.def.components.some(c => c.scope === 'player') && directionsOfBoard(env.def, b.id).length > 0) out.push({ id: 'anyLine', label: `Any player has 3 in a line on ${name}`, make: () => writePattern('anyLine', { n: 3, board }, env) })
  return out
}

/** "<place> holds the amounts chosen": one for each place that can pay, for each pick of amounts. */
function amountStarters(env: Env): Starter<Expr>[] {
  const out: Starter<Expr>[] = []
  const places = [playerPlaces(env)[0] ? get(ref('me'), playerPlaces(env)[0]) : undefined, stockPlace(env) ? ref(stockPlace(env) as string) : undefined].filter((x): x is Expr => x !== undefined)
  for (const p of env.params.filter(x => pickClass(x) === 'amounts')) {
    const by = amountKinds(p, env.def)?.by
    for (const pl of places) out.push({ id: `holds-${p.name}-${keyOf(pl)}`, label: `${sentenceCase(describe(pl, env) ?? 'it')} holds ${describe(ref(p.name), env) ?? p.name}`, make: () => call('hasAmounts', pl, ref(p.name), ...(by ? [lit(by)] : [])) })
  }
  return out
}

function conditionStartersRaw(env: Env): Starter<Expr>[] {
  if (env.subjects) return [...subjectStarters(env), ...spaceStarters(env)]
  const a = somePlace(env)
  const cols = tellingColumns(env.def)
  const nouns = pieceNouns(env).slice(0, 2)
  const nv = env.def.vars.find(x => x.compute === undefined && varType(x) === 'number')
  const pz = playerPlaces(env)[0]
  const dc = env.watchName ? declaredChoices(env.def, env.watchName) : null
  const first: Expr = dc ? (typeof dc.values[0] === 'number' ? dc.values[0] : lit(String(dc.values[0]))) : 0
  const said = (n: Expr): string => describe(n, env) ?? 'it'
  const out: Starter<Expr>[] = []
  if (env.events.includes('new')) out.push({ id: 'newIs', label: 'The new value is\u2026', opensValue: true, make: () => bin('==', ref('new'), first) })
  for (const nm of nouns) for (const col of cols.slice(0, 3)) out.push({ id: `is-${nm}-${col}`, label: `${sentenceCase(said(ref(nm)))}\u2019s ${spaced(col)} is\u2026`, opensValue: true, make: () => bin('==', get(ref(nm), col), firstColumnValue(env.def, col)) })
  const col0 = cols[0]
  if (col0 && nouns[0] && a) out.push({ id: 'match', label: `${sentenceCase(said(ref(nouns[0])))}\u2019s ${spaced(col0)} is the same as ${said(a)}\u2019s top ${generalNoun(env.def)}`, make: () => bin('==', get(ref(nouns[0]), col0), get(call('last', a), col0)) })
  if (a) {
    out.push({ id: 'empty', label: `${sentenceCase(said(a))} is empty`, make: () => isNothing(a) })
    out.push({ id: 'notEmpty', label: `${sentenceCase(said(a))} is not empty`, make: () => isSomething(a) })
  }
  if (nv) { const sv = nv.scope === 'shared' ? ref(nv.id) : get(ref('me'), nv.id); out.push({ id: 'compare', label: `${sentenceCase(said(sv))} is at least\u2026`, make: () => bin('>=', sv, 1) }) }
  if (pz) out.push({ id: 'anyPlayer', label: `Any player has an empty ${zoneLabel(env.def, pz)}`, make: () => { const nm = freshName(env, 'p'); return call('any', ref('players'), lambda(nm, isNothing(get(ref(nm), pz)))) } })
  out.unshift(...spaceStarters(env), ...amountStarters(env))
  out.push(...boardStarters(env), ...quantifierStarters(env))
  if (out.length === 0) out.push({ id: 'compare', label: 'A number is at least\u2026', make: () => bin('>=', 1, 1) })
  if (out.length <= CONDITION_CAP) return out
  return [...out.slice(0, CONDITION_CAP - 1), { id: 'more', label: 'More\u2026', children: out.slice(CONDITION_CAP - 1) }]
}

function rebindStarters<T>(list: Starter<T>[]): Starter<T>[] {
  return list.map(s => ({ ...s, label: s.id === 'drawMe' ? s.label.replace(/^You draw/, 'The current player draws') : s.id === 'drawNext' || s.id === 'drawNext2' ? s.label.replace(/^Next player draws/, 'The player after them draws') : s.label, ...(s.make ? { make: (): T => rebindMe((s.make as () => T)()) } : {}), ...(s.children ? { children: rebindStarters(s.children) } : {}) }))
}
export const stepStarters = (env: Env): Starter<Stmt>[] => (env.noMe ? rebindStarters(stepStartersRaw(env)) : stepStartersRaw(env))
export const conditionStarters = (env: Env): Starter<Expr>[] => (env.noMe ? rebindStarters(conditionStartersRaw(env)) : conditionStartersRaw(env))
export const defaultCondition = (env: Env): Expr => (env.noMe ? rebindMe(defaultConditionRaw(env)) : defaultConditionRaw(env))

export { isCall, withPiece, withPlayer }
