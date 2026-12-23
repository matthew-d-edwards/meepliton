import { DEFAULT_ANSWER, offered } from './blocks/moveAsk'
import { addItem } from './palette/items'
import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../scripts/exampleGames'
import type { Diagnostic, GameDefinition } from '../../../engine/types'
import { appendAfter } from './flow/flowModel'
import { CATALOGUE, applyFix, blockWords, explain, groupProblems, humanId, ownProblems, plainRuntime, problemsOf } from './problemWords'
import { buildFlow } from './flow/flowModel'
import { addBlock } from './blocks/blockModel'
import { previewable } from './previewApi'
import { NO_MORE } from './blocks/mech/move'
import { changeSettings } from './blocks/blockModel'

const examples = loadExamples()
const crazy = examples.get('crazy-eights') as GameDefinition
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T

// One real message for every template the server can send (src/Meepliton.Engine: Validation/Binder*.cs, Model/DefinitionLoader*.cs,
// Resolution/*, the script parser). `want` is the catalogue code the sentence must come from, and `say` the sentence.
interface Sample { code: string; path: string; message: string; say: RegExp; section?: string; fix?: string }
const S = (code: string, path: string, message: string, say: RegExp, extra: Partial<Sample> = {}): Sample => ({ code, path, message, say, ...extra })

