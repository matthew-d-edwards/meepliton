// Problems in words. The server reports a message and a JSON path ("Error in Rules, phases[4]: ..."); the Workshop shows one short
// sentence about a named thing, the place it points at, and, when there is an obvious one-click fix, a named fix.
//
// Nothing here touches React. A diagnostic is matched by the shape of its message (the server has no codes): each entry of CATALOGUE
// is one message template of `src/Meepliton.Engine` (`Validation/Binder*.cs`, `Model/DefinitionLoader*.cs`, the script parser...) with
// the sentence it becomes. A message nobody has met yet falls back to the server's words with the names put in for the ids, and the
// raw message is always kept in `details`.
import { MOVE, isPlay, isPlayer } from './blocks/mech/move'
import { phaseScript, withPhaseScript } from '../../../engine/phaseRules'
import type { ActionDef, BuilderBlock, Diagnostic, GameDefinition, PhaseDef, RuleDef } from '../../../engine/types'
import * as C from './commands'
import { buildFlow } from './flow/flowModel'
import { withGoto } from './flow/nextModel'
import { addBlock, blocksOf, moveOfBlock, ownerOf, resetBlock, statusOf, winnerUnset } from './blocks/blockModel'
import { kindOf } from './blocks/registry'
import { namesIn } from './blocks/movesOf'
import { dealToEach } from './drawer/startWith'
import { setWhose } from './drawer/placeModel'
import { neverDealt, neverOnBoard, placementsOf, settlePlacing, startOn } from './boardEdit/placing'
import { ruleTitle } from './rules/events'
import { neverStops } from './goesOn'
import { endMenu } from './sentence/objectMenu'
import { changesTurn, doneRuleOf, endsTurn } from './blocks/turn'
import { unlimitedTotals } from './total'
import { GAME, Thing, nameOf, thingForPath, thingKey } from './model'
import { SECTION_META, SectionId, sectionForPath } from './sectionMap'
import { filledBy } from './blocks/mech/fill'
import { sentenceCase } from './sentence/words'

// ── Shapes ───────────────────────────────────────────────────────────────────

export type FixKind = 'goesOn' | 'addMove' | 'addEnd' | 'connect' | 'sendOn' | 'allowIn' | 'dropMissing' | 'addStage' | 'showValue' | 'rebuild' | 'putOn' | 'settle' | 'deal' | 'startElsewhere' | 'addDraw' | 'runsOut' | 'dropRule' | 'nameWinner' | 'setWho' | 'afterAll' | 'setLimit'
/** A one-click repair. `arg` is the id it needs (a stage, an action). */
export interface ProblemFix { kind: FixKind; label: string; arg?: string }

/** Where a problem points: the section, the thing and, when known, the field in plain words. */
export interface ProblemTarget {
  section: SectionId
  thing: Thing
  /** The definition path the Workshop jumps to (never shown). */
  path: string
  field: string | null
}

export interface Problem {
  id: string
  /** The catalogue entry that made the sentence (`fallback` when none did). */
  code: string
  /** `todo`: not wrong, just not done yet (no moves, no way to win). */
  severity: 'error' | 'warning' | 'todo'
  /** The name of the thing it is about, such as "Play card" or "The game". */
  thing: string
  /** What is wrong, in at most about ten words. */
  text: string
  /** `thing · text`, as one string. */
  sentence: string
  /** How many identical problems this row stands for (a deleted place is "used" in many scripts). */
  count: number
  /** The `data-dz-focus` keys Show should focus, in preference order, when the thing is not enough to say. */
  focus?: string[]
  /** The heading it is listed under: Game, Board & pieces, Rules... */
  group: string
  target: ProblemTarget
  fix: ProblemFix | null
  /** The server's own message, for the small "Details" disclosure. */
  details: string
  source: 'server' | 'flow' | 'block'
}

// ── Names ────────────────────────────────────────────────────────────────────

/** `takeFromHand` to "take from hand". */
export function humanId(id: string): string {
  return id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_\-.]+/g, ' ').trim().toLowerCase()
}

interface Named { id: string; label?: string }
function everyNamed(def: GameDefinition): Named[] {
  const lists: (Named[] | undefined)[] = [def.phases, def.actions, def.zones, def.vars, def.components, def.boards, def.prompts, def.procedures, def.functions, def.rules as Named[] | undefined, def.options as Named[] | undefined]
  return lists.flatMap(l => l ?? [])
}

/** What the game calls it: the label, else the id said in words. */
export function labelOfId(def: GameDefinition, id: string): string {
  const hit = everyNamed(def).find(x => x.id === id)
  if (hit?.label) return hit.label
  const piece = (def.components ?? []).find(c => c.id === id)
  if (piece) return humanId(piece.id)
  return humanId(id)
}
const q = (s: string): string => `\u201C${s}\u201D`

/** What ended a test game, in words: the server names it `rule 'id'` or `action 'id'`; a designer reads the rule's sentence or the move's label. */
export function endReasonWords(def: GameDefinition, why: string): string {
  const m = /^(rule|action|phase script|time limit of phase) '([^']+)'$/.exec(why)
  if (!m) return why
  const r = (def.rules ?? []).find(x => x.id === m[2])
  if (m[1] === 'rule') return r ? ruleTitle(def, r.id) : humanId(m[2])
  if (m[1] === 'action') return labelOfId(def, m[2])
  return m[1] === 'phase script' ? `Start of ${q(labelOfId(def, m[2]))}` : `Time limit of ${q(labelOfId(def, m[2]))}`
}

/** The name of the thing a path belongs to. */
function thingLabel(def: GameDefinition, t: Thing): string {
  if (t.kind === 'game') return 'The game'
  const n = nameOf(def, t)
  return n === t.id ? humanId(n) : n
}

const FIELD_WORDS: Record<string, string> = {
  effect: 'what it does', require: 'when it is allowed', params: 'what the player picks', input: 'how players do it', confirm: 'asking first',
  rules: 'its rules', onTimeout: 'when time runs out', timeLimit: 'the time limit', actions: 'moves', active: 'who plays', endTurn: 'how a turn ends', resolveOrder: 'the order of reveals',
  if: 'the condition', do: 'what happens', on: 'when it runs', compute: 'how it is worked out', initial: 'the starting value', zone: 'where it starts',
  body: 'what it works out', choices: 'the answers', pick: 'what is picked', number: 'the number', entry: 'the text', vars: 'its values', counts: 'who is told how many',
  props: 'its properties', product: 'its columns', items: 'its rows', count: 'how many', scope: 'who has it', visibility: 'who sees it', label: 'the name',
  image: 'the picture', color: 'the colour', min: 'the lowest', max: 'the highest', default: 'the starting choice', score: 'the final score',
  of: 'what it watches', action: 'the move it watches', timer: 'the timer', prompt: 'the question', settle: 'when it settles', deny: 'the refusal',
}

function fieldOf(path: string): string | null {
  const keys = path.split(/[.[\]]+/).filter(k => k !== '' && !/^\d+$/.test(k))
  for (let i = keys.length - 1; i > 0; i--) if (FIELD_WORDS[keys[i]]) return FIELD_WORDS[keys[i]]
  return null
}

