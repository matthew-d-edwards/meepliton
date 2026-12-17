// Questions the game can ask (format reference, 20.5 and 20.6), in the words the builder uses.
import type { ActionDef, Expr, GameDefinition, PromptChoiceDef, PromptDef, RuleDef, Script, Stmt } from '../../../engine/types'
import { uniqueId } from '../fields'
import { textExpr } from './sentence/plainText'
import type { CmdResult } from './commands'

export type PromptKind = 'choices' | 'yesno' | 'pick' | 'order' | 'number' | 'text'

export const KIND_OPTIONS: { value: PromptKind; label: string; hint: string }[] = [
  { value: 'choices', label: 'Pick from choices', hint: 'Buttons the player presses, each with its own wording.' },
  { value: 'yesno', label: 'Yes or no', hint: 'Two buttons, Yes and No.' },
  { value: 'pick', label: 'Pick a piece', hint: 'The player chooses one or more real pieces from a place.' },
  { value: 'number', label: 'A number', hint: 'The player types a whole number between a smallest and a largest.' },
  { value: 'text', label: 'Some text', hint: 'The player types a short word or line.' },
]

const isYesNo = (cs: PromptChoiceDef[] | undefined): boolean => !!cs && cs.length === 2 && cs[0].id === 'yes' && cs[1].id === 'no'

export function kindOfPrompt(p: PromptDef): PromptKind {
  if (p.pick) return 'pick'
  if (p.order) return 'order'
  if (p.number) return 'number'
  if (p.entry) return 'text'
  return isYesNo(p.choices) ? 'yesno' : 'choices'
}

export const YES_NO: PromptChoiceDef[] = [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }]

const INPUT_KEYS = ['choices', 'pick', 'order', 'number', 'entry', 'do'] as const

/** Switch what the player answers with. What belonged to the old kind goes; the wording, timing and the rest stay. */
export function changePromptKind(p: PromptDef, kind: PromptKind): PromptDef {
  const cur = kindOfPrompt(p)
  if (cur === kind) return p
  if ((cur === 'choices' || cur === 'yesno') && (kind === 'choices' || kind === 'yesno')) {
    return { ...p, choices: kind === 'yesno' ? YES_NO.map(c => ({ ...c })) : (p.choices && !isYesNo(p.choices) ? p.choices : TWO_CHOICES()) }
  }
  const n: PromptDef = { ...p }
  for (const k of INPUT_KEYS) delete n[k]
  if (typeof n.onTimeout === 'string' && (p.choices ?? []).some(c => c.id === n.onTimeout)) delete n.onTimeout
  if (kind === 'choices') n.choices = TWO_CHOICES()
  else if (kind === 'yesno') n.choices = YES_NO.map(c => ({ ...c }))
  else {
    if (kind === 'pick') n.pick = { from: '', count: 1 }
    else if (kind === 'order') n.order = { from: '' }
    else if (kind === 'number') n.number = { min: '1', max: '10' }
    else n.entry = { maxLength: 40 }
    n.do = ''
  }
  return n
}

const TWO_CHOICES = (): PromptChoiceDef[] => [{ id: 'first', label: 'First choice' }, { id: 'second', label: 'Second choice' }]

export function newPrompt(def: GameDefinition, kind: PromptKind): PromptDef {
  const id = uniqueId(kind === 'yesno' ? 'sure' : 'question', (def.prompts ?? []).map(p => p.id))
  const base: PromptDef = { id, text: textExpr(kind === 'yesno' ? 'Are you sure?' : 'What do you choose?'), choices: kind === 'yesno' ? YES_NO.map(c => ({ ...c })) : TWO_CHOICES() }
  return kind === 'choices' || kind === 'yesno' ? base : changePromptKind(base, kind)
}

export function addPrompt(def: GameDefinition, kind: PromptKind): CmdResult {
  const p = newPrompt(def, kind)
  const list = def.prompts ?? []
  return { def: { ...def, prompts: [...list, p] }, select: { kind: 'prompt', id: p.id }, focus: `prompts[${list.length}].text`, message: `Added a question, ${p.id}. Write what it asks and what each answer does.` }
}

export const PROMPT_KIND_ENTRIES = KIND_OPTIONS

/** An id for a choice from its words: letters and digits, never taken twice. */
export function choiceIdFrom(label: string, taken: string[]): string {
  const words = label.replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
  const camel = words.map((w, i) => (i === 0 ? w[0].toLowerCase() + w.slice(1) : w[0].toUpperCase() + w.slice(1))).join('')
  const base = /^[a-z]/.test(camel) ? camel : camel ? `c${camel}` : 'choice'
  return uniqueId(base, taken)
}

export const scriptIsEmpty = (s: Script | undefined): boolean => s === undefined || s === '' || (Array.isArray(s) && s.length === 0)
export type { Expr }

// ── "Ask a question" from a menu ─────────────────────────────────────────────

const argsFor = (p: PromptDef | undefined): string => (p?.params ?? []).map(() => '0').join(', ')

function appendStep(s: Script | undefined, line: string, stmt: Stmt, first: boolean): Script {
  if (typeof s === 'string' || s === undefined) {
    const t = (s ?? '').trim()
    return t === '' ? line : first ? `${line}\n${t}` : `${t}\n${line}`
  }
  return first ? [stmt, ...s] : [...s, stmt]
}

/** An action asks the player something first (the move waits for the answer) or when it is done. */
export function askFromAction(def: GameDefinition, actionId: string, promptId: string, first: boolean): CmdResult | null {
  const i = def.actions.findIndex(a => a.id === actionId)
  const q = (def.prompts ?? []).find(p => p.id === promptId)
  if (i < 0 || !q) return null
  const a = def.actions[i]
  const vals = (q.params ?? []).map(() => 0 as Expr)
  const line = first ? `hold("${promptId}"${argsFor(q) ? `, ${argsFor(q)}` : ''});` : `prompt(me, "${promptId}"${argsFor(q) ? `, ${argsFor(q)}` : ''});`
  const stmt: Stmt = first ? { op: 'do', fn: 'hold', args: [{ op: 'lit', value: promptId }, ...vals] } : { op: 'do', fn: 'prompt', args: [{ op: 'ref', name: 'me' }, { op: 'lit', value: promptId }, ...vals] }
  const n: ActionDef = { ...a, effect: appendStep(a.effect, line, stmt, first) }
  return { def: { ...def, actions: def.actions.map((x, j) => (j === i ? n : x)) }, select: { kind: 'action', id: actionId }, focus: `actions[${i}].effect`, message: first ? `${a.label || actionId} now asks the question first and waits for the answer.` : `${a.label || actionId} now asks the question when it is done.` }
}

export function askFromRule(def: GameDefinition, ruleId: string, promptId: string): CmdResult | null {
  const rules = def.rules ?? []
  const i = rules.findIndex(r => r.id === ruleId)
  const q = (def.prompts ?? []).find(p => p.id === promptId)
  if (i < 0 || !q) return null
  const vals = (q.params ?? []).map(() => 0 as Expr)
  const stmt: Stmt = { op: 'do', fn: 'prompt', args: [{ op: 'ref', name: 'current' }, { op: 'lit', value: promptId }, ...vals] }
  const r = rules[i]
  const n: RuleDef = { ...r, do: appendStep(r.do, `prompt(current, "${promptId}"${argsFor(q) ? `, ${argsFor(q)}` : ''});`, stmt, false) }
  return { def: { ...def, rules: rules.map((x, j) => (j === i ? n : x)) }, select: { kind: 'rule', id: ruleId }, focus: `rules[${i}].do`, message: `${ruleId} now asks the current player the question.` }
}