const SAMPLES: Sample[] = [
  S('setup-step-fails', 'setup[0]', 'Game start: Roll the die does not run', /^Roll the die does not run$/),
  // The ten the Workshop meets most
  S('stage-no-way-on', 'phases[0]', "Phase 'play' has no actions, so its 'entered' rule must move on with goto(...), enter(...), leave() or end the game.", /^No moves yet$/),
  S('unknown-name', 'rules[0].if', "Unknown name 'discard'.", /^Uses \u201Cdiscard\u201D, which no longer exists$/, { section: 'Rules' }),
  S('stage-unknown-move', 'phases[0].actions', "Unknown action 'sneak'.", /^Allows \u201Csneak\u201D, which no longer exists$/, { fix: 'Remove it' }),
  S('move-in-no-stage', 'actions[3]', "Action 'pass' is not listed in any phase, so it can never be played.", /^Cannot be played: no stage allows it$/, { fix: 'Allow in Play' }),
  S('start-place-unknown', 'components[0].zone', "Unknown zone 'stock'.", /^Starts in \u201Cstock\u201D, which no longer exists$/, { section: 'Board & pieces' }),
  S('value-unknown', 'rules[1].var', "There is no variable 'points'.", /^Watches \u201Cpoints\u201D, which no longer exists$/),
  S('wrong-count', 'rules[0].if', 'count() takes 1 argument(s) (items) but 2 were given.', /^Gives \u201Ccount\u201D the wrong number of values$/),
  S('player-place-whose', 'rules[0].do', "'hand' is a player zone; say whose, for example me.hand.", /^Uses \u201CHand\u201D as shared, but it belongs to each player$/, { fix: 'Make it shared' }),
  S('counted-never-shown', 'vars[0]', "Derived variable 'activeSuit' is neither shown nor public, so nothing displays it.", /^Is counted but never shown to anyone$/, { fix: 'Show it' }),
  S('goto-unknown-stage', 'phases[0].rules[0].do', "goto(): there is no phase 'bidding'.", /^Goes to \u201Cbidding\u201D, which is not a stage$/),

  // Stages and flow
  S('stage-simultaneous-stuck', 'phases[0]', "Simultaneous phase 'play' has no 'resolved' rule, and no action or rule can leave it, so players would submit forever.", /^Everyone chooses, but nothing moves on$/),
  S('no-stage', 'phases', 'A game needs at least one phase.', /^The game needs at least one stage$/, { fix: 'Add a stage' }),
  S('timeout-needs-limit', 'phases[0].rules[0]', "A 'timeout' rule needs the phase to have a 'timeLimit': the number of seconds before it runs.", /^Has time-out steps but no time limit$/),
  S('limit-no-timeout', 'phases[0].timeLimit', "This time limit has no 'timeout' rule, so nothing happens when it runs out except that the clock starts again.", /^Nothing happens when time runs out$/),
  S('limit-no-timeout', 'prompts[0].timeLimit', 'This prompt has a time limit but no \'onTimeout\', so it is simply closed when the time runs out.', /^Nothing happens when time runs out$/),
  S('rule-event', 'rules[0].of', "A 'changed' rule names the variable or property it watches in 'of'.", /^A rule is missing a part it needs$/),
  S('reveal-needs-everyone', 'phases[0]', "A 'resolved' rule and 'resolveOrder' belong to simultaneous phases (set \"mode\": \"simultaneous\").", /^Reveal steps need everyone to choose at once$/),
  S('end-turn-early-needs-steps', 'phases[0].endTurn', "'anytime' needs a 'do': what ending the turn early does.", /^Ending the turn early needs steps$/),
  S('end-turn-ignored', 'phases[0].endTurn.do', "'do' only runs when 'anytime' is true, and is ignored.", /^Part of how a turn ends is ignored$/),
  S('end-turn-ignored', 'phases[0].endTurn.prompt', "'prompt' only applies to a manual end of turn and is ignored.", /^Part of how a turn ends is ignored$/),
  S('end-turn-shape', 'phases[0].endTurn', '\'endTurn\' must be "auto", "manual" or an object like { "mode": "manual", "anytime": true, "do": "..." }.', /^How a turn ends is not set up right$/),
  S('end-turn-everyone', 'phases[0].endTurn', 'A simultaneous phase has no turn to end; use undo to let players withdraw a locked-in choice.', /^Everyone-at-once stages have no turn to end$/),
  S('question-unknown', 'phases[0].endTurn.prompt', "There is no prompt 'sure'.", /^Asks \u201Csure\u201D, which no longer exists$/),
  S('question-unknown', 'actions[0].effect', "prompt(): there is no prompt 'sure'.", /^Asks \u201Csure\u201D, which no longer exists$/),
  S('question-values', 'actions[0].effect', "prompt(): prompt 'sure' takes 2 value(s) (a, b) but 1 were given.", /^Gives \u201Csure\u201D the wrong number of values$/),
  S('ask-first', 'actions[0].effect', "hold() must be the first statement of an action's effect: it asks the question before anything else happens.", /^Asking a question must come first$/),
  S('question-needs-answers', 'prompts[0]', "A prompt needs 'choices' (the buttons to press) or one of 'pick', 'order', 'number' or 'entry'.", /^A question needs answers or something to pick$/),
  S('question-both', 'prompts[0]', "A prompt has either 'choices' or an input ('pick', 'order', 'number', 'entry'), not both.", /^A question can only ask one kind of thing$/),
  S('question-both', 'prompts[0]', "A prompt asks for one thing: use only one of 'pick', 'order', 'number' or 'entry'.", /^A question can only ask one kind of thing$/),
  S('question-needs-steps', 'prompts[0].do', "A prompt that asks for a value needs a 'do' to use it (the value is called 'picked').", /^A question needs steps that use the answer$/),
  S('question-steps-ignored', 'prompts[0].do', "A prompt with 'choices' puts its scripts on the choices; this 'do' is ignored.", /^Steps on the question itself are ignored$/),
  S('timer-never-started', 'rules[0].timer', "No script starts a timer called 'bell' (use startTimer(\"bell\", seconds)), so this rule never runs.", /^Waits for \u201Cbell\u201D, which nothing starts$/),
  S('timer-length', 'rules[0].do', 'startTimer(): the time must be between 1 second and 86,400 seconds (a day), not 0.', /^A timer must run from 1 second to a day$/),
  S('timer-name', 'rules[0].do', "startTimer(): a timer's name is text of 1 to 40 characters.", /^A timer needs a short name$/),
  S('stage-unknown-move', 'rules[0].action', "Unknown action 'sneak'.", /^Watches \u201Csneak\u201D, which no longer exists$/),

  // Names and what they stand for
  S('player-value-whose', 'rules[0].if', "'activeSuit' is a player variable; say whose, for example me.activeSuit.", /^Needs to say whose \u201CSuit to match\u201D it means$/),
  S('player-value-assign', 'actions[0].effect', "'activeSuit' is a player variable; write it as player.activeSuit, for example me.activeSuit.", /^Needs to say whose \u201CSuit to match\u201D to change$/),
  S('calc-no-values', 'rules[0].if', "'hasPlay' is a function; call it like hasPlay(...).", /^Uses \u201C[A-Za-z ]+\u201D without giving it values$/),
  S('calc-unknown', 'rules[0].if', "Unknown function 'frobnicate'.", /^Uses \u201Cfrobnicate\u201D, which does not exist$/),
  S('pick-shape', 'actions[0].params[0]', "'revisit' only applies to an order with a 'start' and is ignored.", /^What the player picks is not set up right$/),
  S('pick-shape', 'actions[0].params[0]', "An order has either 'from' (the things to put in order) or 'start' (where a route begins), not both.", /^What the player picks is not set up right$/),
  S('step-unknown', 'actions[0].effect', "Unknown command 'teleport'.", /^Does \u201Cteleport\u201D, which the game does not know$/),
  S('calc-as-step', 'actions[0].effect', "'playable' is a function that returns a value; it cannot be used as a command.", /^Uses a calculation where a step is needed$/),
  S('step-as-value', 'rules[0].if', "'move' is a command; use it as a statement ending in ';', not inside an expression.", /^Uses a step where a value is needed$/),
  S('routine-as-value', 'rules[0].if', "'refill' is a procedure; it does not return a value, so call it as a statement ending in ';'.", /^Uses a routine where a value is needed$/),
  S('wrong-count', 'actions[0].effect', 'deal() takes 3 argument(s) (from, to, n) but 1 were given.', /^Gives \u201Cdeal\u201D the wrong number of values$/),
  S('part-look', 'view.card.partImage', 'A part look is a lambda written like s => expression.', /^A part look must be a calculation$/),
  S('modifier-shape', 'components[0].modifiers', 'A modifier is a lambda written like v => v - 1.', /^A power or modifier is not written right$/),
  S('lambda-misplaced', 'rules[0].if', 'A lambda (x => ...) is only allowed as an argument to a function that expects one.', /^Has a calculation in the wrong place$/),
  S('lambda-misplaced', 'rules[0].if', "filter() needs a lambda for 'test', written like x => expression.", /^Has a calculation in the wrong place$/),
  S('counted-assign', 'actions[0].effect', "'playable' is a derived variable (it has a 'compute') and cannot be assigned.", /^Tries to set a counted value$/),
  S('assign-fixed', 'actions[0].effect', "'rank' is a fixed property of a piece and cannot be assigned; declare it under the set's \"vars\" to make it changeable.", /^\u201Crank\u201D is fixed and cannot be changed$/),
  S('assign-not-changeable', 'actions[0].effect', "'hand' is not a player variable or piece state, so it cannot be assigned.", /^\u201CHand\u201D cannot be changed$/),
  S('assign-not-changeable', 'actions[0].effect', "Cannot assign to 'x': only player variables, 'team' and declared piece state can be assigned.", /^Sets \u201Cx\u201D, which no longer exists$/),
  S('assign-parameter', 'procedures[0].body', "'n' is a parameter and cannot be assigned to.", /^Tries to change something it was handed$/),
  S('assign-target', 'actions[0].effect', 'An assignment target must be a name or a property.', /^Changes something that cannot be changed$/),
  S('reserved-name', 'vars[0].id', "'foreach' is a reserved word and cannot be used as a name.", /^\u201Cforeach\u201D is a word the game keeps for itself$/),
  S('reserved-name', 'zones[0].id', "'score' is a built-in player property and cannot name a player zone.", /^\u201Cscore\u201D is a word the game keeps for itself$/),
  S('name-clash', 'vars[0]', "'hand' is already used by a zone; variables, zones, functions, parameters and built-ins share one namespace.", /^Shares its name with something else$/),
  S('name-clash', 'actions[0].params[0].name', "'hand' is already used by a zone.", /^Shares its name with something else$/),
  S('builtin-replaced', 'functions[0]', "'count' replaces the built-in function with the same name everywhere in this game.", /^Replaces a built-in calculation of the game$/),
  S('name-invalid', 'vars[0].id', "'2nd place' is not a valid name: use letters, digits and underscores, starting with a letter.", /^The name may only use letters, digits and _$/),
  S('name-invalid', 'rules[0].id', "'x y' is not a valid rule name: use letters, digits and underscores, starting with a letter.", /^The name may only use letters, digits and _$/),
  S('duplicate', 'rules[1].id', "Duplicate id 'emptyHand'.", /^Has the same name as another one$/),
  S('duplicate', 'actions[0].params[1].name', "Two parameters of one action are both called 'card'.", /^Has the same name as another one$/),
  S('recursion', 'functions[0]', "'playable' calls itself (directly or through other functions, derived variables or procedures); recursion is not allowed.", /^Calls itself, which is not allowed$/),
  S('chance-misplaced', 'actions[0].require[0]', 'random() cannot be used in a requirement, choice list, view or function, because those must give the same answer every time.', /^Uses chance where the answer must not change$/),
  S('watched-me', 'rules[1].of', "'me' cannot be used in a watched value: it is worked out for the game, not for one player.", /^A watched value cannot depend on one player$/),
  S('watch-limit', 'rules', 'At most 8 rules may watch an expression.', /^Too many rules watch a calculation$/),
  S('count-only', 'actions[0].params[0].max', "'hand' cannot be used here: a count can only use playerCount and the built-in functions.", /^A count can only use the number of players$/),
  S('option-unknown', 'rules[0].if', "There is no option called 'speed'. The options are: target.", /^Reads \u201Cspeed\u201D, which no longer exists$/),

  // Pieces, places, boards
  S('start-place-scope', 'components[0].zone', "Per-player pieces must start in a player zone, but 'deck' is a shared zone.", /^Each player\u2019s pieces start in \u201CDraw pile\u201D, which is shared$/, { fix: 'Make it each player\u2019s' }),
  S('start-place-scope', 'components[0].zone', "Components must start in a shared zone, but 'hand' is a player zone.", /^Starts in \u201CHand\u201D, which belongs to each player$/, { fix: 'Make it shared' }),
  S('space-unknown', 'boards[0].links[2].from', "Unknown space 'z9'.", /^A link goes to \u201Cz9\u201D, which is not a space$/),
  S('style-unknown', 'style.zones.stock', "There is no zone 'stock'.", /^Styles \u201Cstock\u201D, which no longer exists$/, { section: 'Look' }),
  S('picture-unknown', 'style.zones.deck.image', "There is no asset named 'felt' in 'assets'.", /^Uses a picture that is not in the game$/),
  S('picture-unknown', 'components[0].image', "The sheet 'icons' has no cell 'coin' (it has 4 cells, numbered from 0).", /^Uses a picture that is not in the game$/),
  S('power-unknown', 'actions[0].effect', "ask(): no piece type or item has an expression ability called 'bonus'.", /^Uses a power that no piece has$/),
  S('power-unknown', 'actions[0].effect', "modified(): no piece type or item has a modifier called 'buff', so the value never changes.", /^Uses a power that no piece has$/),
  S('make-piece-unknown', 'actions[0].effect', "create(): there is no piece type 'gem'.", /^Makes a piece type that does not exist$/),
  S('make-piece-shape', 'actions[0].effect', "create(): 'cards' cannot be made during play; use a piece type with no product and no perPlayer.", /^A piece of that type cannot be made in play$/),
  S('too-many-pieces', 'components', 'The game has more than 2000 component instances.', /^There are too many pieces on the table$/),
  S('over-limit', 'boards', 'A game can have at most 8 boards.', /^Goes over a size limit of the game$/),
  S('over-limit', 'boards[0]', 'A board can have at most 400 spaces (this one has 900).', /^Goes over a size limit of the game$/),
  S('start-value-not-allowed', 'actions[0].effect', "'purple' can never be a value of 'colour': it takes red, green or blue.", /^A value here can never be that$/),
  S('start-value-not-allowed', 'components[0].vars[0].initial', "The starting value 12 is not allowed for 'level': it must be a number from 0 to 10.", /^A value here can never be that$/),
  S('owner-visibility', 'zones[1].visibility', "Only player zones can have 'owner' visibility.", /^Only a per-player place can be private$/),
  S('owner-visibility', 'boards[0].vars[0].visibility', "Only a value of a player's zone or board can have 'owner' visibility.", /^Only a per-player place can be private$/),
  S('owner-counts', 'zones[1].counts', "Only player zones can show their counts to the 'owner' only.", /^Only a per-player place can show its count to its owner$/),
  S('compute-elsewhere', 'components[0].vars[0].compute', "Only a value of the game or of a player can be worked out with 'compute'.", /^Only a game or player value can be worked out$/),
  S('start-not-a-value', 'boards[0].spaces[0].initial.owned', "'initial' on a space gives starting values for the board's values; 'owned' is not one of the board's 'vars' on a space.", /^Starts a value the board does not have$/),
  S('state-vs-fixed', 'components[0].vars[0].id', "'id' is a built-in property of places and cannot be a changeable value.", /^A column and a changeable value share a name$/),
  S('counted-no-start', 'vars[0].initial', "A derived variable (with 'compute') has no starting value; 'initial' is ignored.", /^A counted value has no starting value$/),
  S('state-vs-fixed', 'boards[0].vars[0].id', "'cost' is also a fixed property of this board's spaces; a value is either fixed or changeable.", /^A column and a changeable value share a name$/),
  S('sheet-limits', 'assets[0].sheet', "A sheet can have at most 1024 cells; 40 x 40 is 1600.", /^The picture sheet has a wrong size$/),
  S('board-generate', 'boards[0].generate', 'A track needs at least 2 spaces.', /^The board\u2019s size is not set right$/),
  S('board-colour', 'boards[0].view.space.color', 'A colour is a palette name (red, dark, blue, green, gold, plain, gray) or written #rgb or #rrggbb.', /^A colour is not written right$/),
  S('contrast', 'style.theme.text', "'text' (#444444) on 'background' (#222222) has a contrast ratio of 1.5:1; at least 4.5:1 is needed to be easy to read.", /^Text is hard to read on its background$/),
  S('theme-font', 'style.theme.font', "'font' must be one of: sans, serif, mono.", /^The font is not one the game has$/),
  S('key-reserved', 'actions[0].input.key', "'z' is kept for undo; choose another key.", /^That key cannot be used$/),
  S('key-shared', 'actions[1].input.key', "Actions 'playCard' and 'draw' both use 'e' in phase 'play'; the key does nothing when both are possible.", /^Two moves share a key$/),
  S('drag-target-gone', 'actions[0].input.drag.to', "'drag.to' must name another pick parameter, a shared zone, or a space written board@space.", /^Drags onto a place that is not there$/),
  S('drag-shape', 'actions[0].input.drag.piece', "'drag.piece' must name one of this action's pick parameters.", /^How players do this is not set up right$/),
  S('requirement-shape', 'actions[0].require', "Each requirement must be an object.", /^When this is allowed is not set up right$/),
  S('pick-shape', 'actions[0].params[0]', "'min' does not apply to a 'pick' parameter and is ignored.", /^What the player picks is not set up right$/),
  S('move-needs-effect', 'actions[0].effect', "'effect' is required.", /^A move needs something to do$/),
  S('rule-event', 'rules[0].on', "'on' is required: one of moved, changed, acted, turn, timer, always, check.", /^A rule is missing a part it needs$/),
  S('rule-event', 'rules[0].if', "A standing rule needs an 'if'; without one it would fire forever.", /^A rule is missing a part it needs$/),
  S('rule-needs-steps', 'rules[0].do', "'do' is required.", /^A rule needs something to do$/),
  S('routine-needs-body', 'procedures[0].body', "'body' is required.", /^A routine or calculation needs a body$/),
  S('result-shape', 'result', "'result' must be an object like { \"score\": \"player.score\" }.", /^The final score is not set up right$/),
  S('prompt-answers', 'prompts[0].choices', "'choices' must be an array.", /^The answers are not set up right$/),
  S('option-bad', 'options[0].default', "The default must be between 1 and 5.", /^An option is not set up right$/),
  S('option-bad', 'options[0]', "'min' cannot be larger than 'max'.", /^An option is not set up right$/),
  S('option-when', 'options[0].when', "A 'when' must give true or false.", /^When an option shows is not set up right$/),
  S('players-range', 'meta', 'Player counts must satisfy 1 <= minPlayers <= maxPlayers <= 12.', /^The player numbers do not fit together$/),
  S('players-range', 'meta', 'Crazy Eights needs 2-4 players, not 6.', /^The player numbers do not fit together$/),
  S('teams-parity', 'meta.teams', 'Seat-parity teams work best with an even number of players.', /^Teams work best with an even number of players$/),
  S('undo-never', 'meta.undo', 'Players will never get the chance to take a move back, because the turn passes as soon as they move. Let players end their turn themselves, or turn take-back off.', /^Players can never take a move back$/),
  S('expansion', 'extends', 'This game is an expansion of another game, so it can only be checked together with that game.', /^The add-on does not fit its base game$/),
  S('expansion', 'remove[0]', "Nothing to remove: the game has no zones entry called 'discard'.", /^The add-on does not fit its base game$/),
  S('table-layout-dropped', 'table.widgets[1].of', "'hand' is shared, so 'seat' does nothing. It is ignored.", /^Part of the table layout is not used$/),
  S('table-layout-dropped', 'table.areas[0]', "'board' does not fit the grid (columns 1-24, rows 1-60, w 1-24, h 1-24), so it is placed automatically after the last row.", /^Part of the table layout is not used$/),
  S('table-shape', 'table.widgets', "'widgets' must be an array of { \"id\", \"type\", \"wide\", \"phone\", ... }.", /^The table layout is not set up right$/),
  S('table-shape', 'table.areas[2]', 'An area needs \'show\': the name of a zone, board, group or built-in area. It is ignored.', /^The table layout is not set up right$/),
  S('image-widget', 'table.widgets[0].image', "'image' must be the name of an asset. It is ignored.", /^A picture on the table is not set up right$/),

  // Text the game could not read, and slips only a hand-edited game makes
  S('unreadable-text', 'rules[0].do', "Expected ';'", /^A step does not end with ;, in what happens$/),
  S('unreadable-text', 'rules[0].if', 'Unexpected input', /^Not written in a way the game understands, in the condition$/),
  S('unreadable-text', 'rules[0].do', 'Unknown statement op \'jump\'.', /^Not written in a way the game understands, in what happens$/),
  S('wrong-kind', 'vars[0].initial', "'initial' must be a whole number.", /^A setting has the wrong kind of value$/),
  S('wrong-kind', 'meta', "'name' must be text.", /^A setting has the wrong kind of value$/),
  S('missing-setting', 'actions[0].label', "'label' is required.", /^A required setting is missing$/),
  S('unknown-setting', 'zones[0].colour', "Unknown property 'colour' is ignored.", /^A setting here is not one the game knows$/),
  S('builder-notes', 'builder', 'builder must be an object (it holds what the block builder remembers about this game).', /^The block notes are damaged or too large$/),
  S('whole-game', '', 'The game could not be put together: boom', /^The game could not be put together$/),
]

