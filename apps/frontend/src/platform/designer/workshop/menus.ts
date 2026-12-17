// What each thing's action menu offers. Entries are phrased as what the designer wants to do.
import type { GameDefinition } from '../../../engine/types'
import * as C from './commands'
import * as K from './comfort'
import * as P from './promptModel'
import * as I from './inputCmds'
import { EditResult, appendAfter, insertBefore, moveStage } from './flow/flowModel'
import { GAME, Thing, indexOfThing, nameOf, sectionOf, splitSpace } from './model'

export type MenuGroup = 'add' | 'change' | 'organise' | 'remove'
export type UiVerb = 'addon' | 'rename' | 'picture' | 'moveTo' | 'uses' | 'recipes' | 'delete' | 'faces' | 'sheetUse' | 'boardPicture' | 'matPicture' | 'icons' | 'library' | 'look'

export interface MenuEntry {
  id: string
  label: string
  group: MenuGroup
  /** Why the entry cannot run, or a short explanation. */
  description?: string
  /** Set when the entry cannot be used yet; it stays visible and says why. */
  disabled?: string
  run?: C.Cmd
  /** Needs the interface rather than the definition (rename, picture, move to). */
  ui?: UiVerb
  /** A second level, shown as a list to drill into. */
  children?: MenuEntry[]
  shortcut?: string
}

export interface MenuContext { stage?: string }

/** A turn-strip edit as a command: a stage goes in or moves the way the strip does it, so none is left that nothing leads to. A refusal is said, and nothing changes. */
const viaFlow = (make: (d: GameDefinition) => EditResult): C.Cmd => d => {
  const r = make(d)
  return r.ok ? { def: r.def, select: r.stageId ? { kind: 'stage', id: r.stageId } : undefined, message: r.message } : { def: d, message: r.reason }
}

const E = (id: string, label: string, group: MenuGroup, extra: Partial<MenuEntry> = {}): MenuEntry => ({ id, label, group, ...extra })

/** "Only with option...": ties a thing to an option (its `when`). Opens the thing's settings at that field. */
function onlyWith(def: GameDefinition, t: Thing): MenuEntry | null {
  const sec = sectionOf(t.kind)
  if (!sec || t.kind === 'option') return null
  const has = (def.options ?? []).some(o => o.id)
  return E('onlyWith', 'Only with option...', 'change', {
    disabled: has ? undefined : 'No options yet. Add one from the game menu (Add an option), then come back.',
    description: 'Leave this out unless the host switches an option on.',
    run: d => { const i = indexOfThing(d, t); return i < 0 ? null : { def: d, select: t, focus: `${sec.root}[${i}].when`, message: `Choose which option ${nameOf(d, t)} belongs to.` } },
  })
}

function organise(_def: GameDefinition, t: Thing, withPicture: boolean): MenuEntry[] {
  const sec = sectionOf(t.kind)
  const out: MenuEntry[] = [E('rename', 'Rename...', 'change', { ui: 'rename', shortcut: 'F2' })]
  const ow = onlyWith(_def, t)
  if (ow) out.push(ow)
  if (withPicture) out.push(E('picture', 'Give it a picture...', 'change', { ui: t.kind === 'piece' ? 'faces' : 'matPicture', description: t.kind === 'piece' ? 'How it looks: plain, a picture with its name, or a full picture.' : 'A picture behind it, such as a player mat.' }))
  if (sec) {
    out.push(E('duplicate', 'Duplicate', 'organise', { run: d => C.duplicateThing(d, t), shortcut: 'Ctrl+D' }))
    out.push(E('moveTo', 'Move to...', 'organise', { ui: 'moveTo', description: 'Choose a position in the list.' }))
  }
  out.push(E('uses', 'Where is this used?', 'organise', { ui: 'uses' }))
  out.push(E('delete', 'Delete', 'remove', { ui: 'delete', shortcut: 'Del' }))
  return out
}

function stateEntries(def: GameDefinition, kind: 'piece' | 'place' | 'board', id: string): MenuEntry[] {
  const state = kind === 'piece' ? def.components.find(x => x.id === id)?.state : kind === 'place' ? def.zones.find(x => x.id === id)?.state : (def.boards ?? []).find(x => x.id === id)?.state
  const keys = Object.keys(state ?? {})
  return [E('whenChanges', 'When one of its values changes...', 'add', {
    disabled: keys.length === 0 ? `Needs a changeable value first. Use ${kind === 'piece' ? 'Give it a changeable value' : 'Give it a changeable value'}.` : undefined,
    children: keys.map(k => E(`wc-${k}`, k, 'add', { run: d => C.whenWatched(d, `${id}.${k}`, `${id} ${k}`) })),
  })]
}