/** What the parts of the game that are not a list are called on screen. */
const ROOT_LABEL: Record<string, string> = {
  setup: 'Game start', result: 'Final score', table: 'The table', style: 'Look', view: 'How pieces look', assets: 'Pictures', builder: 'The blocks', extends: 'The add-on', remove: 'The add-on', meta: 'The game',
}

function targetOf(def: GameDefinition, path: string): { target: ProblemTarget; label: string } {
  const thing = path === '' ? GAME : thingForPath(def, path)
  const section = path === '' ? 'start' : sectionForPath(path)
  const root = /^[A-Za-z]+/.exec(path)?.[0] ?? ''
  const label = thing.kind === 'game' ? (ROOT_LABEL[root] ?? 'The game') : thingLabel(def, thing)
  return { target: { section, thing, path, field: fieldOf(path) }, label }
}

// ── The catalogue ────────────────────────────────────────────────────────────

interface Said { text: string; fix?: ProblemFix; severity?: 'error' | 'warning' | 'todo' }
interface Ctx { def: GameDefinition; d: Diagnostic; path: string; m: RegExpExecArray; label: string; thing: Thing; name: (id: string) => string }

interface Entry { code: string; re: RegExp; say: (c: Ctx) => Said }

/** The stage after this one in the list, wrapping round to the first; none when it is the only one. */
const nextOther = (def: GameDefinition, id: string): PhaseDef | undefined => {
  const at = def.phases.findIndex(p => p.id === id)
  return at < 0 || def.phases.length < 2 ? undefined : def.phases[(at + 1) % def.phases.length]
}
const say = (text: string, fix?: ProblemFix): Said => ({ text, fix })
/** "Make it shared" / "Make it each player's": the one click that settles a place used the other way. */
const whoFix = (def: GameDefinition, zone: string, to: 'shared' | 'player'): ProblemFix | undefined =>
  (def.zones.some(z => z.id === zone) ? { kind: 'setWho', label: to === 'shared' ? 'Make it shared' : 'Make it each player\u2019s', arg: `${zone}:${to}` } : undefined)

/** Only when nothing in the stage's start script already moves on, so the fix never writes over what the designer wrote. */
const startIsEmpty = (def: GameDefinition, id: string): boolean => {
  const start = phaseScript(def.phases.find(p => p.id === id), 'entered')
  return start === undefined || (typeof start === 'string' && start.trim() === '') || (Array.isArray(start) && start.length === 0)
}
function canSendOn(def: GameDefinition, id: string): PhaseDef | undefined {
  return startIsEmpty(def, id) ? nextOther(def, id) : undefined
}

/** Is the field at this path empty (a condition the Workshop made and the designer has not filled in)? */
export const isBlank = (def: GameDefinition, path: string): boolean => {
  const v = path.split(/[.[\]]+/).filter(k => k !== '').reduce<unknown>((o, k) => (o !== null && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), def)
  return v === '' || v === undefined
}

/** Why a typed rule could not be read, in plain words and where: "A closing ) is missing, in when it is allowed". */
const UNREADABLE: [RegExp, (m: RegExpExecArray) => string][] = [
  [/Expected '([)\]}])'/, m => `A closing ${m[1]} is missing`], [/Expected '\('/, () => 'An opening ( is missing'], [/Expected ';'/, () => 'A step does not end with ;'],
  [/after the assignment operator/, () => 'A value is missing after ='], [/property name after '\.'/, () => 'A name is missing after the dot'],
  [/Expected an operator or the end of the expression/, () => 'Something extra follows the condition'], [/Expected a statement or the end/, () => 'Something here is not a step'],
  [/Expected ':'/, () => 'A : is missing'], [/Expected a variable name|loop variable name/, () => 'A name is missing'], [/Only whole numbers/, () => 'Only whole numbers can be typed here'],
  [/Rules are nested too deeply/, () => 'Steps are nested too deeply'],
]
export function unreadableWhy(message: string, path: string, empty = false): string {
  let why = empty ? 'Nothing written yet' : 'Not written in a way the game understands'
  for (const [re, say] of UNREADABLE) { const m = re.exec(message); if (m) { why = say(m); break } }
  const field = fieldOf(path)
  return field ? `${why}, in ${field}` : why
}

