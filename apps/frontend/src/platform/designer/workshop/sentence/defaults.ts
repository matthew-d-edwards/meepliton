// New steps and conditions the "Add a step" and "Add a condition" menus start from. Each is a whole, valid piece the designer then edits.
import type { Expr, Stmt } from '../../../../engine/types'
import { assign, bin, call, cmd, get, isCall, isRef, lambda, lit, not, ref } from './ast'
import { Env, declaredChoices, knownProps, withPiece, withPlayer } from './env'
import { plainWords } from './plainText'

export interface Starter<T> { id: string; label: string; description?: string; disabled?: string; make?: () => T }

const sharedPlaces = (env: Env): string[] => env.def.zones.filter(z => z.scope === 'shared').map(z => z.id)
const playerPlaces = (env: Env): string[] => env.def.zones.filter(z => z.scope === 'player').map(z => z.id)

/** The place pieces start in, if that place is shared; else the first shared place. */
function stockPlace(env: Env): string | undefined {
  const fromSet = env.def.components.find(c => !c.perPlayer && env.def.zones.some(z => z.id === c.zone && z.scope === 'shared'))?.zone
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
export function freshName(env: Env, base: string): string {
  const taken = new Set<string>([...env.playerVars, ...env.pieceVars, ...env.numberVars, ...env.params.map(p => p.name), ...env.events, ...env.def.vars.map(v => v.id), ...env.def.zones.map(z => z.id), 'me', 'current', 'players', 'phase', 'order'])
  if (!taken.has(base)) return base
  let n = 2; while (taken.has(`${base}${n}`)) n++
  return `${base}${n}`
}

const noPlace = 'Needs a place first. Add one from the Add tab.'

export function stepStarters(env: Env): Starter<Stmt>[] {
  const a = somePlace(env)
  const b = a ? otherPlace(env, a) : undefined
  const piece: Expr | undefined = env.params.find(p => !p.numeric) ? ref(env.params.find(p => !p.numeric)?.name ?? '') : env.pieceVars[0] ? ref(env.pieceVars[0]) : a ? call('top', a) : undefined
  const v = env.def.vars.find(x => x.compute === undefined)
  const target: Expr | undefined = v ? (v.scope === 'global' ? ref(v.id) : get(ref('me'), v.id)) : undefined
  const needValue = 'Needs a value first. Add one from the Add tab.'
  const mk = <T,>(f: () => T): (() => T) => f
  return [
    { id: 'moveTop', label: 'Move the top piece of a place to another place', disabled: a && b ? undefined : noPlace, make: mk(() => cmd('moveTop', a as Expr, b as Expr, 1)) },
    { id: 'move', label: 'Move one piece to a place', disabled: piece && b ? undefined : noPlace, make: mk(() => cmd('move', piece as Expr, (b ?? a) as Expr)) },
    { id: 'moveAll', label: 'Move everything from a place to another place', disabled: a && b ? undefined : noPlace, make: mk(() => cmd('moveAll', a as Expr, b as Expr)) },
    { id: 'shuffle', label: 'Shuffle a place', disabled: a ? undefined : noPlace, make: mk(() => cmd('shuffle', a as Expr)) },
    { id: 'pass', label: 'Pass the turn to the next player', make: mk(() => assign(ref('current'), call('next', ref('me')))) },
    { id: 'add', label: 'Add to a value', disabled: target ? undefined : needValue, make: mk(() => assign(target as Expr, bin('+', target as Expr, 1))) },
    { id: 'sub', label: 'Take away from a value', disabled: target ? undefined : needValue, make: mk(() => assign(target as Expr, bin('-', target as Expr, 1))) },
    { id: 'set', label: 'Set a value', disabled: target ? undefined : needValue, make: mk(() => assign(target as Expr, firstOf(env, v?.id))) },
    ...setChoiceStarters(env),
    ...setToggleStarters(env),
    { id: 'remember', label: 'Remember a value for the steps after this', description: 'Work something out once, give it a name, and use the name later.', make: mk(() => ({ op: 'var', name: freshName(env, 'total'), value: 0 } as Stmt)) },
    { id: 'roll', label: 'Roll a die', make: mk(() => ({ op: 'var', name: freshName(env, 'roll'), value: call('random', 1, 6) } as Stmt)) },
    { id: 'foreach', label: 'Do something for each player', make: mk(() => { const nm = freshName(env, 'p'); return { op: 'foreach', var: nm, in: ref('players'), do: [cmd('log', lit('A player takes part.'))] } as Stmt }) },
    {
      id: 'foreachMatch', label: 'Do something for each piece that matches a test', disabled: a ? undefined : noPlace,
      make: mk(() => { const nm = freshName(env, 'c'); const e2 = withPiece(env, nm); return { op: 'foreach', var: nm, in: call('filter', a as Expr, lambda(nm, defaultCondition(e2))), do: [cmd('log', lit('A piece matches.'))] } as Stmt }),
    },
    { id: 'ifElse', label: 'Do one thing if…, otherwise another', make: mk(() => ({ op: 'if', cond: defaultCondition(env), then: [cmd('log', lit('That happened.'))], else: [cmd('log', lit('That did not happen.'))] } as Stmt)) },
    { id: 'if', label: 'Do something only if…', make: mk(() => ({ op: 'if', cond: defaultCondition(env), then: [cmd('log', lit('That happened.'))] } as Stmt)) },
    { id: 'end', label: 'End the game', description: 'You win. Change who wins afterwards.', make: mk(() => cmd('endGame', { op: 'list', items: [ref('me')] })) },
    { id: 'goto', label: 'Go to another stage', disabled: env.def.phases.length > 0 ? undefined : 'Needs a stage first.', make: mk(() => cmd('goto', lit(env.def.phases[0]?.id ?? ''))) },
    { id: 'log', label: 'Write a message in the game log', make: mk(() => cmd('log', lit('Something happened.'))) },
    ...questionStarters(env, piece),
    ...(env.inPrompt ? [
      { id: 'resume', label: 'Go ahead with the move the player was about to make', description: 'For a question asked before a move.', make: mk(() => cmd('resume')) },
      { id: 'cancel', label: 'Cancel the move the player was about to make', make: mk(() => cmd('cancel')) },
    ] : []),
    ...env.procedures.map(p => ({ id: `proc-${p.id}`, label: `Run the routine ${p.id}`, make: mk(() => cmd(p.id, ...p.params.map(() => 0 as Expr))) })),
  ]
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
  const target = (x: { id: string; scope: string }): Expr => (x.scope === 'global' ? ref(x.id) : get(ref('me'), x.id))
  return [
    ...env.def.vars.filter(x => x.compute === undefined && (x.type === 'toggle' || typeof x.initial === 'boolean')).slice(0, 8).map(x => ({ id: `settoggle-${x.id}`, label: `Set ${x.label || x.id} to yes or no`, make: () => assign(target(x), true) } as Starter<Stmt>)),
    ...env.def.vars.filter(x => x.compute === undefined && x.type === 'text' && !declaredChoices(env.def, x.id)).slice(0, 8).map(x => ({ id: `settext-${x.id}`, label: `Set ${x.label || x.id} to some words`, make: () => assign(target(x), lit('')) } as Starter<Stmt>)),
  ]
}

/** One "Set <value> to a choice" entry for each value that has declared choices, so a choice is one click away. */
function setChoiceStarters(env: Env): Starter<Stmt>[] {
  return env.def.vars.filter(x => x.compute === undefined && declaredChoices(env.def, x.id)).slice(0, 8).map(x => ({
    id: `setchoice-${x.id}`, label: `Set ${x.label || x.id} to one of its choices`,
    make: () => assign(x.scope === 'global' ? ref(x.id) : get(ref('me'), x.id), firstOf(env, x.id)),
  } as Starter<Stmt>))
}

export function defaultCondition(env: Env): Expr {
  const a = somePlace(env)
  if (a) return not(call('isEmpty', a))
  const v = env.def.vars.find(x => x.compute === undefined)
  if (v) return bin('>=', v.scope === 'global' ? ref(v.id) : get(ref('me'), v.id), 1)
  return bin('==', 1, 1)
}

export function conditionStarters(env: Env): Starter<Expr>[] {
  const a = somePlace(env)
  const props = [...knownProps(env.def).keys()]
  const piece = env.params.find(p => !p.numeric)?.name ?? env.pieceVars[0]
  const v = env.def.vars.find(x => x.compute === undefined)
  const pz = playerPlaces(env)[0]
  const dc = env.watchName ? declaredChoices(env.def, env.watchName) : null
  const first: Expr = dc ? (typeof dc.values[0] === 'number' ? dc.values[0] : lit(String(dc.values[0]))) : 0
  return [
    ...(env.events.includes('new') ? [{ id: 'newIs', label: 'The new value is...', description: 'What the value became.', make: () => bin('==', ref('new'), first) } as Starter<Expr>] : []),
    { id: 'empty', label: 'A place is empty', disabled: a ? undefined : noPlace, make: () => call('isEmpty', a as Expr) },
    { id: 'notEmpty', label: 'A place is not empty', disabled: a ? undefined : noPlace, make: () => not(call('isEmpty', a as Expr)) },
    { id: 'compare', label: 'A value is at least a number', disabled: v ? undefined : 'Needs a value first. Add one from the Add tab.', make: () => bin('>=', (v?.scope === 'global' ? ref(v.id) : get(ref('me'), v?.id ?? '')), 1) },
    {
      id: 'match', label: 'A piece matches the top piece of a place',
      description: 'For example, the same suit.',
      disabled: !piece ? 'Needs a piece the player chose, or one that moved.' : !a ? noPlace : props.length === 0 ? 'Pieces need something to match, such as a suit.' : undefined,
      make: () => bin('==', get(ref(piece ?? ''), props[0]), get(call('top', a as Expr), props[0])),
    },
    {
      id: 'anyPlayer', label: 'Any player has an empty place of their own', disabled: pz ? undefined : 'Needs a place that belongs to each player.',
      make: () => { const nm = freshName(env, 'p'); return call('any', ref('players'), lambda(nm, call('isEmpty', get(ref(nm), pz ?? '')))) },
    },
  ]
}

export { isCall, withPiece, withPlayer }