function placeChoices(def: GameDefinition, play: 'any' | 'player' | 'shared', run: (placeId: string) => C.Cmd): MenuEntry[] {
  return def.zones.filter(z => play === 'any' || z.scope === play).map(z => E(`place-${z.id}`, z.label || z.id, 'add', { run: run(z.id), description: z.scope === 'player' ? 'One for each player' : 'Shared' }))
}

export function buildMenu(def: GameDefinition, t: Thing, ctx: MenuContext = {}): MenuEntry[] {
  const id = t.id
  switch (t.kind) {
    case 'piece': {
      const needPlace = def.zones.length === 0 ? 'Needs a place first. Add a place from the Add list.' : undefined
      return [
        E('played', 'When this is played...', 'add', { run: d => C.whenPlayed(d, id, ctx.stage), description: 'Adds an action to play it from a hand.' }),
        E('onlyIf', 'Only allow playing this if...', 'add', { run: d => C.whenPlayed(d, id, ctx.stage, true) }),
        E('arrives', 'When this arrives somewhere...', 'add', { run: d => C.whenPieceMoves(d, id, 'arrives') }),
        E('leaves', 'When this leaves a place...', 'add', { run: d => C.whenPieceMoves(d, id, 'leaves') }),
        E('power', 'Give it a power', 'add', { run: d => C.givePower(d, id), description: 'A named ability you can run from your rules.' }),
        E('sheet', 'Use a sheet...', 'change', { ui: 'sheetUse', description: 'A different picture from one sheet for each piece.' }),
        E('trait', 'Give it numbers or traits', 'add', { run: d => C.addTrait(d, id) }),
        ...stateEntries(def, 'piece', id),
        E('declared', 'Give it a changeable value...', 'add', { description: 'Something rules can change, such as which way it faces. Say what it can be.', children: C.DECLARED_KINDS.map(k => E(`decl-${k.id}`, k.label, 'add', { run: d => C.addDeclaredValue(d, t, k.id) })) }),
        E('hideit', 'Hide it from other players', 'add', { run: d => C.hidePiece(d, id), description: 'Only its owner can see it once it moves.' }),
        E('startsHere', 'Put some on the table...', 'add', { disabled: needPlace, children: placeChoices(def, 'shared', p => d => C.startHere(d, id, p)) }),
        E('deal', 'Give some to each player...', 'add', {
          disabled: def.zones.some(z => z.scope === 'player') ? undefined : 'Needs a place that belongs to each player, such as a hand.',
          children: placeChoices(def, 'player', p => d => C.startHere(d, id, p)),
        }),
        ...organise(def, t, true),
      ]
    }
    case 'place': {
      const z = def.zones.find(x => x.id === id)
      return [
        E('arrives', 'When something arrives here...', 'add', { run: d => C.whenPlaceChanges(d, id, 'arrives') }),
        E('leaves', 'When something leaves here...', 'add', { run: d => C.whenPlaceChanges(d, id, 'leaves') }),
        E('take', 'Players can take from here', 'add', { run: d => C.takeFromHere(d, id, ctx.stage), description: 'Adds an action that moves a piece from here into a hand.' }),
        E('put', 'Players can put things here', 'add', { run: d => C.putInHere(d, id, ctx.stage) }),
        E('hide', z?.scope === 'player' ? 'Hide it from other players' : 'Hide what is here from everyone',
          'add', { run: d => C.setPlace(d, id, { visibility: z?.scope === 'player' ? 'owner' : 'hidden' }, `${id} is now hidden.`) }),
        E('top', 'Show only the top piece', 'add', { run: d => C.setPlace(d, id, { visibility: 'top', layout: 'pile' }, `${id} now shows only its top piece.`) }),
        E('setup', 'Set it up with...', 'add', {
          disabled: def.components.length === 0 ? 'Needs a piece first. Add one from the Add list.' : undefined,
          children: def.components.map(c => E(`with-${c.id}`, c.id, 'add', { run: d => C.startHere(d, c.id, id) })),
        }),
        ...stateEntries(def, 'place', id),
        E('declared', 'Give it a changeable value...', 'add', { description: 'Something rules can change, such as whether it is open.', children: C.DECLARED_KINDS.map(k => E(`decl-${k.id}`, k.label, 'add', { run: d => C.addDeclaredValue(d, t, k.id) })) }),
        E('shuffle', 'Shuffle it when the game starts', 'add', { run: d => C.shuffleAtStart(d, id) }),
        E('limit', 'Limit how many fit', 'add', { run: d => C.limitPlace(d, id), description: 'A check that refuses a move into a full place.' }),
        ...organise(def, t, true),
      ]
    }
    case 'board': return [
      ...stateEntries(def, 'board', id),
      E('declared', 'Give each space a changeable value...', 'add', { description: 'Something rules can change on a space, such as whether it is flooded.', children: C.DECLARED_KINDS.map(k => E(`decl-${k.id}`, k.label, 'add', { run: d => C.addDeclaredValue(d, t, k.id) })) }),
      E('picture', 'Put it on a picture board...', 'change', { ui: 'boardPicture', description: 'A picture behind the board, with spaces you place by hand.' }),
      ...organise(def, t, false),
    ]
    case 'space': {
      const [b, s] = splitSpace(id)
      const key = `${b}@${s}`
      return [
        E('place', 'Place it on the picture...', 'change', { ui: 'boardPicture', description: 'Drag it into position on the board picture.' }),
        E('arrives', 'When a piece lands on this space...', 'add', { run: d => ({ ...C.whenPlaceChanges(d, key, 'arrives'), message: `Added rule: when a piece lands on ${s}. Choose what happens.` }) }),
        E('leaves', 'When a piece leaves this space...', 'add', { run: d => C.whenPlaceChanges(d, key, 'leaves') }),
        E('setup', 'Set it up with...', 'add', {
          disabled: def.components.length === 0 ? 'Needs a piece first.' : undefined,
          children: def.components.map(c => E(`with-${c.id}`, c.id, 'add', { run: d => C.startHere(d, c.id, key) })),
        }),
      ]
    }
    case 'value': {
      const v = def.vars.find(x => x.id === id)
      const perPlayer = v?.scope === 'player'
      return [
        E('reaches', 'When this reaches...', 'add', { run: d => C.whenValueChanges(d, id, true) }),
        E('changes', 'When this changes...', 'add', { run: d => C.whenValueChanges(d, id, false) }),
        E('firstTo', 'First to reach a number wins', 'add', { disabled: perPlayer ? undefined : 'Only works for a value each player has.', run: d => C.firstToReach(d, id) }),
        E('highest', 'Use it as the final score', 'add', { disabled: perPlayer ? undefined : 'Only works for a value each player has.', run: d => C.usePieceAsScore(d, id), description: 'Used for rankings when the game ends.' }),
        E('changeWhen', 'Change it when...', 'add', {
          children: [
            E('cw-acted', 'A player does an action (adds 1)', 'add', { run: d => C.changeValueWhen(d, id, 'acted') }),
            E('cw-turn', 'The turn passes (adds 1)', 'add', { run: d => C.changeValueWhen(d, id, 'turn') }),
            E('cw-moved', 'A piece moves (adds 1)', 'add', { disabled: perPlayer ? 'Only works for a value the whole game shares.' : undefined, run: d => C.changeValueWhen(d, id, 'moved') }),
          ],
        }),
        E('declare', 'Say what it can be...', 'change', { run: d => ({ def: d, select: t, focus: `vars[${def.vars.findIndex(x => x.id === id)}].type`, message: 'Choose what kind of value it is and what it may be.' }) }),
        E('icon', 'Give it an icon...', 'change', { ui: 'icons', description: 'A small picture beside its number.' }),
        E('start', 'Start at...', 'change', { run: d => C.setValue(d, id, {}, `Choose where ${id} starts.`) }),
        E('private', perPlayer ? 'Make it private to each player' : 'Hide it from everyone', 'change', { run: d => C.setValue(d, id, { visibility: perPlayer ? 'owner' : 'hidden' }, `${id} is now hidden from other players.`) }),
        E('public', 'Make it public', 'change', { run: d => C.setValue(d, id, {}, `${id} is public.`, ['visibility']) }),
        E('show', v?.show ? 'Hide it on the table' : 'Show it on the table', 'change', { run: d => C.setValue(d, id, { show: !v?.show }, v?.show ? `${id} is no longer shown.` : `${id} is now shown on the table.`) }),
        E('calc', 'Calculate it from other things', 'change', { run: d => C.setValue(d, id, { compute: '' }, `${id} is now calculated. Say how.`, ['initial']) }),
        ...organise(def, t, false),
      ]
    }
    case 'stage': {
      const otherActions = def.actions.filter(a => !(def.phases.find(p => p.id === id)?.actions ?? []).includes(a.id))
      const st = def.phases.find(p => p.id === id)
      const i = def.phases.findIndex(p => p.id === id)
      return [
        E('addAction', 'Add something players can do here', 'add', {
          children: [
            E('blank', 'Something else (blank)', 'add', { run: d => C.addAction(d, id, 'blank') }),
            E('pass', 'Pass', 'add', { run: d => C.addAction(d, id, 'pass') }),
            E('take', 'Take a card', 'add', { run: d => C.addAction(d, id, 'take') }),
            E('play', 'Play a card', 'add', { run: d => C.addAction(d, id, 'play') }),
            ...otherActions.map(a => E(`use-${a.id}`, `Use ${a.label || a.id}`, 'add', { run: d => C.allowInStage(d, a.id, id) })),
          ],
        }),
        E('who', 'Who acts here?', 'add', {
          children: [
            E('current', 'The current player', 'add', { run: d => C.setStage(d, id, {}, `${id}: the current player acts.`, undefined, ['active']) }),
            E('all', 'Everyone', 'add', { run: d => C.setStage(d, id, { active: 'all' }, `${id}: everyone can act.`) }),
          ],
        }),
        E('simul', st?.mode === 'simultaneous' ? 'Take turns one at a time' : 'Everyone chooses at once', 'add', {
          run: d => st?.mode === 'simultaneous' ? C.setStage(d, id, {}, `${id}: one at a time.`, undefined, ['mode']) : C.setStage(d, id, { mode: 'simultaneous' }, `${id}: everyone chooses in secret, then all are revealed.`, 'afterAll'),
        }),
        E('time', 'Give it a time limit', 'add', { run: d => C.setStage(d, id, { timeLimit: '60', onTimeout: '' }, `${id} now has a 60 second limit. Change it if you like.`, 'timeLimit') }),
        E('enter', 'When this stage starts...', 'add', { run: d => C.setStage(d, id, { onEnter: st?.onEnter ?? '' }, `Say what happens when ${id} starts.`, 'onEnter') }),
        E('exit', 'When this stage ends...', 'add', { run: d => C.setStage(d, id, { onExit: st?.onExit ?? '' }, `Say what happens when ${id} ends.`, 'onExit') }),
        E('endHere', 'How a turn ends here...', 'add', {
          disabled: st?.mode === 'simultaneous' ? 'Everyone chooses at once here, so there is no turn to end.' : undefined,
          children: K.END_OPTIONS.map(o => E(`end-${o.value}`, o.label, 'add', { description: o.hint, run: d => K.setEndModeStage(d, id, o.value) })),
        }),
        E('next', 'Go to the next stage when...', 'add', { disabled: def.phases.length < 2 ? 'Needs a second stage first.' : undefined, run: d => C.goToNextStageWhen(d, id) }),
        E('after', 'Add a stage after this', 'add', { run: viaFlow(d => appendAfter(d, id)) }),
        E('before', 'Add a stage before this', 'add', { run: viaFlow(d => insertBefore(d, id)) }),
        E('earlier', 'Move earlier', 'organise', { disabled: i === 0 ? 'It is already first.' : undefined, run: viaFlow(d => moveStage(d, id, -1)), shortcut: 'Alt+Left' }),
        E('later', 'Move later', 'organise', { disabled: i === def.phases.length - 1 ? 'It is already last.' : undefined, run: viaFlow(d => moveStage(d, id, 1)), shortcut: 'Alt+Right' }),
        ...organise(def, t, false),
      ]
    }
    case 'action': {
      return [
        E('routine', 'Turn its steps into a routine', 'add', { disabled: C.routineBlocker(def, t), run: d => C.turnIntoRoutine(d, t), description: 'Moves the steps into a named routine this action runs.' }),
        E('allow', 'Allow in stage...', 'add', {
          disabled: def.phases.length === 0 ? 'Needs a stage first.' : undefined,
          children: def.phases.map(p => {
            const on = p.actions?.includes(id) ?? false
            return E(`stage-${p.id}`, `${on ? 'Allowed in' : 'Allow in'} ${p.label || p.id}`, 'add', { description: on ? 'Choose to take it away.' : undefined, run: d => C.allowInStage(d, id, p.id, !on) })
          }),
        }),
        E('ask', 'Ask the player to choose...', 'add', {
          children: [
            E('pick', 'A piece or place', 'add', { run: d => C.addAskToAction(d, id, 'pick') }),
            E('many', 'Several pieces', 'add', { run: d => C.addAskToAction(d, id, 'pickMany') }),
            E('num', 'A number', 'add', { run: d => C.addAskToAction(d, id, 'number') }),
            E('word', 'A word', 'add', { run: d => C.addAskToAction(d, id, 'text') }),
          ],
        }),
        E('howDo', 'How players do it...', 'add', {
          description: 'Drag a piece, press a key, or double click.',
          children: [
            E('how-drag', 'Players can drag a piece', 'add', { disabled: I.noPickReason(def.actions.find(a => a.id === id)), run: d => I.addDragInput(d, id) }),
            E('how-key', 'A key takes the action', 'add', { run: d => I.addKeyInput(d, id) }),
            E('how-dbl', 'Double click a piece', 'add', { disabled: I.noPickReason(def.actions.find(a => a.id === id)), run: d => I.addGestureInput(d, id, 'doubleClick') }),
            E('how-long', 'Long press a piece', 'add', { disabled: I.noPickReason(def.actions.find(a => a.id === id)), run: d => I.addGestureInput(d, id, 'longPress') }),
          ],
        }),
        E('askFirst', 'Ask a question first...', 'add', {
          disabled: (def.prompts ?? []).length === 0 ? 'Needs a question first. Add one from the Add list.' : undefined,
          description: 'The move waits until the player answers.',
          children: (def.prompts ?? []).map(q => E(`hold-${q.id}`, promptName(q), 'add', { run: d => P.askFromAction(d, id, q.id, true) })),
        }),
        E('askAfter', 'Ask a question when this is done...', 'add', {
          disabled: (def.prompts ?? []).length === 0 ? 'Needs a question first. Add one from the Add list.' : undefined,
          children: (def.prompts ?? []).map(q => E(`askafter-${q.id}`, promptName(q), 'add', { run: d => P.askFromAction(d, id, q.id, false) })),
        }),
        E('sure', def.actions.find(a => a.id === id)?.confirm ? 'Stop asking \u201Care you sure?\u201D first' : 'Ask \u201Care you sure?\u201D first', 'add', {
          description: 'The player answers Yes or No before this happens.',
          run: d => K.setActionConfirm(d, id, !d.actions.find(a => a.id === id)?.confirm),
        }),
        E('noUndo', def.actions.find(a => a.id === id)?.undo === false ? 'Let players take this back' : 'Never let players take this back', 'add', {
          run: d => K.setActionUndoable(d, id, d.actions.find(a => a.id === id)?.undo === false),
        }),
        E('onlyIf', 'Only allow this if...', 'add', { run: d => C.addRequire(d, id) }),
        E('after', 'When this is done...', 'add', { run: d => C.whenActionDone(d, id) }),
        E('never', 'Never allow this when...', 'add', { run: d => C.neverAllow(d, id), description: 'A check that refuses the action.' }),
        ...organise(def, t, false),
      ]
    }
    case 'prompt': {
      const q = (def.prompts ?? []).find(x => x.id === id)
      return [
        E('fromAction', 'Ask it from an action...', 'add', {
          disabled: def.actions.length === 0 ? 'Needs an action first.' : undefined,
          children: def.actions.map(a => E(`from-${a.id}`, a.label || a.id, 'add', { run: d => P.askFromAction(d, a.id, id, false) })),
        }),
        E('fromRule', 'Ask it when a rule fires...', 'add', {
          disabled: (def.rules ?? []).length === 0 ? 'Needs a rule first.' : undefined,
          children: (def.rules ?? []).map(r => E(`fromr-${r.id}`, r.id, 'add', { run: d => P.askFromRule(d, r.id, id) })),
        }),
        E('addAnswer', 'Add an answer', 'add', {
          disabled: q?.choices ? undefined : 'Only a question with choices has answers to add.',
          run: d => ({ def: { ...d, prompts: (d.prompts ?? []).map(x => (x.id === id ? { ...x, choices: [...(x.choices ?? []), { id: P.choiceIdFrom('choice', (x.choices ?? []).map(c => c.id)), label: `Choice ${(x.choices ?? []).length + 1}` }] } : x)) }, select: t, message: 'Added an answer. Say what it is called and what it does.' }),
        }),
        E('timed', 'Give it a time limit', 'add', { run: d => ({ def: { ...d, prompts: (d.prompts ?? []).map(x => (x.id === id ? { ...x, timeLimit: x.timeLimit ?? '30' } : x)) }, select: t, message: 'The question now has a 30 second limit. Change it if you like.' }) }),
        ...organise(def, t, false),
      ]
    }
    case 'rule': return [
      E('askRule', 'Ask the current player a question...', 'add', {
        disabled: (def.prompts ?? []).length === 0 ? 'Needs a question first. Add one from the Add list.' : undefined,
        children: (def.prompts ?? []).map(q => E(`askr-${q.id}`, promptName(q), 'add', { run: d => P.askFromRule(d, id, q.id) })),
      }),
      E('routine', 'Turn its steps into a routine', 'add', { disabled: C.routineBlocker(def, t), run: d => C.turnIntoRoutine(d, t), description: 'Moves the steps into a named routine this rule runs.' }),
      ...organise(def, t, false),
    ]
    case 'game': return [
      E('library', 'Art library...', 'change', { ui: 'library', description: 'All your pictures: add, rename, replace, cut sheets.' }),
      E('faces', 'Give a piece a picture...', 'change', { ui: 'faces', description: 'Plain, a picture with its name, or a full picture.' }),
      E('sheetUse', 'Use a sheet for a piece...', 'change', { ui: 'sheetUse', description: 'A different picture from one sheet for each piece.' }),
      E('boardPicture', 'Put a board on a picture...', 'change', { ui: 'boardPicture', description: 'Place spaces by hand on a map or board picture.' }),
      E('icons', 'Icons for values and words...', 'change', { ui: 'icons' }),
      E('look', 'Table background and colours...', 'change', { ui: 'look', description: 'A background picture, colours and lettering.' }),
      E('recipes', 'Add a ready-made pattern...', 'add', { ui: 'recipes', description: 'Deal cards, take turns, draw, play, score, bid, roll a die.' }),
      E('end', 'How does it end?', 'add', {
        children: [
          ...def.vars.filter(v => v.scope === 'player').map(v => E(`first-${v.id}`, `First to reach a ${v.label || v.id} wins`, 'add', { run: d => C.firstToReach(d, v.id) })),
          ...def.zones.filter(z => z.scope === 'shared').map(z => E(`empty-${z.id}`, `When ${z.label || z.id} runs out`, 'add', { run: d => C.gameEndsWhenEmpty(d, z.id) })),
          ...def.zones.filter(z => z.scope === 'player').map(z => E(`hand-${z.id}`, `When someone empties their ${z.label || z.id}`, 'add', { run: d => C.gameEndsWhenHandEmpty(d, z.id) })),
          E('else', 'Something else (a rule that is checked all the time)', 'add', { run: d => C.asSoonAs(d) }),
        ],
      }),
      E('first', 'Who goes first?', 'change', {
        children: [
          E('first-seat', 'The first player (seat 1)', 'change', { run: d => C.whoGoesFirst(d, 'first') }),
          E('first-random', 'A random player', 'change', { run: d => C.whoGoesFirst(d, 'random') }),
        ],
      }),
      E('comfortUndo', 'Players can take moves back...', 'change', {
        children: K.UNDO_OPTIONS.map(o => E(`undo-${o.value}`, `${o.label}${K.undoOf(def) === o.value ? ' (now)' : ''}`, 'change', { description: o.hint, run: d => K.setUndo(d, o.value) })),
      }),
      E('comfortEnd', 'How a turn ends...', 'change', {
        children: K.END_OPTIONS.map(o => E(`end-${o.value}`, `${o.label}${K.gameEndMode(def) === o.value ? ' (now)' : ''}`, 'change', { description: o.hint, run: d => K.setEndModeAll(d, o.value) })),
      }),
      E('comfortAsk', 'Ask \u201Care you sure?\u201D before...', 'change', {
        children: K.CONFIRM_OPTIONS.map(o => E(`ask-${o.value}`, `${o.label}${K.confirmOf(def) === o.value ? ' (now)' : ''}`, 'change', { description: o.hint, run: d => K.setConfirmMeta(d, o.value) })),
      }),
      E('players', 'How many players?', 'change', { run: d => ({ def: d, select: GAME, focus: 'meta.minPlayers', message: 'Set the fewest and most players.' }) }),
      E('teams', def.meta.teams === 'seatParity' ? 'Remove teams' : 'Add teams', 'change', { run: d => ({ def: { ...d, meta: { ...d.meta, teams: d.meta.teams === 'seatParity' ? 'none' : 'seatParity' } }, select: GAME, message: d.meta.teams === 'seatParity' ? 'Teams removed.' : 'Players are now in two teams by seat.' }) }),
      E('option', 'Add an option...', 'add', {
        description: 'Something the host chooses when starting a table.',
        children: [
          E('opt-toggle', 'An on or off switch', 'add', { run: d => C.addOption(d, 'toggle') }),
          E('opt-choice', 'A choice from a list', 'add', { run: d => C.addOption(d, 'choice') }),
          E('opt-number', 'A number', 'add', { run: d => C.addOption(d, 'number') }),
        ],
      }),
      ...(def.extends ? [] : [E('addon', 'Make an add-on for this game', 'add', { ui: 'addon' as const, description: 'A new game that adds to this one, or takes parts out, without changing it.' })]),
      E('watch', 'When a count or calculation changes...', 'add', {
        description: 'For example when the draw pile runs out.',
        children: [
          ...def.zones.filter(z => z.scope === 'shared').map(z => E(`watch-${z.id}`, `The number of pieces in ${z.label || z.id}`, 'add', { run: d => C.whenWatched(d, `count(${z.id})`, `the number in ${z.id}`) })),
          E('watch-players', 'The number of players', 'add', { run: d => C.whenWatched(d, 'count(players)', 'the number of players') }),
        ],
      }),
      E('check', 'Never allow something when...', 'add', { run: d => C.neverAllow(d) }),
      E('question', 'Add a question the game can ask...', 'add', {
        description: 'A question a player answers: pick from choices, pick a piece, a number, text, yes or no.',
        children: P.KIND_OPTIONS.map(o => E(`q-${o.value}`, o.label, 'add', { description: o.hint, run: d => P.addPrompt(d, o.value) })),
      }),
      E('piece', 'Add a kind of piece', 'add', { run: d => C.addPiece(d, 'blank') }),
      E('place', 'Add a place', 'add', { run: d => C.addPlace(d, 'pile') }),
      E('value', 'Add a value', 'add', { run: d => C.addValue(d) }),
      E('valueChoice', 'Add a value that is one of some choices', 'add', { description: 'Such as the weather or the suit to match, with a word for each choice.', run: d => C.addValue(d, 'global', 'choice') }),
      E('stage', 'Add a stage', 'add', { run: d => C.addStage(d) }),
      E('action', 'Add something players can do', 'add', { run: d => C.addAction(d, ctx.stage) }),
      E('routine', 'Add a routine', 'add', { run: d => C.addRoutine(d) }),
      E('calc', 'Add a calculation', 'add', { run: d => C.addCalc(d) }),
      E('always', 'Add an always-checked rule', 'add', { run: d => C.asSoonAs(d), description: 'A rule that is checked all the time.' }),
    ]
    default: return organise(def, t, false)
  }
}

function promptName(q: { id: string; text: unknown }): string {
  const w = typeof q.text === 'string' ? /^"((?:[^"\\]|\\.)*)"$/.exec(q.text)?.[1] : undefined
  return w ? `${w.length > 50 ? `${w.slice(0, 47)}...` : w}` : q.id
}

/** Left out of the menus on purpose; listed in the final report. */
export function menuTitle(def: GameDefinition, t: Thing): string {
  return t.kind === 'game' ? nameOf(def, t) : nameOf(def, t)
}