const FORBIDDEN: [string, RegExp][] = [
  ['a bracketed index', /\[\d+\]/],
  ['a camelCase word', /\b[a-z]+[A-Z][A-Za-z]*\b/],
  ['goto', /\bgoto\b/i],
  ['phase', /\bphases?\b/i],
  ['expr', /\bexpr(ession)?\b/i],
  ['a JSON path', /\b(phases|actions|rules|zones|vars|components)\./],
]

const diag = (s: Sample): Diagnostic => ({ severity: 'error', path: s.path, message: s.message })

describe('every message the server can send becomes a sentence', () => {
  it('has a sample for every catalogue entry', () => {
    const used = new Set(SAMPLES.map(s => s.code))
    expect(CATALOGUE.filter(e => !used.has(e.code)).map(e => e.code)).toEqual([])
    expect(CATALOGUE.length).toBe(new Set(CATALOGUE.map(e => e.code)).size)
  })

  for (const s of SAMPLES) {
    it(`${s.code}: ${s.message.slice(0, 60)}`, () => {
      const p = explain(crazy, diag(s))
      expect(p.code).toBe(s.code)
      expect(p.text).toMatch(s.say)
      expect(p.text.split(/\s+/).length).toBeLessThanOrEqual(11)
      for (const [name, re] of FORBIDDEN) expect(re.test(p.sentence), `${name} in "${p.sentence}"`).toBe(false)
      expect(p.details).toBe(s.message)
      if (s.section) expect(p.group).toBe(s.section)
      if (s.fix) expect(p.fix?.label).toBe(s.fix)
    })
  }

  it('a place used the wrong way round says so by its on-screen name, and one click makes it shared or each player\u2019s', () => {
    const p = explain(crazy, { severity: 'error', path: 'components[0].zone', message: "Components must start in a shared zone, but 'deck' is a player zone." })
    expect(p.sentence).not.toMatch(/deck|player zone/)
    expect(p.fix?.label).toBe('Make it shared')
    const r = applyFix(crazy, p)
    expect(r?.def.zones.find(z => z.id === 'deck')?.scope).toBe('shared')
    const back = applyFix(r?.def as GameDefinition, { ...p, fix: { kind: 'setWho', label: '', arg: 'deck:player' } })
    expect(back?.def.zones.find(z => z.id === 'deck')?.scope).toBe('player')
  })

  it('names the thing by its label and never by its id', () => {
    const p = explain(crazy, { severity: 'error', path: 'phases[0]', message: "Phase 'play' has no actions, so its 'entered' rule must move on with goto(...), enter(...), leave() or end the game." })
    expect(p.thing).toBe('Play')
    expect(p.sentence).toBe('Play \u00B7 No moves yet')
    const q = explain(crazy, { severity: 'warning', path: 'actions[1]', message: "Action 'playEight' is not listed in any phase, so it can never be played." })
    expect(q.thing).toBe('Play an 8')
  })

  it('says a camelCase id in words when nothing gives it a label', () => {
    expect(humanId('takeFromHand')).toBe('take from hand')
    const p = explain(crazy, { severity: 'error', path: 'rules[0].if', message: "Unknown name 'discardPile'." })
    expect(p.text).toBe('Uses \u201Cdiscard pile\u201D, which no longer exists')
  })

  it('falls back to the server words, with names for ids and no path', () => {
    const p = explain(crazy, { severity: 'warning', path: 'actions[0].effect', message: "Something new went wrong with 'playCard' in phases[3] here.", line: 2, column: 4 })
    expect(p.code).toBe('fallback')
    expect(p.text).not.toMatch(/\bphase\b|\bplayCard\b/)
    expect(p.text).toContain('\u201CPlay\u201D')
    expect(p.text).toContain('(line 2, column 4)')
    expect(p.details).toContain('phases[3]')
  })

  it('keeps engine words out of the fallback', () => {
    const p = explain(crazy, { severity: 'error', path: 'actions[0].effect', message: 'A lambda is not allowed here; set schemaVersion back, or give the param a value.' })
    expect(p.text).not.toMatch(/lambda|schemaVersion|schema version|param/i)
  })

  it('points at the exact place: section, thing and field', () => {
    const p = explain(crazy, { severity: 'error', path: 'actions[0].effect', message: "Unknown name 'x'." })
    expect(p.target).toEqual({ section: 'rules', thing: { kind: 'action', id: 'playCard' }, path: 'actions[0].effect', field: 'what it does' })
    const z = explain(crazy, { severity: 'error', path: 'components[0].zone', message: "Unknown zone 'stock'." })
    expect(z.target.section).toBe('board')
    expect(z.target.thing).toEqual({ kind: 'piece', id: 'cards' })
    expect(z.target.field).toBe('where it starts')
  })

  it('keeps the setting a problem only appears with', () => {
    const p = explain(crazy, { severity: 'error', path: 'rules[0].if', message: "Unknown name 'x'.", setting: 'every toggle on' })
    expect(p.details).toContain('only with every toggle on')
  })
})