export const CATALOGUE: Entry[] = [
  // A Game start line found not to run (setupFault.ts)
  { code: 'setup-step-fails', re: /^Game start: (.+)$/, say: c => say(c.m[1]) },
  // Stages and how play moves on
  { code: 'stage-no-way-on', re: /^Phase '([^']+)' has no actions, so its 'entered' rule must move on/, say: c => {
    const to = canSendOn(c.def, c.m[1])
    return { text: 'No moves yet', severity: 'todo', fix: to ? { kind: 'sendOn', label: `Send on to ${labelOfId(c.def, to.id)}`, arg: c.m[1] } : startIsEmpty(c.def, c.m[1]) ? { kind: 'addMove', label: 'Add a move', arg: c.m[1] } : undefined }
  } },
  { code: 'stage-simultaneous-stuck', re: /^Simultaneous phase '([^']+)' has no 'resolved' rule/, say: () => say('Everyone chooses, but nothing moves on') },
  { code: 'stage-unknown-move', re: /^Unknown action '([^']+)'\.$/, say: c => (/\.actions$/.test(c.path)
    ? say(`Allows ${q(humanId(c.m[1]))}, which no longer exists`, { kind: 'dropMissing', label: 'Remove it' })
    : say(`Watches ${q(humanId(c.m[1]))}, which no longer exists`)) },
  { code: 'move-in-no-stage', re: /^Action '([^']+)' is not listed in any phase/, say: c => {
    const st = c.def.phases[0]
    return say('Cannot be played: no stage allows it', st ? { kind: 'allowIn', label: `Allow in ${labelOfId(c.def, st.id)}`, arg: c.m[1] } : undefined)
  } },
  { code: 'no-stage', re: /^A game needs at least one phase/, say: () => say('The game needs at least one stage', { kind: 'addStage', label: 'Add a stage' }) },
  { code: 'goto-unknown-stage', re: /^(goto|enter)\(\): there is no phase '([^']+)'/, say: c => say(`Goes to ${q(humanId(c.m[2]))}, which is not a stage`) },
  { code: 'timeout-needs-limit', re: /^A 'timeout' rule needs the phase to have a 'timeLimit'/, say: () => say('Has time-out steps but no time limit') },
  { code: 'limit-no-timeout', re: /time limit has no 'timeout' rule|prompt has a time limit but no 'onTimeout'/, say: () => say('Nothing happens when time runs out') },
  { code: 'reveal-needs-everyone', re: /^A 'resolved' rule and 'resolveOrder' belong to simultaneous/, say: () => say('Reveal steps need everyone to choose at once') },
  { code: 'end-turn-early-needs-steps', re: /^'anytime' needs a 'do'/, say: () => say('Ending the turn early needs steps') },
  { code: 'end-turn-ignored', re: /^'do' only runs when 'anytime'|^'prompt' only applies to a manual end of turn/, say: () => say('Part of how a turn ends is ignored') },
  { code: 'end-turn-shape', re: /^'endTurn' must be/, say: () => say('How a turn ends is not set up right') },
  { code: 'end-turn-everyone', re: /^A simultaneous phase has no turn to end/, say: () => say('Everyone-at-once stages have no turn to end') },
  { code: 'question-unknown', re: /(?:^There is no prompt '([^']+)'|: there is no prompt '([^']+)')/, say: c => say(`Asks ${q(humanId(c.m[1] ?? c.m[2]))}, which no longer exists`) },
  { code: 'question-values', re: /prompt '([^']+)' takes (\d+) value/, say: c => say(`Gives ${q(c.name(c.m[1]))} the wrong number of values`) },
  { code: 'ask-first', re: /^hold\(\) must be the first statement/, say: () => say('Asking a question must come first') },
  { code: 'question-needs-answers', re: /^A prompt needs 'choices'/, say: () => say('A question needs answers or something to pick') },
  { code: 'question-both', re: /^A prompt has either 'choices'|^A prompt asks for one thing/, say: () => say('A question can only ask one kind of thing') },
  { code: 'question-needs-steps', re: /^A prompt that asks for a value needs a 'do'/, say: () => say('A question needs steps that use the answer') },
  { code: 'question-steps-ignored', re: /^A prompt with 'choices' puts its scripts/, say: () => say('Steps on the question itself are ignored') },
  { code: 'timer-never-started', re: /^No script starts a timer called '([^']+)'/, say: c => say(`Waits for ${q(humanId(c.m[1]))}, which nothing starts`) },
  { code: 'timer-length', re: /must be between \d+ second and/, say: () => say('A timer must run from 1 second to a day') },
  { code: 'timer-name', re: /a timer's name is text/, say: () => say('A timer needs a short name') },

  // Names and what they stand for
  { code: 'unknown-name', re: /^Unknown name '([^']+)'\.$/, say: c => say(`Uses ${q(humanId(c.m[1]))}, which no longer exists`) },
  { code: 'player-value-whose', re: /^'([^']+)' is a player variable; say whose/, say: c => say(`Needs to say whose ${q(c.name(c.m[1]))} it means`) },
  { code: 'player-place-whose', re: /^'([^']+)' is a player zone; say whose/, say: c => say(`Uses ${q(c.name(c.m[1]))} as shared, but it belongs to each player`, whoFix(c.def, c.m[1], 'shared')) },
  { code: 'player-value-assign', re: /^'([^']+)' is a player variable; write it as player/, say: c => say(`Needs to say whose ${q(c.name(c.m[1]))} to change`) },
  { code: 'calc-no-values', re: /^'([^']+)' is a function; call it like/, say: c => say(`Uses ${q(c.name(c.m[1]))} without giving it values`) },
  { code: 'calc-unknown', re: /^Unknown function '([^']+)'\.$/, say: c => say(`Uses ${q(humanId(c.m[1]))}, which does not exist`) },
  { code: 'step-unknown', re: /^Unknown command '([^']+)'\.$/, say: c => say(`Does ${q(humanId(c.m[1]))}, which the game does not know`) },
  { code: 'calc-as-step', re: /is a function that returns a value; it cannot be used as a command/, say: () => say('Uses a calculation where a step is needed') },
  { code: 'step-as-value', re: /is a command; use it as a statement/, say: () => say('Uses a step where a value is needed') },
  { code: 'routine-as-value', re: /is a procedure; it does not return a value/, say: () => say('Uses a routine where a value is needed') },
  { code: 'wrong-count', re: /^([A-Za-z_]\w*)\(\) takes \d+ argument\(s\)/, say: c => say(`Gives ${q(c.name(c.m[1]))} the wrong number of values`) },
  { code: 'part-look', re: /^A part look is a lambda/, say: () => say('A part look must be a calculation') },
  { code: 'modifier-shape', re: /^A modifier is a lambda|^'modifiers' must|is not a valid (modifier|ability) name|^'abilities' must/, say: () => say('A power or modifier is not written right') },
  { code: 'lambda-misplaced', re: /^A lambda \(x => \.\.\.\)|does not take a lambda|needs a lambda for|do not take lambdas/, say: () => say('Has a calculation in the wrong place') },
  { code: 'counted-assign', re: /is a derived variable \(it has a 'compute'\) and cannot be assigned/, say: () => say('Tries to set a counted value') },
  { code: 'value-unknown', re: /^There is no variable '([^']+)'\.$/, say: c => say(`Watches ${q(humanId(c.m[1]))}, which no longer exists`) },
  { code: 'assign-fixed', re: /^'([^']+)' is a fixed property of a piece and cannot be assigned/, say: c => say(`${q(humanId(c.m[1]))} is fixed and cannot be changed`) },
  { code: 'assign-not-changeable', re: /^'([^']+)' is not a player variable or piece state, so it cannot be assigned|^Cannot assign to '([^']+)'/, say: c => {
    const id = c.m[1] ?? c.m[2]
    return everyNamed(c.def).some(x => x.id === id) ? say(`${q(c.name(id))} cannot be changed`) : say(`Sets ${q(humanId(id))}, which no longer exists`)
  } },
  { code: 'assign-parameter', re: /is a parameter and cannot be assigned to/, say: () => say('Tries to change something it was handed') },
  { code: 'assign-target', re: /^An assignment target must be/, say: () => say('Changes something that cannot be changed') },
  { code: 'reserved-name', re: /^'([^']+)' is (?:a reserved word|a built-in player property)/, say: c => say(`${q(humanId(c.m[1]))} is a word the game keeps for itself`) },
  { code: 'name-clash', re: /is already used by a|share one namespace|is already declared in this block|hides the .+ with the same name/, say: () => say('Shares its name with something else') },
  { code: 'builtin-replaced', re: /replaces the built-in function/, say: () => say('Replaces a built-in calculation of the game') },
  { code: 'name-invalid', re: /is not a valid .*(name|id)|is not a valid (space|link) id|^Asset names are|^An icon word is|^Cell names are/, say: () => say('The name may only use letters, digits and _') },
  { code: 'duplicate', re: /^Duplicate |is listed twice|are both called|Two parameters/, say: () => say('Has the same name as another one') },
  { code: 'recursion', re: /recursion is not allowed/, say: () => say('Calls itself, which is not allowed') },
  { code: 'chance-misplaced', re: /^random\(\) cannot be used/, say: () => say('Uses chance where the answer must not change') },
  { code: 'watched-me', re: /^'me' cannot be used in a watched value/, say: () => say('A watched value cannot depend on one player') },
  { code: 'watch-limit', re: /^At most \d+ rules may watch/, say: () => say('Too many rules watch a calculation') },
  { code: 'count-only', re: /a count can only use playerCount/, say: () => say('A count can only use the number of players') },
  { code: 'option-unknown', re: /^There is no option called '([^']+)'|^'option' stands for the table's settings/, say: c => say(`Reads ${q(humanId(c.m[1] ?? 'an option'))}, which no longer exists`) },

  // Pieces, places and boards
  { code: 'start-place-unknown', re: /^Unknown zone '([^']+)'\.$/, say: c => {
    const piece = /^components\[(\d+)\]/.exec(c.path)
    const to = c.def.zones.find(z => z.scope === 'shared')
    return say(`Starts in ${q(humanId(c.m[1]))}, which no longer exists`, to && piece ? { kind: 'startElsewhere', label: `Start in ${to.label || to.id}`, arg: `${piece[1]}:${to.id}` } : undefined)
  } },
  { code: 'start-place-scope', re: /^(Per-player pieces|Components) must start in a (?:player|shared) zone, but '([^']+)' is a (?:shared|player) zone/, say: c => (c.m[1] === 'Components'
    ? say(`Starts in ${q(c.name(c.m[2]))}, which belongs to each player`, whoFix(c.def, c.m[2], 'shared'))
    : say(`Each player\u2019s pieces start in ${q(c.name(c.m[2]))}, which is shared`, whoFix(c.def, c.m[2], 'player'))) },
  { code: 'space-unknown', re: /^Unknown space '([^']+)'\.$/, say: c => say(`A link goes to ${q(humanId(c.m[1]))}, which is not a space`) },
  { code: 'style-unknown', re: /^There is no (board|zone) '([^']+)'\.$/, say: c => say(`Styles ${q(humanId(c.m[2]))}, which no longer exists`) },
  { code: 'picture-unknown', re: /^There is no asset|^There is no asset named|has no cell|does not name a picture|is not a sheet/, say: () => say('Uses a picture that is not in the game') },
  { code: 'power-unknown', re: /no piece type or item has an? (?:expression |script )?ability called|no piece type or item has a modifier called/, say: () => say('Uses a power that no piece has') },
  { code: 'make-piece-unknown', re: /^create\(\): there is no piece type/, say: () => say('Makes a piece type that does not exist') },
  { code: 'make-piece-shape', re: /^create\(\): /, say: () => say('A piece of that type cannot be made in play') },
  { code: 'too-many-pieces', re: /more than \d+ component instances/, say: () => say('There are too many pieces on the table') },
  { code: 'sheet-limits', re: /^A sheet can have at most|^'sheet' must be|must be from \d+ to|^'names' must be|There are \d+ cell names/, say: () => say('The picture sheet has a wrong size') },
  { code: 'board-generate', re: /^A track needs at least|^A looping track|'perRow' must|^'rows' and 'cols'|^'generate' must be/, say: () => say('The board\u2019s size is not set right') },
  { code: 'start-value-not-allowed', re: /^The starting value .* is not allowed for|can never be a value of|can never equal/, say: () => say('A value here can never be that') },
  { code: 'owner-visibility', re: /^Only player (zones|boards|variables) can have 'owner' visibility|^Only a value of a player's zone or board can have 'owner' visibility/, say: () => say('Only a per-player place can be private') },
  { code: 'owner-counts', re: /^Only player (zones|boards) can show their counts to the 'owner' only/, say: () => say('Only a per-player place can show its count to its owner') },
  { code: 'compute-elsewhere', re: /^Only a value of the game or of a player can be worked out with 'compute'/, say: () => say('Only a game or player value can be worked out') },
  { code: 'start-not-a-value', re: /^'initial' on a (space|link) gives starting values for the board's values/, say: () => say('Starts a value the board does not have') },
  { code: 'counted-never-shown', re: /^Derived variable '([^']+)' is neither shown nor public/, say: c => say('Is counted but never shown to anyone', { kind: 'showValue', label: 'Show it', arg: c.m[1] }) },
  { code: 'counted-no-start', re: /A derived variable \(with 'compute'\) (has no starting value|is not stored)/, say: () => say('A counted value has no starting value') },
  { code: 'state-vs-fixed', re: /is also a fixed property|is also a product key|is a product key or changeable value|is a built-in property of (spaces|places|links)/, say: () => say('A column and a changeable value share a name') },
  { code: 'board-colour', re: /^A colour is a palette name|^Colours are written/, say: () => say('A colour is not written right') },
  { code: 'contrast', re: /has a contrast ratio of/, say: () => say('Text is hard to read on its background') },
  { code: 'theme-font', re: /^'font' must be one of/, say: () => say('The font is not one the game has') },
  { code: 'key-reserved', re: /is kept for|cannot be a key|Write letter keys/, say: () => say('That key cannot be used') },
  { code: 'key-shared', re: /both use '.+' in phase/, say: () => say('Two moves share a key') },
  { code: 'drag-target-gone', re: /^'drag\.to' must name/, say: () => say('Drags onto a place that is not there') },
  { code: 'drag-shape', re: /^'drag\.|^'gesture' must be|^A gesture acts on/, say: () => say('How players do this is not set up right') },
  { code: 'requirement-shape', re: /^Each requirement must be|^'require' must be/, say: () => say('When this is allowed is not set up right') },
  { code: 'pick-shape', re: /^Each parameter must be|^An action can have at most|^'params' must|does not apply to a '.+' parameter|only applies to an? ('text' parameter|'order' parameter|order with a 'start')|^An order has either 'from'|^A walked order follows|is written as a lambda that gives|is a test written as a lambda/, say: () => say('What the player picks is not set up right') },
  { code: 'move-needs-effect', re: /^'effect' is required/, say: () => say('A move needs something to do') },
  { code: 'rule-event', re: /^'on' is required|^A 'changed' rule|belongs to '.+' rules|^A 'timer' rule names|^A 'check' rule|^A standing rule needs/, say: () => say('A rule is missing a part it needs') },
  { code: 'rule-needs-steps', re: /^'do' is required/, say: () => say('A rule needs something to do') },
  { code: 'routine-needs-body', re: /^'body' is required/, say: () => say('A routine or calculation needs a body') },
  { code: 'result-shape', re: /^'result' must be/, say: () => say('The final score is not set up right') },
  { code: 'prompt-answers', re: /^Each choice must be|^'choices' must be/, say: () => say('The answers are not set up right') },
  { code: 'option-bad', re: /^'default' is required|default must be|default is required|^A toggle's default|^A number option's default|^'kind' must be one of: choice, number, toggle|^A choice option needs|^An option can offer|^'min' cannot be larger|^A game can have at most \d+ options/, say: () => say('An option is not set up right') },
  { code: 'option-when', re: /^A 'when' must give true or false|^This 'when' could not be worked out/, say: () => say('When an option shows is not set up right') },
  { code: 'players-range', re: /^Player counts must satisfy|needs \d+-\d+ players, not/, say: () => say('The player numbers do not fit together') },
  { code: 'teams-parity', re: /^Seat-parity teams/, say: () => say('Teams work best with an even number of players') },
  { code: 'undo-never', re: /^Players will never get the chance to take a move back/, say: () => say('Players can never take a move back') },
  { code: 'expansion', re: /expansion|'extends'|^Nothing to remove|^Write what to remove|^'remove' must be|^Each entry needs an id/, say: () => say('The add-on does not fit its base game') },
  { code: 'image-widget', re: /^'image' must be|^'alt' must be/, say: () => say('A picture on the table is not set up right') },
  { code: 'table-shape', re: /^'(widgets|areas|group|table)' must be|^'table' must be|^Each (widget|area|group) must be|^A widget needs|^An area needs|^A group needs|^Widget '|^Group '|^'widgets' can have/, say: () => say('The table layout is not set up right') },
  { code: 'unknown-setting', re: /^Unknown property '([^']+)' is ignored|^'([^']+)' belongs to .* properties; it is ignored here|is not a widget type this version knows|^'.+' is not (a|an) .+ in this game|'labels' names/, say: () => say('A setting here is not one the game knows') },
  { code: 'builder-notes', re: /^builder |^The builder notes/, say: () => say('The block notes are damaged or too large') },
  { code: 'table-layout-dropped', re: /; this one is ignored|It is ignored\.$|is ignored\.$|is placed automatically|; it is ignored|; the second is ignored|draws nothing|kept, and drawn as nothing|does not fit the grid|^Ignored: the table uses widgets|so it is ignored|is moved to x|is rounded to/, say: () => say('Part of the table layout is not used') },
  { code: 'over-limit', re: /can have at most \d+|can be at most .* wide|is over the .* limit|is larger than|nested too deeply|At most \d+|at most \d+ cells|is cut to/, say: () => say('Goes over a size limit of the game') },

  // Text the game could not read, and format slips only a hand-edited game makes
  { code: 'unreadable-text', re: /^Expected |^Unexpected input|^Only whole numbers are supported|^A script must be text|^Rules are nested too deeply|^A statement |^A node |^An expression |^Unknown (statement|expression) op|^Unknown (binary|unary) operator|^A "lit" node|^A "list" node|^"args" must|^"(.+)" must be an array of statements/, say: c => say(unreadableWhy(c.d.message, c.path, isBlank(c.def, c.path))) },
  { code: 'wrong-kind', re: /must be (text|an array|an object|a list|a name|true or false|a whole number|one of|a rectangle)|must be text, or false|^Each (entry|option|rule|choice|label|board style|zone style) must be an object|^Each (label|entry) must be text|^Each (parameter|entry) must be a (valid )?name|^Values must be|^'type' must be one of|^'kind' must name/, say: () => say('A setting has the wrong kind of value') },
  { code: 'missing-setting', re: /is required|needs an 'id'|is required and must be|needs a 'type'|needs 'of'|an 'id' for areas/, say: () => say('A required setting is missing') },
  { code: 'whole-game', re: /^The definition |^The game could not be|^A game definition must be|^schemaVersion must be|^Written out in full/, say: () => say('The game could not be put together') },
]

// ── Turning a server diagnostic into a problem ──────────────────────────────

/** The message with names for ids, and `phase` said as `stage`: the fallback sentence. */
function translated(def: GameDefinition, d: Diagnostic): string {
  let t = d.message.replace(/'([A-Za-z_][\w.\-]*)'/g, (all, id: string) => (everyNamed(def).some(x => x.id === id) ? q(labelOfId(def, id)) : all))
  t = t.replace(/\blambdas?\b/gi, 'calculation').replace(/\bschemaVersion\b/g, 'game version').replace(/\bparam(eter)?s\b/gi, 'picks').replace(/\bparam(eter)?\b/gi, 'pick')
  t = t.replace(/\bphases\b/gi, 'stages').replace(/\bphase\b/gi, 'stage').replace(/\bgoto\b/g, 'move on').replace(/\bexpression\b/gi, 'calculation')
  return t.replace(/\b[a-z]+[A-Z][A-Za-z]*\b/g, w => humanId(w))
}

const tidy = (s: string): string => s.replace(/\s+/g, ' ').replace(/\.$/, '').trim()

export function explain(def: GameDefinition, d: Diagnostic, index = 0): Problem {
  const { target, label } = targetOf(def, d.path)
  const name = (id: string): string => labelOfId(def, id)
  let said: Said | null = null
  let code = 'fallback'
  for (const e of CATALOGUE) {
    const m = e.re.exec(d.message)
    if (!m) continue
    said = e.say({ def, d, path: d.path, m, label, thing: target.thing, name })
    code = e.code
    break
  }
  const text = said ? said.text : tidy(translated(def, d))
  const group = SECTION_META[target.section].label
  const line = d.line ? ` (line ${d.line}${d.column ? `, column ${d.column}` : ''})` : ''
  return {
    id: `s${index}:${d.path}:${code}`, code, severity: said?.severity ?? d.severity, thing: label, text: text + (said ? '' : line), count: 1, sentence: `${label} \u00B7 ${text}`, group, target,
    fix: said?.fix ?? null, details: d.message + (d.setting ? ` (only with ${d.setting})` : '') + line, source: 'server',
  }
}

// ── What the Workshop works out for itself ──────────────────────────────────

function ownProblem(def: GameDefinition, path: string, id: string, text: string, code: string, fix: ProblemFix | null): Problem {
  const { target, label } = targetOf(def, path)
  return { id: `f:${code}:${id}`, code, severity: 'warning', thing: label, text, count: 1, sentence: `${label} \u00B7 ${text}`, group: SECTION_META[target.section].label, target, fix, details: text, source: 'flow' }
}
const stageProblem = (def: GameDefinition, id: string, text: string, code: string, fix: ProblemFix | null): Problem =>
  ownProblem(def, `phases[${def.phases.findIndex(p => p.id === id)}]`, id, text, code, fix)

/** Where a way in can be added for a stage nothing leads to: the stage before it in the picture, when it has one clear way to go on. */
export function connectFrom(def: GameDefinition, id: string): { from: PhaseDef; where: 'start' | 'move'; actionId?: string } | null {
  const m = buildFlow(def)
  if (m.partial) return null
  const reached = m.stages.filter(s => s.reached === 'yes' && s.id !== id)
  if (reached.length === 0) return null
  const at = def.phases.findIndex(p => p.id === id)
  const before = [...def.phases.slice(0, at)].reverse().find(p => reached.some(s => s.id === p.id))
  const pick = before ?? def.phases.find(p => reached.some(s => s.id === p.id) && p.id !== id)
  const stage = pick && def.phases.find(p => p.id === pick.id)
  if (!stage) return null
  const sf = reached.find(s => s.id === stage.id)
  // Only a stage with no way out: the engine keeps the last stage change asked for, so an added goto would override an existing one.
  if (!sf || sf.computedOut || sf.out.length > 0 || sf.leaves || sf.ends) return null
  const acts = stage.actions ?? []
  if (acts.length === 0) return { from: stage, where: 'start' }
  if (acts.length === 1) {
    const used = def.phases.filter(p => (p.actions ?? []).includes(acts[0])).length
    return used === 1 && def.actions.some(a => a.id === acts[0]) && !ownerOf(def, 'actions', acts[0]) ? { from: stage, where: 'move', actionId: acts[0] } : null
  }
  return null
}

/** A one-at-a-time stage with moves where nothing, anywhere in the game, hands the turn on: the same player would go on for ever. An add-on cannot say: its base game has moves it does not show. */
export function turnNeverPasses(def: GameDefinition, ph: PhaseDef): boolean {
  if (def.extends || ph.mode === 'simultaneous' || (ph.active !== undefined && ph.active !== 'current') || def.meta.maxPlayers < 2) return false
  const mine = (ph.actions ?? []).map(id => def.actions.find(a => a.id === id)).filter((a): a is ActionDef => !!a)
  if (mine.length === 0) return false
  return !changesTurn([...mine.map(a => a.effect), def.rules?.map(r => r.do), def.procedures?.map(p => p.body), def.phases.map(p => p.rules?.map(r => r.do))])
}

/** Something in the game ends it: a rule, a move or a stage says so, or the game has a final score. */
export const hasEnd = (def: GameDefinition): boolean => def.result?.score !== undefined || namesIn([def.actions, def.rules, def.setup, def.phases, def.procedures, def.functions]).has('endGame')
/** The fix of "No way to win yet": the one list of ways the game can end, when the game has any. */
/** Cards are played out of the hands and nothing puts more back: the game is over when the hands are, so that is what is asked. */
const playsOut = (def: GameDefinition): boolean => blocksOf(def).some(b => isPlay(def, b)) && !blocksOf(def).some(b => isTake(def, b))
/** A take: from a shared place into a player's. */
const isTake = (def: GameDefinition, b: BuilderBlock): boolean => b.kind === MOVE && !isPlayer(def, String(b.set.from)) && isPlayer(def, String(b.set.to))
const endFix = (def: GameDefinition): ProblemFix | null => (playsOut(def) ? { kind: 'afterAll', label: 'Choose when it ends', arg: 'hands' } : endMenu(def).entries.length > 0 ? { kind: 'addEnd', label: 'Add an end rule' } : null)

/** Does a piece's start on a board differ from what its settings would write now? */
const startsStale = (def: GameDefinition, piece: string): boolean => sameTree(settlePlacing(def, piece).setup, def.setup) === false

/** Equal whatever order the keys came in: a saved game is read back with its keys sorted. */
function sameTree(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameTree(x, b[i]))
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).filter(k => (a as Record<string, unknown>)[k] !== undefined).sort()
    const kb = Object.keys(b).filter(k => (b as Record<string, unknown>)[k] !== undefined).sort()
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && sameTree((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  }
  return a === b
}

