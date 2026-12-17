// Runtime block registration (Blockly side). Pure mapping lives in blocklyAst.ts.
import * as Blockly from 'blockly/core'
import type { ParamSig, Signatures } from './blocklyAst'
import { BINARY_OPERATORS, ROOT_EXPR, ROOT_SCRIPT, UNARY_OPERATORS } from './blocklyAst'

export type StyleName =
  | 'root_blocks' | 'values_blocks' | 'logic_blocks' | 'math_blocks' | 'lists_blocks' | 'queries_blocks'
  | 'zones_blocks' | 'players_blocks' | 'statements_blocks' | 'commands_blocks' | 'game_blocks'

export const STYLE_NAMES: StyleName[] = [
  'root_blocks', 'values_blocks', 'logic_blocks', 'math_blocks', 'lists_blocks', 'queries_blocks',
  'zones_blocks', 'players_blocks', 'statements_blocks', 'commands_blocks', 'game_blocks',
]

const OP_LABELS: Record<string, string> = {
  '+': '+', '-': '\u2212', '*': '\u00d7', '/': '\u00f7', '%': 'mod', '==': '=', '!=': '\u2260',
  '<': '<', '<=': '\u2264', '>': '>', '>=': '\u2265', '&&': 'and', '||': 'or',
}

export function styleForCategory(category: string): StyleName {
  switch (category) {
    case 'Lists': return 'lists_blocks'
    case 'Queries': return 'queries_blocks'
    case 'Zones':
    case 'Boards': return 'zones_blocks'
    case 'Players': return 'players_blocks'
    case 'Math and text':
    case 'Chance': return 'math_blocks'
    default: return 'values_blocks'
  }
}

interface JsonBlock { type: string; [key: string]: unknown }

function define(def: JsonBlock): void {
  Blockly.Blocks[def.type] = {
    init(this: Blockly.Block) {
      this.jsonInit(def)
    },
  }
}

function paramMessage(params: ParamSig[]): { message: string; args: unknown[] } {
  let message = ''
  const args: unknown[] = []
  params.forEach((p, i) => {
    if (p.kind === 'lambda') {
      args.push({ type: 'field_input', name: `VAR${i}`, text: 'x' }, { type: 'input_value', name: `ARG${i}` })
      message += ` ${p.name} %${args.length - 1} \u2192 %${args.length}`
    } else {
      args.push({ type: 'input_value', name: `ARG${i}` })
      message += ` ${p.name} %${args.length}`
    }
  })
  return { message, args }
}

interface ListBlock extends Blockly.Block {
  itemCount: number
  updateShape(count: number): void
}

const PLUS_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path d="M8 3v10M3 8h10" stroke="black" stroke-width="2" fill="none"/></svg>')
const MINUS_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path d="M3 8h10" stroke="black" stroke-width="2" fill="none"/></svg>')