describe('a to-do is not an error', () => {
  const blank = { schemaVersion: 5, meta: { name: 'Blank', description: '', minPlayers: 2, maxPlayers: 4 }, components: [], zones: [], vars: [], actions: [],
    phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }] } as unknown as GameDefinition
  it('no moves and no way to win are to-dos with their fix', () => {
    const msg = "Phase 'play' has no actions, so its 'entered' rule must move on with goto(...), enter(...), leave() or end the game."
    const moves = explain(blank, { severity: 'error', path: 'phases[0]', message: msg })
    expect(moves).toMatchObject({ severity: 'todo', text: 'No moves yet', fix: { kind: 'addMove', label: 'Add a move', arg: 'play' } })
    expect(applyFix(blank, moves)).toBeNull() // starting a move opens the one list of moves; nothing blank is made
    const end = ownProblems(blank).find(p => p.code === 'no-end')
    expect(end).toMatchObject({ severity: 'todo', text: 'No way to win yet', thing: 'Game end', fix: { kind: 'addEnd', label: 'Add an end rule' } })
    expect(problemsOf(blank, []).every(p => p.severity === 'todo')).toBe(true)
  })
  it('offers "Add an end rule" when the game has a track', () => {
    const d = { ...blank, boards: [{ id: 'track', label: 'Track', generate: { kind: 'track', count: 10 } }] } as unknown as GameDefinition
    const end = ownProblems(d).find(p => p.code === 'no-end')
    expect(end?.fix).toEqual({ kind: 'addEnd', label: 'Add an end rule' })
    expect(applyFix(d, end!)).toBeNull() // it opens the one list of ends; nothing is made until a row is picked
  })
  it('a card game with Play and no Draw can get stuck; Add Draw settles it; a Draw that can run out asks what happens then', () => {
    let d = blank
    for (const t of ['deck', 'pile', 'hand']) { const r = addItem(d, t); if (!r.ok) throw new Error(r.message); d = r.def }
    const pl = addBlock(d, 'move', { piece: d.components[0].id, from: d.zones.find(z => z.scope === 'player')!.id, to: d.zones.find(z => z.scope === 'shared' && z.id !== d.components[0].zone)!.id, which: 'choose', match: ['suit', 'rank'] }); if ('error' in pl) throw new Error(pl.error); d = pl.def
    const stuck = ownProblems(d).find(p => p.code === 'can-get-stuck')
    expect(stuck).toMatchObject({ severity: 'todo', text: 'A player can get stuck with no move', fix: { kind: 'addDraw', label: 'Add Draw' } })
    // The fix asks the question every draw asks; its default answer (the turn passes) settles it.
    const made = offered({ from: d.components[0].zone }, DEFAULT_ANSWER)(d); if ('error' in made) throw new Error(made.error)
    d = made.def
    expect(ownProblems(d).some(p => p.code === 'can-get-stuck')).toBe(false)
    const run = ownProblems(d).find(p => p.code === 'draw-can-run-out')
    expect(run?.fix?.kind).toBe('runsOut')
    const draw = d.builder!.blocks!.find(b => b.kind === 'move' && b.set.from === d.components[0].zone)!
    const stop = changeSettings(d, draw.id, { ...draw.set, empty: NO_MORE }); if ('error' in stop) throw new Error(stop.error); d = stop.def
    expect(ownProblems(d).some(p => p.code === 'draw-can-run-out')).toBe(false)
  })
  it('a rule with no steps is a to-do that can be removed', () => {
    const d = { ...blank, rules: [{ id: 'r1', on: 'acted', do: [] }] } as unknown as GameDefinition
    const p = ownProblems(d).find(x => x.code === 'rule-does-nothing')
    expect(p).toMatchObject({ severity: 'todo', text: 'Does nothing yet', fix: { kind: 'dropRule', label: 'Remove it' } })
    expect(applyFix(d, p!)?.def.rules).toHaveLength(0)
  })
  it('the table is drawn from a copy with one do-nothing move in an empty stage', () => {
    const p = previewable(blank)
    expect(p.phases[0].actions).toEqual(['todo'])
    expect(blank.actions).toHaveLength(0)
  })
})