/** Card games: Play with nothing else can leave a player with no move; Draw can run its pile dry. Each is a to-do with the one click that settles it. */
function cardTodos(def: GameDefinition): Problem[] {
  const out: Problem[] = []
  const blocks = blocksOf(def)
  const play = blocks.find(b => isPlay(def, b))
  if (!play) return out
  const draws = blocks.filter(b => isTake(def, b))
  const stage = typeof play.set.stage === 'string' ? play.set.stage : undefined
  const at = (b: BuilderBlock): string => `actions[${Math.max(0, def.actions.findIndex(a => a === moveOfBlock(def, b)))}]`
  const passes = def.actions.some(a => (endsTurn(a.effect) || /passes\./.test(JSON.stringify(a.effect))) && a !== moveOfBlock(def, play) && !draws.some(d => d.owns.actions?.includes(a.id)))
  // Any card in hand can always be played (no test, or follow only if you can) and an empty hand ends the game: nobody is ever left without a move.
  const free = !Array.isArray(play.set.match) || play.set.match.length === 0 || play.set.ifCan === true
  const runsOut = free && blocks.some(b => b.kind === 'end.empty' && b.set.place === play.set.from)
  if (draws.length === 0 && !passes && !runsOut) {
    const canDraw = !('error' in addBlock(def, MOVE))
    out.push({ ...ownProblem(def, at(play), 'stuck', 'A player can get stuck with no move', 'can-get-stuck', canDraw ? { kind: 'addDraw', label: 'Add Draw', ...(stage ? { arg: stage } : {}) } : { kind: 'addMove', label: 'Add a button', ...(stage ? { arg: stage } : {}) }), severity: 'todo' })
  }
  for (const d of draws) {
    const from = typeof d.set.from === 'string' ? d.set.from : ''
    if (d.set.empty || d.set.many === 'fill' || !from || blocks.some(b => b.kind === 'end.empty' && b.set.place === from)) continue
    out.push({ ...ownProblem(def, at(d), `runsOut:${d.id}`, `${labelOfId(def, from)} can be empty`, 'draw-can-run-out', { kind: 'runsOut', label: 'Choose what happens', arg: d.id }), severity: 'todo' })
  }
  return out
}

