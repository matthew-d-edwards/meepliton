// What a move or rule says in one line. The Rules page and a thing's panel show the same sentence, made here.
import { useEffect, useState } from 'react'
import type { ActionDef, Expr, GameDefinition, RuleDef, Script, Stmt } from '../../../engine/types'
import { andList, keyOf, parseText } from './sentence/ast'
import { envForAction, envForRule, type Env } from './sentence/env'
import { choiceOf, eventPhrase, readEvent, ruleStem, ruleTitle } from './rules/events'
import { humanName } from './humanName'
import { HAND, pickWords, sayCondBrief, sayExpr, sayLead, sayLeads } from './sentence/words'

/** What a sentence calls each of the move's picks. */
const pickNames = (env: Env): string[] => env.params.filter(p => p.kind !== 'amounts').map(p => pickWords(p.label)).filter(n => !n.startsWith('the '))
const lower = (s: string): string => (s ? s[0].toLowerCase() + s.slice(1) : s)

/** The first step of a script in words, and how many steps there are. `null` while it is being read, or when it cannot be said. */
export interface Said { first: string | null; count: number; /** Up to three steps in a few words each, and how many more there are. */ leads: string[]; more: number }

export function useSaidScript(def: GameDefinition, script: Script | undefined, env: (d: GameDefinition) => Env): Said | null {
  const [said, setSaid] = useState<Said | null>(null)
  const key = typeof script === 'string' ? `t:${script}` : `j:${JSON.stringify(script ?? null)}`
  useEffect(() => {
    let live = true
    const done = (steps: Stmt[] | null): void => {
      if (!live) return
      const e = steps ? env(def) : null
      const l = steps && e ? sayLeads(steps, e) : { steps: [], more: 0 }
      const next: Said = steps === null ? { first: null, count: -1, leads: [], more: 0 } : { first: steps.length > 0 ? sayLead(steps, e as Env) : null, count: steps.length, leads: l.steps, more: l.more }
      setSaid(prev => (prev && prev.first === next.first && prev.count === next.count && prev.leads.join('|') === next.leads.join('|') ? prev : next))
    }
    if (script === undefined || script === '' || (Array.isArray(script) && script.length === 0)) done([])
    else if (Array.isArray(script)) done(script)
    else if (typeof script === 'string') void parseText(script, 'script').then(r => done(r.node === null ? null : (r.node as Stmt[])))
    else done(null)
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, def])
  return said
}

/** The condition in words ("it is your turn"), or null. */
function useSaidCond(def: GameDefinition, when: unknown, env: (d: GameDefinition) => Env): string | null {
  const [text, setText] = useState<string | null>(null)
  const key = typeof when === 'string' ? `t:${when}` : `j:${JSON.stringify(when ?? null)}`
  useEffect(() => {
    let live = true
    const done = (node: unknown): void => { if (live) setText(node === null || node === undefined || node === '' ? null : sayCondBrief(node as Parameters<typeof sayCondBrief>[0], env(def))) }
    if (when === undefined || when === '') done(null)
    else if (typeof when === 'string') void parseText(when, 'expr').then(r => done(r.node))
    else done(when)
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, def])
  return text
}