describe('what the Workshop works out itself', () => {
  const blankWith = (effect: string): GameDefinition => ({ schemaVersion: 5, meta: { name: 'Blank', description: '', minPlayers: 2, maxPlayers: 2 }, components: [], zones: [], vars: [],
    phases: [{ id: 'play', label: 'Play', active: 'current', actions: ['score'] }],
    actions: [{ id: 'score', label: 'Score a point', params: [], require: [], effect }] } as unknown as GameDefinition)

  it('reads "Not reached" for a stage nothing leads to, and Connect clears it', () => {
    const blank = blankWith('me.score += 1; current = next(me);')
    const added = appendAfter(blank, 'play')
    if (!added.ok) throw new Error(added.reason)
    const own = ownProblems(added.def).filter(p => p.severity !== 'todo')
    expect(own).toHaveLength(1)
    expect(own[0].sentence).toBe('New stage \u00B7 Not reached \u00B7 nothing leads here')
    expect(own[0].fix).toEqual({ kind: 'connect', label: 'Connect', arg: added.stageId })
    expect(own[0].target.thing).toEqual({ kind: 'stage', id: added.stageId })
    const fixed = applyFix(added.def, own[0])
    expect(fixed).not.toBeNull()
    expect(ownProblems(fixed!.def).filter(p => p.severity !== 'todo')).toEqual([])
    expect(buildFlow(fixed!.def).stages.every(s => s.reached === 'yes')).toBe(true)
    expect(fixed!.def.actions[0].effect).toContain('me.score += 1;')
  })

  it('does not offer Connect when the stage before already has a way out, so a goto is never overridden', () => {
    for (const effect of ['me.score += 1; if (me.score >= 5) { goto("play"); }', 'endGame([me]);', 'leave();']) {
      const added = appendAfter(blankWith(effect), 'play')
      if (!added.ok) throw new Error(added.reason)
      const own = ownProblems(added.def).filter(p => p.code === 'stage-not-reached')
      expect(own.every(p => p.fix === null)).toBe(true)
    }
  })

  it('does not offer Connect when the move it would edit belongs to a block', () => {
    const d = blankWith('me.score += 1;')
    d.builder = { blocks: [{ id: 'b1', kind: 'x', set: {}, owns: { actions: ['score'] }, sig: '' }] } as unknown as GameDefinition['builder']
    const added = appendAfter(d, 'play')
    if (!added.ok) throw new Error(added.reason)
    expect(ownProblems(added.def).filter(p => p.code === 'stage-not-reached').every(p => p.fix === null)).toBe(true)
  })

  it('offers "Send on to" for a stage with no moves, and it clears the problem', () => {
    const d = clone(crazy)
    d.phases = [...d.phases, { id: 'extra', label: 'Extra', active: 'current', actions: [] }]
    const p = explain(d, { severity: 'error', path: 'phases[1]', message: "Phase 'extra' has no actions, so its 'entered' rule must move on with goto(...), enter(...), leave() or end the game." })
    expect(p).toMatchObject({ severity: 'todo', text: 'No moves yet' })
    expect(p.fix).toEqual({ kind: 'sendOn', label: 'Send on to Play', arg: 'extra' })
    const r = applyFix(d, p)
    expect(r?.def.phases[1].rules?.[0].do).toBe('goto("play");')
  })

  it('sends a stage on to the one after it, wrapping to the first from the last', () => {
    const d = clone(crazy)
    d.phases = [{ id: 'a', label: 'A', active: 'current', actions: [], rules: [{ on: 'entered', do: 'goto("b");' }] }, { id: 'b', label: 'B', active: 'current', actions: [] }, { id: 'c', label: 'C', active: 'current', actions: [] }]
    const msg = (id: string): string => `Phase '${id}' has no actions, so its 'entered' rule must move on with goto(...), enter(...), leave() or end the game.`
    const pb = explain(d, { severity: 'error', path: 'phases[1]', message: msg('b') })
    expect(pb.fix).toEqual({ kind: 'sendOn', label: 'Send on to C', arg: 'b' })
    expect(applyFix(d, pb)?.def.phases[1].rules?.[0].do).toBe('goto("c");')
    const pc = explain(d, { severity: 'error', path: 'phases[2]', message: msg('c') })
    expect(pc.fix).toEqual({ kind: 'sendOn', label: 'Send on to A', arg: 'c' })
  })

  it('never writes over a stage start script that is already there', () => {
    const d = clone(crazy)
    d.phases = [...d.phases, { id: 'extra', label: 'Extra', active: 'current', actions: [], rules: [{ on: 'entered', do: 'log("hi");' }] }]
    const p = explain(d, { severity: 'error', path: 'phases[1]', message: "Phase 'extra' has no actions, so its 'entered' rule must move on with goto(...), enter(...), leave() or end the game." })
    expect(p.fix).toBeNull()
  })

  it('removes a move a stage still lists after it was deleted, and allows an orphan move', () => {
    const d = clone(crazy)
    d.phases[0].actions = [...(d.phases[0].actions ?? []), 'gone']
    const p = explain(d, { severity: 'error', path: 'phases[0].actions', message: "Unknown action 'gone'." })
    expect(applyFix(d, p)?.def.phases[0].actions).not.toContain('gone')
    const e = clone(crazy)
    e.phases[0].actions = (e.phases[0].actions ?? []).filter(a => a !== 'pass')
    const o = explain(e, { severity: 'warning', path: 'actions[3]', message: "Action 'pass' is not listed in any phase, so it can never be played." })
    expect(applyFix(e, o)?.def.phases[0].actions).toContain('pass')
  })

  it('shows a counted value that nothing displays', () => {
    const d = clone(crazy)
    const p = explain(d, { severity: 'warning', path: 'vars[0]', message: "Derived variable 'activeSuit' is neither shown nor public, so nothing displays it." })
    expect(applyFix(d, p)?.def.vars[0].show).toBe(true)
  })

  it('says a move with no steps does nothing yet, and names it by its label', () => {
    const d = clone(crazy)
    d.actions = [...d.actions, { id: 'blankMove', label: 'New action', params: [], require: [], effect: [] }]
    expect(ownProblems(d).map(p => p.sentence)).toEqual(['New action \u00B7 Does nothing yet'])
    expect(ownProblems(d)[0].target).toEqual({ section: 'rules', thing: { kind: 'action', id: 'blankMove' }, path: 'actions[4].effect', field: 'what it does' })
  })

  it('names the parts of the game that are not a list, and folds repeats into one row', () => {
    const d = clone(crazy)
    const list = problemsOf(d, [
      { severity: 'error', path: 'setup', message: "Unknown name 'discard'." },
      { severity: 'error', path: 'setup', message: "Unknown name 'discard'." },
      { severity: 'error', path: 'result.score', message: "Unknown name 'points'." },
    ])
    expect(list.map(p => `${p.thing} \u00B7 ${p.text}${p.count > 1 ? ` x${p.count}` : ''}`)).toEqual(['Game start \u00B7 Uses \u201Cdiscard\u201D, which no longer exists x2', 'Final score \u00B7 Uses \u201Cpoints\u201D, which no longer exists'])
  })

  it('finds no problem of its own in any of the examples', () => {
    for (const [id, def] of examples) expect(ownProblems(def).map(p => p.sentence), id).toEqual([])
  })

  it('says blocks that were edited or broken in plain words', () => {
    const b = { id: 'b1', kind: 'end.empty', set: { place: 'hand' }, owns: { rules: ['gone'] }, sig: 'x' }
    const d = { ...clone(crazy), builder: { blocks: [b] } } as unknown as GameDefinition
    const w = blockWords(d, b)
    expect(w).toEqual({ status: 'broken', title: 'A player\u2019s Hand is empty', text: 'Something it made is gone \u00B7 rebuild' })
    expect(ownProblems(d).map(p => p.sentence)).toEqual(['A player\u2019s Hand is empty \u00B7 Something it made is gone \u00B7 rebuild'])
    expect(blockWords(d, { ...b, kind: 'nope' })?.status).toBe('unknown')
  })
})