/** Players can be done for the round, and no rule says what happens when the last one is (the game would be stuck there). */
export function lastOneUnhandled(def: GameDefinition): boolean {
  const rules = def.rules ?? []
  if (!doneRuleOf(def)) return false
  const nobody = (r: RuleDef): boolean => r.on === 'turn' || r.on === 'always' ? /"name":"current"\},"right":null|current\s*==\s*null/.test(JSON.stringify(r.if ?? '')) : false
  return !rules.some(r => nobody(r) && ['endGame', 'goto', 'enter'].some(n => namesIn(r.do).has(n)))
}

/** A rule with "you" winning where nobody is acting (any rule but one about a move tried or done), as it would be naming someone who is there. */
function namedWinner(r: RuleDef): RuleDef | null {
  if (r.on === 'acted' || r.on === 'check') return null
  const who = r.on === 'moved' ? 'piece.owner' : 'current'
  let hit = false
  const walk = (v: unknown, inside: boolean): unknown => {
    if (typeof v === 'string') return v.replace(/endGame\(([^;]*)\)/g, (_all, a: string) => { const b = a.replace(/(?<![.\w"])me(?![\w"])/g, who); hit ||= b !== a; return `endGame(${b})` })
    if (Array.isArray(v)) return v.map(x => walk(x, inside))
    if (v === null || typeof v !== 'object') return v
    const o = v as Record<string, unknown>
    if (inside && o.op === 'ref' && o.name === 'me') { hit = true; return who === 'current' ? { op: 'ref', name: who } : { op: 'get', target: { op: 'ref', name: 'piece' }, prop: 'owner' } }
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, walk(x, inside || o.fn === 'endGame')]))
  }
  const out = walk(r.do, false) as RuleDef['do']
  return hit ? { ...r, do: out } : null
}