/** The conditions of rules, as trees (a condition written as text is read by the server). */
function useParsed(conds: unknown[]): (Expr | null | undefined)[] | null {
  const [nodes, setNodes] = useState<(Expr | null | undefined)[] | null>(null)
  const key = JSON.stringify(conds)
  useEffect(() => {
    let live = true
    void Promise.all(conds.map(c => (c === undefined || c === '' ? Promise.resolve(undefined) : typeof c === 'string' ? parseText(c, 'expr').then(r => r.node as Expr | null) : Promise.resolve(c as Expr)))).then(n => { if (live) setNodes(n) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return nodes
}

/**
 * A rule's title: its name, and when another rule starts from the same event and the name is just the event's words, the part of its
 * condition that tells them apart ("When a piece lands on Board, if the piece that moved is on row 1").
 */
export function useRuleTitle(def: GameDefinition, id: string): string {
  return titleWith(def, id, useParsed(titleConds(def, id)))
}

const phraseOf = (def: GameDefinition, r: RuleDef): string | null => { const e = readEvent(def, r); return e.id === 'other' ? null : eventPhrase(def, choiceOf(e)) }
const stemOf = (def: GameDefinition, id: string): string => { const r = (def.rules ?? []).find(x => x.id === id); return (r && ruleStem(def, r)?.stem) || humanName(id).replace(/ (copy|\d+)$/i, '') }

/** What tells a rule's title apart: its own condition when the title is "When it becomes true that", else its condition and those of rules with the same event. */
export function titleConds(def: GameDefinition, id: string): unknown[] {
  const rule = (def.rules ?? []).find(r => r.id === id)
  const phrase = rule ? phraseOf(def, rule) : null
  if (!rule || phrase === null || !ruleStem(def, rule)) return []
  const read = readEvent(def, rule)
  if (read.id === 'always') return [read.rest]
  const twins = (def.rules ?? []).filter(o => o.id !== id && phraseOf(def, o) === phrase)
  return twins.length > 0 ? [read.rest, ...twins.map(t => readEvent(def, t).rest)] : []
}

/** The title once those conditions are read. */
export function titleWith(def: GameDefinition, id: string, nodes: (Expr | null | undefined)[] | null): string {
  const rule = (def.rules ?? []).find(r => r.id === id)
  const base = ruleTitle(def, id)
  if (!rule || nodes === null || nodes.length === 0 || !nodes[0]) return base
  if (readEvent(def, rule).id === 'always') return `When ${sayCondBrief(nodes[0], envForRule(def, rule))}`
  const theirs = new Set(nodes.slice(1).flatMap(n => (n ? andList(n) : [])).map(keyOf))
  const part = andList(nodes[0]).find(n => !theirs.has(keyOf(n)))
  return part ? `${stemOf(def, id)}, if ${sayCondBrief(part, envForRule(def, rule))}` : base
}

/** "Move the chosen card to your hand, and 2 more steps" for a script. */
export function sayScript(said: Said | null): string {
  if (!said) return '\u2026'
  if (said.count < 0) return 'Shown as code.'
  if (said.count === 0 || said.first === null) return 'Does nothing yet.'
  if (said.leads.length < 2) return said.first
  return `${said.leads.join(' \u00B7 ')}${said.more > 0 ? ` \u00B7 ${said.more} more` : ''}`
}

/** A rule in words: a check that only refuses (a limit) says what it says, not "Does nothing yet". */
export function sayRule(r: RuleDef, said: Said | null): string {
  const empty = !said || said.count === 0 || said.first === null
  return empty && r.on === 'check' && r.deny ? `Says no: ${r.deny}` : sayScript(said)
}

/** An expression in plain words, once the server has read it; "worked out by hand" when words do not exist, null while reading. */
export function useSaidExpr(expr: Expr | undefined, env: Env): string | null {
  const [text, setText] = useState<string | null>(null)
  const key = typeof expr === 'string' ? `t:${expr}` : `j:${JSON.stringify(expr ?? null)}`
  useEffect(() => {
    let live = true
    const done = (node: Expr | null): void => { if (live) setText(node === null ? HAND : sayExpr(node, env)) }
    if (expr === undefined || expr === '') setText(null)
    else if (typeof expr === 'string') void parseText(expr, 'expr').then(r => done(r.node as Expr | null))
    else done(expr)
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return text
}

/** What follows a move's name in its one line: what it does, then what tells it from a move that does the same (its first pick's filter, its test). */
export const moveLine = (does: string, narrowed: string | null, only: string | null): string =>
  [does, narrowed ? `from ${narrowed}` : null, only].filter((x): x is string => !!x).join(' \u00B7 ')

/** A pick that narrows a list ("filter(me.hand, ...)") is what tells two moves with the same effect apart. */
const narrows = (from: unknown): boolean => JSON.stringify(from ?? null).includes('filter')

/**
 * What an action does, in a line: its first step, what its first pick is narrowed to, and when it is allowed. `line` is all of it
 * after the name, so two moves with the same effect read differently when their picks or tests differ.
 */
export function useActionSummary(def: GameDefinition, a: ActionDef): { does: string; only: string | null; names: string[]; line: string } {
  const env = (d: GameDefinition): Env => envForAction(d, a as { params?: { name: string; label?: string; kind?: string }[] })
  const said = useSaidScript(def, a.effect, env)
  const reqs = a.require ?? []
  const first = useSaidCond(def, reqs[0]?.when, env)
  const names = pickNames(env(def))
  const p0 = a.params?.[0]
  const narrowed = useSaidExpr(p0 && narrows(p0.from) ? p0.from : undefined, env(def))
  const only = reqs.length === 0 ? null : first ? `Only if ${names.some(n => first.startsWith(n)) ? first : lower(first)}${reqs.length > 1 ? `, and ${reqs.length - 1} more` : ''}` : `${reqs.length} condition${reqs.length === 1 ? '' : 's'}`
  const does = sayScript(said)
  return { does, only, names, line: moveLine(does, narrowed, only) }
}

/** One stage line: "When the stage starts: ..." in words, or null when nothing happens. */
export function useStageLine(def: GameDefinition, script: Script | undefined, env: (d: GameDefinition) => Env): string | null {
  const said = useSaidScript(def, script, env)
  if (!said || said.count === 0) return null
  return sayScript(said)
}