describe('a block whose value was deleted', () => {
  it('says what it lost and points at the block, under Rules', () => {
    const d = { ...clone(crazy), vars: [{ id: 'score', label: 'Score', scope: 'player', initial: 0 }] } as unknown as GameDefinition
    const made = addBlock(d, 'win')
    if ('error' in made) throw new Error(made.error)
    const gone = { ...made.def, vars: [] }
    const [p] = ownProblems(gone)
    expect(p.sentence).toBe('Most score \u00B7 Uses \u201Cscore\u201D, which no longer exists')
    expect(p.target.section).toBe('rules')
    expect(p.focus).toEqual([`block:${made.blockId}`])
    expect(ownProblems(made.def)).toEqual([])
  })
})

describe('the list', () => {
  it('groups by where the problem is and puts errors first', () => {
    const d = clone(crazy)
    const list = problemsOf(d, [
      { severity: 'warning', path: 'actions[3]', message: "Action 'pass' is not listed in any phase, so it can never be played." },
      { severity: 'error', path: 'components[0].zone', message: "Unknown zone 'stock'." },
      { severity: 'error', path: 'rules[0].if', message: "Unknown name 'x'." },
    ])
    expect(list[0].severity).toBe('error')
    expect(groupProblems(list).map(g => `${g.heading}:${g.items.length}`)).toEqual(['Board & pieces:1', 'Rules:2'])
  })
})