/** The problems found by reading the definition itself (no server): a stage nothing leads to, and blocks that are broken. */
export function ownProblems(def: GameDefinition): Problem[] {
  const out: Problem[] = []
  const m = buildFlow(def)
  if (!m.partial) {
    for (const s of m.stages) {
      if (s.reached !== 'no' || s.first) continue
      out.push(stageProblem(def, s.id, 'Not reached \u00B7 nothing leads here', 'stage-not-reached', connectFrom(def, s.id) ? { kind: 'connect', label: 'Connect', arg: s.id } : null))
    }
  }
  ;(def.rules ?? []).forEach((r, i) => {
    if (namedWinner(r)) out.push({ ...ownProblem(def, `rules[${i}]`, r.id, 'Game end names no player', 'end-no-player', { kind: 'nameWinner', label: r.on === 'moved' ? 'Name the piece\u2019s owner' : 'Name the current player', arg: r.id }), severity: 'todo' })
  })
  if (lastOneUnhandled(def)) out.push({ ...ownProblem(def, 'result', 'everyone-done', 'Nothing happens yet', 'everyone-done', { kind: 'afterAll', label: 'Choose what happens', arg: 'todo' }), thing: 'Everyone is finished for this round', sentence: 'Everyone is finished for this round \u00B7 nothing happens yet', severity: 'todo' })
  else if (!hasEnd(def)) out.push({ ...ownProblem(def, 'result', 'game', 'No way to win yet', 'no-end', endFix(def)), thing: 'Game end', sentence: 'Game end \u00B7 No way to win yet', severity: 'todo' })
  if (winnerUnset(def)) out.push({ ...ownProblem(def, 'result.winner', 'winner', 'Nobody can win yet', 'no-winner', { kind: 'afterAll', label: 'Choose who wins', arg: 'wins' }), thing: 'Game end', sentence: 'Game end \u00B7 nobody can win yet', severity: 'todo' })
  out.push(...cardTodos(def))
  // The question about a place that fills, when it was put off ("Not now").
  const filling = filledBy({ ...def, builder: undefined }, def)
  if (filling) out.push({ ...ownProblem(def, `zones[${def.zones.findIndex(z => z.id === filling)}]`, filling, 'When every player has put one card in \u2026', 'fill-unasked', { kind: 'afterAll', label: 'Choose what happens', arg: `fill:${filling}` }), severity: 'todo' })
  // A draw that keeps the turn and has nothing (or not yet the total) to end it: the same question, from the list.
  for (const s of neverStops(def)) out.push({ ...ownProblem(def, `actions[${def.actions.findIndex(a => a.id === s.moveId)}]`, s.moveId, 'never stops', 'never-stops', { kind: 'goesOn', label: 'Choose what stops it', arg: s.moveId }), thing: labelOfId(def, s.moveId), sentence: `${labelOfId(def, s.moveId)} never stops`, severity: 'todo' })
  for (const u of unlimitedTotals(def)) out.push({ ...ownProblem(def, `vars[${u.index}]`, u.id, 'Best total not over \u2026', 'total-limit', null), severity: 'todo' })
  for (const s of neverOnBoard(def)) {
    const i = (def.boards ?? []).findIndex(b => b.id === s.board)
    out.push({ ...ownProblem(def, `boards[${i}]`, `${s.piece}:${s.board}`, `${sentenceCase(labelOfId(def, s.piece))} never gets onto ${labelOfId(def, s.board)}`, 'never-on-board', { kind: 'putOn', label: 'Put on first space', arg: `${s.piece}:${s.board}` }), severity: 'todo' })
  }
  for (const z of neverDealt(def)) {
    const i = def.zones.findIndex(x => x.id === z)
    const hand = def.zones.some(x => x.scope === 'player')
    out.push({ ...ownProblem(def, `zones[${i}]`, z, `Cards never leave ${labelOfId(def, z)}`, 'never-dealt', { kind: 'deal', label: hand ? 'Deal to each player' : 'Add a Hand', arg: z }), severity: 'todo' })
  }
  // A piece whose kind or start place changed after it was put on a board: its Game start line still takes it from where it was.
  for (const p of placementsOf(def)) {
    if (!p.editable || !startsStale(def, p.piece)) continue
    out.push(ownProblem(def, 'setup', `${p.piece}:${p.board}`, `Start no longer matches ${labelOfId(def, p.piece).toLowerCase()} on ${labelOfId(def, p.board)}`, 'start-out-of-date', { kind: 'settle', label: 'Update', arg: p.piece }))
  }
  for (const s of def.phases) if (turnNeverPasses(def, s)) out.push(stageProblem(def, s.id, 'Turn never passes', 'turn-never-passes', { kind: 'addMove', label: 'Add a button', arg: s.id }))
  def.actions.forEach((a, i) => {
    const e = a.effect
    if (e === undefined || (typeof e === 'string' && e.trim() === '') || (Array.isArray(e) && e.length === 0)) out.push(ownProblem(def, `actions[${i}].effect`, a.id, 'Does nothing yet', 'move-does-nothing', null))
  })
  ;(def.rules ?? []).forEach((r, i) => {
    if (r.on !== 'check' && (r.do === undefined || (Array.isArray(r.do) && r.do.length === 0) || (typeof r.do === 'string' && r.do.trim() === '')) && !ownerOf(def, 'rules', r.id)) {
      out.push({ ...ownProblem(def, `rules[${i}]`, r.id, 'Does nothing yet', 'rule-does-nothing', { kind: 'dropRule', label: 'Remove it', arg: r.id }), severity: 'todo' })
    }
  })
  for (const b of blocksOf(def)) {
    const k = kindOf(b.kind)
    if (!k) continue
    const group = k.group
    const section: SectionId = group === 'verb' || group === 'place' ? 'board' : 'rules'
    const piece = typeof b.set.piece === 'string' ? def.components.findIndex(c => c.id === b.set.piece) : -1
    // Game end and Winner live under Rules (the final score is where they are); the others sit on their piece.
    const path = section === 'rules' ? 'result' : piece >= 0 ? `components[${piece}]` : ''
    const at = (): Pick<Problem, 'target' | 'group' | 'focus'> => ({ target: { section, thing: path ? thingForPath(def, path) : GAME, path, field: null }, group: SECTION_META[section].label, focus: [`block:${b.id}`] })
    const words = blockWords(def, b)
    if (words && words.status === 'broken') {
      out.push({ id: `b:${b.id}`, code: 'block-broken', severity: 'warning', thing: words.title, text: words.text, count: 1, sentence: `${words.title} \u00B7 ${words.text}`, ...at(), fix: { kind: 'rebuild', label: 'Rebuild', arg: b.id }, details: words.text, source: 'block' })
      continue
    }
    for (const qn of k.controls(def, b.set)) {
      // An answer that writes several settings is not a setting of its own.
      if (qn.kind !== 'choice' || qn.options.some(o => o.set)) continue
      const cur = String(b.set[qn.id] ?? qn.default)
      if (cur === '' || qn.options.some(o => o.value === cur)) continue
      const text = `Uses ${q(humanId(cur))}, which no longer exists`
      out.push({ id: `b:${b.id}:${qn.id}`, code: 'block-missing-thing', severity: 'warning', thing: k.line?.(def, b.set) ?? k.title, text, count: 1, sentence: `${k.line?.(def, b.set) ?? k.title} \u00B7 ${text}`, ...at(), fix: null, details: text, source: 'block' })
    }
  }
  return out
}

