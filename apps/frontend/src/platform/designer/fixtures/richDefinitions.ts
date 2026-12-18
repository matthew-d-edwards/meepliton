// Fixtures for the newer parts of the model (spec sections 14, 15 and 16): richer choices, abilities,
// clocks, options, expansions and many-symbol faces. They back the mocked designer API used to check the
// editor; the server side of sections 15 and 16 is not built yet, so everything here follows the spec text.
import type { Catalog, DefinitionDetail, DefinitionSummary, ExpansionInfo, GameDefinition, ItemDef } from '../../../engine/types'
import { withParams } from '../tabs/ParamEditor'
import { sampleCatalog } from './sampleAsts'

const e = (name: string): { name: string; kind: 'expr' } => ({ name, kind: 'expr' })
const l = (name: string): { name: string; kind: 'lambda' } => ({ name, kind: 'lambda' })

/** The catalog plus what sections 14, 15.1, 15.2 and 15.3 add: a much bigger palette. */
export const richCatalog: Catalog = {
  ...sampleCatalog,
  functions: [
    ...sampleCatalog.functions,
    { name: 'on', category: 'Pieces on pieces', doc: 'The place on top of a piece. Pieces can be moved onto it.', params: [e('piece')] },
    { name: 'holder', category: 'Pieces on pieces', doc: 'The piece this piece sits on, or null.', params: [e('piece')] },
    { name: 'holderPlayer', category: 'Pieces on pieces', doc: 'The player who owns the place the piece is in.', params: [e('piece')] },
    { name: 'intersect', category: 'Sets', doc: 'The values two lists share, in first-seen order.', params: [e('a'), e('b')] },
    { name: 'union', category: 'Sets', doc: 'Every value from either list, without repeats.', params: [e('a'), e('b')] },
    { name: 'countWhere', category: 'Sets', doc: 'How many items pass a test.', params: [e('list'), l('where')] },
    { name: 'ask', category: 'Abilities', doc: 'Works out an expression ability of a piece.', params: [e('piece'), e('name')] },
    { name: 'modified', category: 'Abilities', doc: 'Passes a value through the modifiers of every live piece.', params: [e('name'), e('base')] },
    { name: 'timeLeft', category: 'Clocks', doc: 'Whole seconds left on a clock, or null when it is not running.', params: [e('name')] },
    { name: 'length', category: 'Text', doc: 'Number of characters in a text.', params: [e('text')] },
    { name: 'lower', category: 'Text', doc: 'Text in lower case.', params: [e('text')] },
    { name: 'upper', category: 'Text', doc: 'Text in upper case.', params: [e('text')] },
    { name: 'letters', category: 'Text', doc: 'A list of the single letters of a text.', params: [e('text')] },
    { name: 'join', category: 'Text', doc: 'Joins a list into one text.', params: [e('list'), e('separator')] },
    { name: 'startsWith', category: 'Text', doc: 'True when a text starts with another.', params: [e('text'), e('start')] },
    { name: 'endsWith', category: 'Text', doc: 'True when a text ends with another.', params: [e('text'), e('end')] },
    { name: 'containsText', category: 'Text', doc: 'True when a text contains another.', params: [e('text'), e('part')] },
    { name: 'map', category: 'Maps', doc: 'An empty map.', params: [] },
    { name: 'put', category: 'Maps', doc: 'A new map with one more key.', params: [e('map'), e('key'), e('value')] },
    { name: 'keys', category: 'Maps', doc: 'The keys of a map.', params: [e('map')] },
  ],
  commands: [
    ...sampleCatalog.commands,
    { name: 'create', category: 'Pieces on pieces', doc: 'Make new pieces of a piece type in a place.', params: [e('type'), e('place'), e('count')] },
    { name: 'destroy', category: 'Pieces on pieces', doc: 'Remove a piece, and everything on it, from the game.', params: [e('piece')] },
    { name: 'run', category: 'Abilities', doc: 'Run a step ability of a piece.', params: [e('piece'), e('name')] },
    { name: 'startTimer', category: 'Clocks', doc: 'Start a named clock.', params: [e('name'), e('seconds')] },
    { name: 'cancelTimer', category: 'Clocks', doc: 'Stop a named clock.', params: [e('name')] },
  ],
}

function building(i: number): ItemDef {
  return { id: `b${String(i).padStart(2, '0')}`, props: { cost: 1 + (i % 5), tags: i % 3 === 0 ? ['stone', 'town'] : ['wood'] } }
}