describe('messages from the test games', () => {
  it('say ids in words', () => {
    expect(plainRuntime(crazy, "Action 'playCard' failed in phase 'play'.")).toBe('Action \u201CPlay\u201D failed in stage \u201CPlay\u201D.')
    expect(plainRuntime(null, 'bad takeFromHand call')).toBe('bad take from hand call')
  })
})

describe('a stage whose turn never passes', () => {
  const base = (effect: unknown, extra: Record<string, unknown> = {}): GameDefinition => ({
    schemaVersion: 4, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 2 }, components: [], zones: [], vars: [],
    phases: [{ id: 'play', label: 'Play', active: 'current', actions: ['go'] }], actions: [{ id: 'go', label: 'Go', params: [], require: [], effect }], ...extra,
  }) as unknown as GameDefinition
  it('is a problem whose fix opens the one list of buttons (end the turn, done for this round)', () => {
    const d = base('log("x");')
    const p = ownProblems(d).find(x => x.code === 'turn-never-passes')
    expect(p?.text).toBe('Turn never passes')
    expect(p?.fix).toMatchObject({ kind: 'addMove', label: 'Add a button', arg: 'play' })
    expect(applyFix(d, p!)).toBeNull()
  })
  it('is quiet when a move, in steps or text, passes the turn', () => {
    expect(ownProblems(base('current = next(me);')).some(x => x.code === 'turn-never-passes')).toBe(false)
    expect(ownProblems(base([{ op: 'assign', target: { op: 'ref', name: 'current' }, value: { op: 'ref', name: 'me' } }])).some(x => x.code === 'turn-never-passes')).toBe(false)
  })
  it('is quiet in an add-on: its base game has the moves that pass the turn', () => {
    expect(ownProblems(base('log("x");', { extends: 'pig' })).some(x => x.code === 'turn-never-passes')).toBe(false)
  })
})