/** The plain sentence for a block that was edited by hand, is broken or is unknown. Null when it is fine. */
export function blockWords(def: GameDefinition, b: BuilderBlock): { status: 'edited' | 'broken' | 'unknown'; title: string; text: string } | null {
  const status = statusOf(def, b)
  if (status === 'ok') return null
  const title = kindOf(b.kind)?.line?.(def, b.set) ?? kindOf(b.kind)?.title ?? 'A block'
  const text = status === 'edited' ? 'Edited by hand \u00B7 keep or reset' : status === 'broken' ? 'Something it made is gone \u00B7 rebuild' : 'Made by a newer version of the Workshop'
  return { status, title, text }
}

/** Every problem to list: the server's, then the Workshop's own. Errors first, then in the order the game reads. */
export function problemsOf(def: GameDefinition, diags: Diagnostic[]): Problem[] {
  const merged: Problem[] = []
  for (const p of [...diags.map((d, i) => explain(def, d, i)), ...ownProblems(def)]) {
    const same = merged.find(m => m.severity === p.severity && m.thing === p.thing && m.text === p.text && m.target.section === p.target.section)
    if (same) same.count += 1; else merged.push(p)
  }
  const rank = (p: Problem): number => (p.severity === 'error' ? 0 : p.severity === 'warning' ? 1 : 2)
  return merged.sort((a, b) => rank(a) - rank(b))
}