function defineStatic(): void {
  define({
    type: ROOT_EXPR, message0: 'result %1', args0: [{ type: 'input_value', name: 'VALUE' }],
    style: 'root_blocks', tooltip: 'Plug one value block in here.',
  })
  define({
    type: ROOT_SCRIPT, message0: 'do %1', args0: [{ type: 'input_statement', name: 'DO' }],
    style: 'root_blocks', tooltip: 'Stack the steps in here.',
  })
  define({
    type: 'lit_number', message0: '%1', args0: [{ type: 'field_number', name: 'VALUE', value: 0, precision: 1 }],
    output: null, style: 'values_blocks', tooltip: 'A whole number.',
  })
  define({
    type: 'lit_bool', message0: '%1',
    args0: [{ type: 'field_dropdown', name: 'VALUE', options: [['true', 'true'], ['false', 'false']] }],
    output: null, style: 'values_blocks', tooltip: 'Yes or no.',
  })
  define({ type: 'lit_null', message0: 'nothing', output: null, style: 'values_blocks', tooltip: 'No value.' })
  define({
    type: 'lit_text', message0: '\u201c %1 \u201d', args0: [{ type: 'field_input', name: 'VALUE', text: '' }],
    output: null, style: 'values_blocks', tooltip: 'A piece of text.',
  })
  define({
    type: 'ref', message0: '%1', args0: [{ type: 'field_input', name: 'NAME', text: 'name' }],
    output: null, style: 'game_blocks', tooltip: 'A name from this game: a variable, zone, parameter or built-in value.',
  })
  define({
    type: 'get', message0: '%1 \u2019s %2',
    args0: [{ type: 'input_value', name: 'TARGET' }, { type: 'field_input', name: 'PROP', text: 'property' }],
    output: null, inputsInline: true, style: 'values_blocks', tooltip: 'A property of a player or piece.',
  })
  define({
    type: 'binary', message0: '%1 %2 %3',
    args0: [
      { type: 'input_value', name: 'LEFT' },
      { type: 'field_dropdown', name: 'OP', options: BINARY_OPERATORS.map(o => [OP_LABELS[o] ?? o, o]) },
      { type: 'input_value', name: 'RIGHT' },
    ],
    output: null, inputsInline: true, style: 'math_blocks', tooltip: 'Maths, comparison, and/or.',
  })
  define({
    type: 'unary', message0: '%1 %2',
    args0: [
      { type: 'field_dropdown', name: 'OP', options: UNARY_OPERATORS.map(o => [o === '!' ? 'not' : '\u2212', o]) },
      { type: 'input_value', name: 'OPERAND' },
    ],
    output: null, inputsInline: true, style: 'logic_blocks', tooltip: 'Not, or negative.',
  })
  define({
    type: 'cond', message0: 'if %1 then %2 else %3',
    args0: [
      { type: 'input_value', name: 'IF' }, { type: 'input_value', name: 'THEN' }, { type: 'input_value', name: 'ELSE' },
    ],
    output: null, inputsInline: true, style: 'logic_blocks', tooltip: 'Pick one of two values.',
  })
  Blockly.Blocks.list = {
    itemCount: 0,
    init(this: ListBlock) {
      this.setStyle('values_blocks')
      this.setOutput(true)
      this.setTooltip('A list of values.')
      this.setInputsInline(false)
      const head = this.appendDummyInput('HEAD').appendField('list')
      head.appendField(new Blockly.FieldImage(MINUS_ICON, 16, 16, 'Remove last item', () => {
        if (this.itemCount > 0) this.updateShape(this.itemCount - 1)
      }))
      head.appendField(new Blockly.FieldImage(PLUS_ICON, 16, 16, 'Add item', () => {
        this.updateShape(this.itemCount + 1)
      }))
      this.itemCount = 0
    },
    updateShape(this: ListBlock, count: number) {
      while (this.itemCount > count) this.removeInput(`ITEM${--this.itemCount}`)
      while (this.itemCount < count) { this.appendValueInput(`ITEM${this.itemCount}`); this.itemCount++ }
    },
    saveExtraState(this: ListBlock) { return { itemCount: this.itemCount } },
    loadExtraState(this: ListBlock, state: { itemCount?: number }) { this.updateShape(state.itemCount ?? 0) },
  }
  define({
    type: 'stmt_var', message0: 'set up %1 = %2',
    args0: [{ type: 'field_input', name: 'NAME', text: 'n' }, { type: 'input_value', name: 'VALUE' }],
    previousStatement: null, nextStatement: null, inputsInline: true, style: 'statements_blocks',
    tooltip: 'Make a temporary named value.',
  })
  define({
    type: 'stmt_assign', message0: 'change %1 to %2',
    args0: [{ type: 'input_value', name: 'TARGET' }, { type: 'input_value', name: 'VALUE' }],
    previousStatement: null, nextStatement: null, inputsInline: true, style: 'statements_blocks',
    tooltip: 'Change a variable or a player value.',
  })
  define({
    type: 'stmt_if', message0: 'if %1 then %2 else %3',
    args0: [
      { type: 'input_value', name: 'COND' }, { type: 'input_statement', name: 'THEN' }, { type: 'input_statement', name: 'ELSE' },
    ],
    previousStatement: null, nextStatement: null, style: 'statements_blocks', tooltip: 'Do steps only when something is true.',
  })
  define({
    type: 'stmt_foreach', message0: 'for each %1 in %2 do %3',
    args0: [
      { type: 'field_input', name: 'VAR', text: 'p' }, { type: 'input_value', name: 'IN' }, { type: 'input_statement', name: 'DO' },
    ],
    previousStatement: null, nextStatement: null, style: 'statements_blocks', tooltip: 'Repeat for every item in a list.',
  })
}

let staticDone = false

/** (Re)register every block type. Safe to call repeatedly with changing signatures. */
export function registerBlocks(sigs: Signatures, categories: Record<string, string>): void {
  if (!staticDone) { defineStatic(); staticDone = true }
  for (const [name, params] of Object.entries(sigs.functions)) {
    const { message, args } = paramMessage(params)
    define({
      type: `fn_${name}`, message0: `${name}${message}`, args0: args, output: null, inputsInline: true,
      style: categories[name] ?? 'game_blocks', tooltip: name,
    })
  }
  for (const [name, params] of Object.entries(sigs.commands)) {
    const { message, args } = paramMessage(params)
    define({
      type: `cmd_${name}`, message0: `${name}${message}`, args0: args, previousStatement: null, nextStatement: null,
      inputsInline: true, style: categories[`cmd:${name}`] ?? 'commands_blocks', tooltip: name,
    })
  }
}