/** A game that uses everything: options, items, abilities, clocks, all kinds of choices and a many-symbol face. */
export const harbourTown: GameDefinition = {
  schemaVersion: 2,
  meta: { name: 'Harbour Town', description: 'Build a busy town. Add the harbour for more buildings.', minPlayers: 2, maxPlayers: 4, teams: 'none' },
  options: [
    { id: 'harbour', label: 'Harbour buildings', kind: 'toggle', default: false },
    { id: 'length', label: 'Game length', kind: 'choice', choices: [{ value: 'short', label: 'Short' }, { value: 'long', label: 'Long' }], default: 'short' },
    { id: 'rounds', label: 'Number of rounds', kind: 'number', min: 3, max: 12, default: 6 },
  ],
  components: [
    {
      id: 'buildings', zone: 'market', count: 1,
      abilities: { onBuild: '', worth: '1' },
      modifiers: { cost: 'v => v' },
      rules: [{ id: 'taxWeek', on: 'turn', if: 'holderPlayer(self) == current', do: 'current.coins += 1;' }],
      items: [
        { id: 'mill', props: { cost: 2, tags: ['wood', 'farm'] }, abilities: { worth: 'count(me.hand)' } },
        { id: 'forge', props: { cost: 4, tags: ['stone'] }, abilities: { onBuild: 'move(top(deck), me.hand);' }, modifiers: { cost: 'v => v - 1' } },
        { id: 'lighthouse', props: { cost: 5, tags: ['harbour', 'stone'] }, when: 'option.harbour' },
        { id: 'pier', props: { cost: 3, tags: ['harbour', 'wood'] }, when: 'option.harbour' },
        ...Array.from({ length: 58 }, (_, i) => building(i + 1)),
      ],
    },
    {
      id: 'faces', zone: 'deck',
      items: [
        { id: 'card1', props: { symbols: ['sun', 'key', 'leaf'] } },
        { id: 'card2', props: { symbols: ['sun', 'moon', 'fish'] } },
        { id: 'card3', props: { symbols: ['key', 'moon', 'star'] } },
      ],
    },
  ],
  zones: [
    { id: 'market', label: 'Market', scope: 'shared', visibility: 'public', layout: 'row' },
    { id: 'deck', label: 'Deck', scope: 'shared', visibility: 'hidden', layout: 'pile' },
    { id: 'town', label: 'Town', scope: 'player', visibility: 'public', layout: 'row', live: true },
    { id: 'hand', label: 'Hand', scope: 'player', visibility: 'owner', layout: 'fan' },
    { id: 'quay', label: 'Quay', scope: 'shared', visibility: 'public', layout: 'row', when: 'option.harbour' },
  ],
  vars: [
    { id: 'coins', scope: 'player', initial: 5, label: 'Coins', show: true },
    { id: 'tide', scope: 'shared', initial: 0, label: 'Tide', when: 'option.harbour' },
  ],
  rules: [
    { id: 'harvest', on: 'timer', timer: 'harvest', do: 'log("The harvest is in");' },
    { id: 'harbourBonus', when: 'option.harbour', on: 'always', if: 'false', do: [] },
  ],
  setup: 'startTimer("harvest", 90);',
  phases: [
    { id: 'build', label: 'Build', active: 'current', actions: ['buy', 'bid', 'name'], timeLimit: '60', onTimeout: 'current = next(current);' },
    { id: 'harbourRound', label: 'Harbour round', active: 'current', actions: ['buy'], when: 'option.harbour' },
  ],
  actions: [
    { id: 'buy', label: 'Buy', params: [{ name: 'building', label: 'Building', from: 'market' }], require: [], effect: 'move(building, me.town);' },
    withParams({ id: 'bid', label: 'Bid', require: [], effect: 'me.coins = me.coins - amount;' }, [
      { name: 'cards', label: 'Cards to pay with', kind: 'pickMany', from: 'me.hand', min: '1', max: '3' },
      { name: 'amount', label: 'Bid', kind: 'number', min: '1', max: 'me.coins' },
    ]),
    withParams({ id: 'name', label: 'Name a colour', require: [], effect: 'log(colour);' }, [
      { name: 'colour', label: 'Colour', kind: 'text', maxLength: 20, oneOf: '["red", "blue"]' },
    ]),
  ],
  view: { card: { label: 'card.id', parts: 'card.symbols', partLabel: 'part => upper(part)', partImage: 'part => "sym-" + part' } },
  assets: [{ name: 'sym-sun', id: 'asset-sun' }],
}

/** An expansion of Harbour Town: it adds, replaces and removes (section 16.3). */
export const harbourExpansion: GameDefinition = {
  schemaVersion: 2,
  meta: { name: 'Harbour Town: Night Market', description: 'Adds a night market.', minPlayers: 2, maxPlayers: 4, teams: 'none' },
  extends: 'd-harbour',
  components: [],
  zones: [{ id: 'nightMarket', label: 'Night market', scope: 'shared', visibility: 'public', layout: 'row' }],
  vars: [],
  phases: [],
  actions: [],
  remove: ['zones/quay'],
}

function summary(id: string, name: string, o: Partial<DefinitionSummary>): DefinitionSummary {
  return {
    id, name, description: 'A game made in the designer.', minPlayers: 2, maxPlayers: 4,
    isExample: false, isMine: true, isValid: true, updatedAt: '2026-12-01T10:00:00Z',
    visibility: 'private', allowCopy: true, ownerName: 'Me', myRole: 'owner', ...o,
  }
}

export const richSummaries: DefinitionSummary[] = [
  summary('d-harbour', 'Harbour Town', {}),
  summary('d-night', 'Harbour Town: Night Market', { extends: 'd-harbour' }),
  summary('d-plain', 'Plain Game', {}),
  summary('d-other-ex', 'Orphan Expansion', { extends: 'd-ex-eights', isMine: true }),
  summary('d-ex-eights', 'Crazy Eights', { isExample: true, isMine: false, ownerName: null, myRole: 'viewer', visibility: 'public' }),
]

export const richExpansions: ExpansionInfo[] = [
  { id: 'd-night', name: 'Harbour Town: Night Market', ownerName: 'Me', isValid: true },
  { id: 'd-broken', name: 'Pirate Cove', ownerName: 'Ada Lovelace', isValid: false },
]

export function richDetail(id: string, content: GameDefinition, revision: number): DefinitionDetail {
  return {
    id, name: content.meta.name, description: content.meta.description, isExample: false, isMine: true, revision, content,
    visibility: 'private', allowCopy: true, ownerName: 'Me', myRole: 'owner',
    isValid: true, extends: null,
    options: content.options ?? [],
    expansions: id === 'd-harbour' ? richExpansions : [],
  }
}