export interface ProblemGroup { heading: string; section: SectionId; items: Problem[] }

/** The same problems under Board & pieces / Rules / ... in the order of the Workshop's sections. */
export function groupProblems(list: Problem[]): ProblemGroup[] {
  const order: SectionId[] = ['start', 'board', 'rules', 'look', 'try', 'share']
  return order
    .map(section => ({ section, heading: SECTION_META[section].label, items: list.filter(p => p.target.section === section) }))
    .filter(g => g.items.length > 0)
}

// ── Fixes ────────────────────────────────────────────────────────────────────

/** What a problem's fix does to the definition, as a command (one undo step), or null when it no longer applies. */
export function applyFix(def: GameDefinition, p: Problem): C.CmdResult | null {
  const fix = p.fix
  if (!fix) return null
  switch (fix.kind) {
    case 'connect': {
      const id = fix.arg ?? ''
      const c = connectFrom(def, id)
      if (!c) return null
      const to = labelOfId(def, id)
      const from = labelOfId(def, c.from.id)
      if (c.where === 'start') {
        return { def: { ...def, phases: def.phases.map(s => (s.id === c.from.id ? withPhaseScript(s, 'entered', withGoto(phaseScript(s, 'entered'), id)) : s)) }, select: { kind: 'stage', id }, message: `${from} now leads to ${to}.` }
      }
      const next = def.actions.map((a): ActionDef => (a.id === c.actionId ? { ...a, effect: withGoto(a.effect, id) } : a))
      return { def: { ...def, actions: next }, select: { kind: 'stage', id }, message: `${from} now leads to ${to}.` }
    }
    case 'sendOn': {
      const id = fix.arg ?? ''
      const to = canSendOn(def, id)
      if (!to) return null
      return { def: { ...def, phases: def.phases.map(s => (s.id === id ? withPhaseScript(s, 'entered', withGoto(undefined, to.id)) : s)) }, select: { kind: 'stage', id }, message: `${labelOfId(def, id)} now goes on to ${labelOfId(def, to.id)}.` }
    }
    case 'putOn': {
      const [piece, board] = (fix.arg ?? '').split(':')
      const at = neverOnBoard(def).find(x => x.piece === piece && x.board === board)
      const r = at ? startOn(def, at) : null
      return r && !('error' in r) ? { def: r.def, select: { kind: 'piece', id: piece }, message: r.message } : null
    }
    case 'setWho': {
      const [zone, to] = (fix.arg ?? '').split(':')
      return def.zones.some(z => z.id === zone) ? { def: setWhose(def, zone, to === 'player' ? 'player' : 'shared'), select: { kind: 'place', id: zone }, message: `${labelOfId(def, zone)} is now ${to === 'player' ? 'each player\u2019s' : 'shared'}.` } : null
    }
    case 'startElsewhere': {
      const [i, to] = (fix.arg ?? '').split(':')
      const c = def.components[Number(i)]
      return c && def.zones.some(z => z.id === to) ? C.startHere(def, c.id, to) : null
    }
    case 'deal': {
      const pile = fix.arg ?? ''
      return neverDealt(def).includes(pile) ? { def: dealToEach(def, pile), select: { kind: 'place', id: pile }, message: 'Dealing 5 to each player at the start.' } : null
    }
    case 'settle': {
            return !startsStale(def, fix.arg ?? '') ? null : { def: settlePlacing(def, fix.arg ?? ''), select: { kind: 'piece', id: fix.arg ?? '' }, message: 'Game start now matches the piece.' }
    }
    case 'allowIn': return C.allowInStage(def, fix.arg ?? '', def.phases[0]?.id ?? '')
    case 'dropMissing': {
      const known = new Set(def.actions.map(a => a.id))
      const i = def.phases.findIndex(s => s.id === p.target.thing.id)
      if (i < 0) return null
      const kept = (def.phases[i].actions ?? []).filter(a => known.has(a))
      return { def: { ...def, phases: def.phases.map((s, j) => (j === i ? { ...s, actions: kept } : s)) }, select: p.target.thing, message: `Removed moves that no longer exist from ${p.thing}.` }
    }
    case 'rebuild': { const r = resetBlock(def, fix.arg ?? ''); return 'error' in r ? null : { def: r.def, message: r.message } }
    case 'nameWinner': return { def: { ...def, rules: (def.rules ?? []).map(r => (r.id === fix.arg ? namedWinner(r) ?? r : r)) }, message: `${fix.label}.` }
    case 'dropRule': return C.deleteThing(def, { kind: 'rule', id: fix.arg ?? '' })
    case 'addStage': return C.addStage(def)
    case 'showValue': return C.setValue(def, fix.arg ?? '', { show: true }, `${labelOfId(def, fix.arg ?? '')} is now shown.`)
    default: return null
  }
}

/** The key of the element Show should focus once the section is open, in preference order. */
export function focusKeys(p: Problem): string[] {
  if (p.focus) return p.focus
  const t = p.target.thing
  if (t.kind !== 'game') return [thingKey(t)]
  const root = /^[A-Za-z]+/.exec(p.target.path)?.[0] ?? ''
  if (root === 'setup') return ['pseudo:setup']
  if (root === 'result') return ['pseudo:end']
  if (root === 'meta' && /\.(undo|confirm|endTurn|endMode)\b/.test(p.target.path)) return ['pseudo:comfort']
  return []
}

// ── Messages from the checks that play test games ───────────────────────────

/** A runtime message with ids said in words, for "A rule failed: ...". */
export function plainRuntime(def: GameDefinition | null, message: string): string {
  const named = def ? message.replace(/'([A-Za-z_][\w.\-]*)'/g, (all, id: string) => (everyNamed(def).some(x => x.id === id) ? q(labelOfId(def, id)) : all)) : message
  return named.replace(/\bphase\b/gi, 'stage').replace(/\bgoto\b/g, 'move on').replace(/\b[a-z]+[A-Z][A-Za-z]*\b/g, w => humanId(w)).replace(/\s+/g, ' ').trim()
}
