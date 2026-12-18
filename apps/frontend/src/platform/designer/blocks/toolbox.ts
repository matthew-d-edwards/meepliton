// Toolbox (category flyouts) built from the catalog plus the live definition.
import type { Catalog, GameDefinition } from '../../../engine/types'
import { BINARY_OPERATORS } from './blocklyAst'
import type { SlotKind } from './blocklyAst'
import { styleForCategory } from './blockDefs'

interface ToolboxBlock {
  kind: 'block'
  type: string
  fields?: Record<string, string | number>
  extraState?: { itemCount: number }
  inputs?: Record<string, { block: ToolboxBlock }>
}
interface ToolboxLabel { kind: 'label'; text: string }
type ToolboxItem = ToolboxBlock | ToolboxLabel
interface ToolboxCategory { kind: 'category'; name: string; categorystyle: string; contents: ToolboxItem[] }
export interface ToolboxDefinition { kind: 'categoryToolbox'; contents: ToolboxCategory[] }

export interface ToolboxContext {
  /** Names the surrounding slot provides: action parameters, function parameters, `card`... */
  params: string[]
  /** `random` is only allowed in scripts. */
  allowRandom: boolean
}

const block = (type: string, extra: Partial<ToolboxBlock> = {}): ToolboxBlock => ({ kind: 'block', type, ...extra })
const refBlock = (name: string): ToolboxBlock => block('ref', { fields: { NAME: name } })

const OP_GROUPS: { name: string; style: string; ops: string[] }[] = [
  { name: 'Math', style: 'math_category', ops: BINARY_OPERATORS.filter(o => ['+', '-', '*', '/', '%', '<', '<=', '>', '>='].includes(o)) },
  { name: 'Logic', style: 'logic_category', ops: ['==', '!=', '&&', '||'] },
]

export function buildToolbox(
  catalog: Catalog,
  definition: GameDefinition,
  kind: SlotKind,
  ctx: ToolboxContext,
): ToolboxDefinition {
  const cats: ToolboxCategory[] = []

  cats.push({
    kind: 'category', name: 'Values', categorystyle: 'values_category',
    contents: [
      block('lit_number', { fields: { VALUE: 0 } }),
      block('lit_text', { fields: { VALUE: 'text' } }),
      block('lit_bool', { fields: { VALUE: 'true' } }),
      block('lit_bool', { fields: { VALUE: 'false' } }),
      block('lit_null'),
      block('list', { extraState: { itemCount: 2 } }),
      block('get', { inputs: { TARGET: { block: refBlock('me') } }, fields: { PROP: 'name' } }),
      ...catalog.values.map(v => refBlock(v.name)),
      refBlock('name'),
    ],
  })

  cats.push({
    kind: 'category', name: 'Logic', categorystyle: 'logic_category',
    contents: [
      ...OP_GROUPS[1].ops.map(o => block('binary', { fields: { OP: o } })),
      block('unary', { fields: { OP: '!' } }),
      block('cond'),
    ],
  })
  cats.push({
    kind: 'category', name: 'Math', categorystyle: 'math_category',
    contents: [
      ...OP_GROUPS[0].ops.map(o => block('binary', { fields: { OP: o } })),
      block('unary', { fields: { OP: '-' } }),
      ...catalog.functions
        .filter(f => styleForCategory(f.category) === 'math_blocks' && (ctx.allowRandom || f.name !== 'random'))
        .map(f => block(`fn_${f.name}`)),
    ],
  })

  const fnCats: [string, string, string][] = [
    ['Lists', 'Lists', 'lists_category'],
    ['Queries', 'Queries', 'queries_category'],
    ['Zones', 'Zones', 'zones_category'],
    ['Players', 'Players', 'players_category'],
  ]
  for (const [name, catalogCat, style] of fnCats) {
    cats.push({
      kind: 'category', name, categorystyle: style,
      contents: catalog.functions.filter(f => f.category === catalogCat).map(f => block(`fn_${f.name}`)),
    })
  }

  // Any other catalog category (for example Boards) appears automatically.
  const known = new Set(['Lists', 'Queries', 'Zones', 'Players', 'Math and text', 'Chance'])
  const extra = [...new Set(catalog.functions.map(f => f.category))].filter(c => !known.has(c))
  for (const cat of extra) {
    cats.push({
      kind: 'category', name: cat, categorystyle: styleForCategory(cat).replace('_blocks', '_category'),
      contents: catalog.functions.filter(f => f.category === cat).map(f => block(`fn_${f.name}`)),
    })
  }

  if (kind === 'script') {
    cats.push({
      kind: 'category', name: 'Steps', categorystyle: 'statements_category',
      contents: [block('stmt_var'), block('stmt_assign'), block('stmt_if'), block('stmt_foreach')],
    })
    const byCat = new Map<string, ToolboxBlock[]>()
    for (const c of catalog.commands) {
      byCat.set(c.category, [...(byCat.get(c.category) ?? []), block(`cmd_${c.name}`)])
    }
    const contents: ToolboxItem[] = []
    for (const [cat, blocks] of byCat) {
      contents.push({ kind: 'label', text: cat }, ...blocks)
    }
    cats.push({ kind: 'category', name: 'Actions', categorystyle: 'commands_category', contents })
  }

  // This game — dynamic
  const game: ToolboxItem[] = []
  if (ctx.params.length > 0) {
    game.push({ kind: 'label', text: 'Available here' }, ...ctx.params.map(refBlock))
  }
  const vars = definition.vars.filter(v => v.id)
  if (vars.length > 0) game.push({ kind: 'label', text: 'Variables' }, ...vars.map(v => refBlock(v.id)))
  const shared = definition.zones.filter(z => z.id && z.scope === 'shared')
  if (shared.length > 0) game.push({ kind: 'label', text: 'Shared zones' }, ...shared.map(z => refBlock(z.id)))
  const boards = (definition.boards ?? []).filter(b => b.id && b.scope !== 'player')
  if (boards.length > 0) game.push({ kind: 'label', text: 'Boards' }, ...boards.map(b => refBlock(b.id)))
  // A place or board each player has is named through its player: `me.hand`, `me.mat`.
  const playerPlaces = [...definition.zones.filter(z => z.id && z.scope === 'player'), ...(definition.boards ?? []).filter(b => b.id && b.scope === 'player')]
  if (playerPlaces.length > 0) {
    game.push(
      { kind: 'label', text: 'Player zones (of me)' },
      ...playerPlaces.map(z => block('get', { inputs: { TARGET: { block: refBlock('me') } }, fields: { PROP: z.id } })),
    )
  }
  // `order` is the list of players still taking part; offer it even if the catalog is older than the engine.
  if (!catalog.values.some(v => v.name === 'order')) game.push({ kind: 'label', text: 'Turn order' }, refBlock('order'))
  const procs = kind === 'script' ? (definition.procedures ?? []).filter(f => f.id) : []
  if (procs.length > 0) game.push({ kind: 'label', text: 'Your reusable steps' }, ...procs.map(f => block(`cmd_${f.id}`)))
  const fns = (definition.functions ?? []).filter(f => f.id)
  if (fns.length > 0) game.push({ kind: 'label', text: 'Your helpers' }, ...fns.map(f => block(`fn_${f.id}`)))
  cats.push({ kind: 'category', name: 'This game', categorystyle: 'game_category', contents: game })

  return { kind: 'categoryToolbox', contents: cats.filter(c => c.contents.length > 0) }
}