describe('a piece that never gets onto the board a move uses', () => {
  const race = (): GameDefinition => ({
    engine: 1, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 }, vars: [], phases: [], rules: [],
    zones: [{ id: 'supply', label: 'Supply', scope: 'player', visibility: 'public', layout: 'row' }],
    boards: [{ id: 'track', label: 'Track', generate: { kind: 'track', count: 10 } }],
    components: [{ id: 'piece', zone: 'supply', scope: 'player', count: 1 }],
    actions: [{ id: 'go', label: 'Go', effect: 'for p in filter(flatten(spaces(track)), p => p.owner == me) { move(p, space(track, "3")) }' }],
  } as unknown as GameDefinition)

  it('is a to-do with a fix that puts it on the first space', () => {
    const p = ownProblems(race()).find(x => x.code === 'never-on-board')
    expect(p?.severity).toBe('todo')
    expect(p?.text).toBe('Piece never gets onto Track')
    const fixed = applyFix(race(), p!)
    expect(fixed).not.toBeNull()
    expect(ownProblems(fixed!.def).some(x => x.code === 'never-on-board')).toBe(false)
  })
})

describe('a rule the game cannot read says why and where', () => {
  const d = { schemaVersion: 5, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 4 }, components: [], zones: [], vars: [],
    actions: [{ id: 'play', label: 'Play a card', params: [], require: [{ when: 'count(pile' }], effect: [] }], phases: [{ id: 'play', label: 'Play', active: 'current', actions: ['play'] }] } as unknown as GameDefinition
  it('names the move, the missing bracket and the field', () => {
    const p = explain(d, { severity: 'error', path: 'actions[0].require[0].when', message: "Expected ')' at line 1, column 11." })
    expect(p.thing).toBe('Play a card')
    expect(p.text).toBe('A closing ) is missing, in when it is allowed')
  })
  it('never says only that it cannot read it', () => {
    const p = explain(d, { severity: 'error', path: 'actions[0].require[0].when', message: 'Unexpected input at column 4.' })
    expect(p.text).not.toBe('Has a rule the game cannot read')
    expect(p.text).toMatch(/^Not written in a way the game understands/)
  })
})

describe('a game end that names nobody', () => {
  // In a rule about a piece that moved nobody is acting, so "you" is no player: the engine refuses it mid game.
  const rule = { id: 'r', on: 'moved', do: [{ op: 'do', fn: 'endGame', args: [{ op: 'list', items: [{ op: 'ref', name: 'me' }] }] }] }
  const def = { schemaVersion: 5, meta: { name: 'T', minPlayers: 2, maxPlayers: 4 }, components: [], zones: [], vars: [], actions: [], rules: [rule], phases: [{ id: 'play', label: 'Play', actions: [] }] } as unknown as GameDefinition
  it('is in the to-do list at once, and its fix names the piece\u2019s owner', () => {
    const p = ownProblems(def).find(x => x.code === 'end-no-player')!
    expect(p.fix?.label).toBe('Name the piece\u2019s owner')
    const fixed = applyFix(def, p)!.def
    expect(JSON.stringify(fixed.rules)).toContain('"prop":"owner"')
    expect(ownProblems(fixed).map(x => x.code)).not.toContain('end-no-player')
  })
  it('text rules too', () => {
    const text = { ...def, rules: [{ id: 'r', on: 'turn', do: 'log(me.name);\nendGame([me]);' }] } as GameDefinition
    const fixed = applyFix(text, ownProblems(text).find(x => x.code === 'end-no-player')!)!.def
    expect(fixed.rules![0].do).toBe('log(me.name);\nendGame([current]);')
  })
})
