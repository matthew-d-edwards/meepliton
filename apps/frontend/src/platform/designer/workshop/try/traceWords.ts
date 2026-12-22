// The preview trace for one move, in plain words for the Try-it "What happened" list. No ids, no JSON paths: a rule is named by
// its words, a stage by its label. The server's sentence is only read for the parts that exist nowhere else (who acted, who won).
import { PHASE_EVENT_WORDS } from '../../../../engine/phaseRules'
import type { GameDefinition } from '../../../../engine/types'
import type { TraceEntry } from '../previewApi'
import { ruleStem, ruleTitle } from '../rules/events'
import { spaced } from '../sentence/words'

export type LineKind = 'move' | 'rule' | 'step' | 'ask' | 'end' | 'refused' | 'note'

/** One line of the list. `path` / `ruleId` are what "open this" needs; a line with neither is not clickable. */
export interface WordLine {
  kind: LineKind
  text: string
  path: string | null
  ruleId: string | null
}

/** The first part of "Player 1's 'Play' was ...": whoever acted. */
const who = (text: string): string => /^(.+?)(?:'s | answered| ended| locked| checked)/.exec(text)?.[1] ?? 'A player'
const quoted = (text: string): string | null => /(?:^|\s)'([^']+)'/.exec(text)?.[1] ?? null

// Paths such as `actions[3]` index the game as the engine sees it (a game that extends another has more actions than the editor
// holds), so a name never comes from the index: the server's own sentence quotes the label, and a rule carries its id.

/** Name of a rule: its words, never its id as written. */
export function ruleName(def: GameDefinition, id: string | null): string {
  const r = id ? def.rules?.find(x => x.id === id) : undefined
  return r && ruleStem(def, r) ? ruleTitle(def, r.id) : spaced(r?.id ?? id ?? 'rule')
}

const actionName = (text: string): string => quoted(text) ?? 'a move'
const stageName = (text: string): string => /(?:phase|to) '([^']+)'/i.exec(text)?.[1] ?? 'the next step'

/** The lines of one move, in order. The "ran its effect" lines fold into the move itself. */
export function traceWords(def: GameDefinition, entries: TraceEntry[]): WordLine[] {
  const out: WordLine[] = []
  const ends = entries.some(x => x.kind === 'endTurn')
  for (const e of entries) {
    const line = (kind: LineKind, text: string, path: string | null = e.path, ruleId: string | null = e.ruleId): void => { out.push({ kind, text, path, ruleId }) }
    // Opening a move: by its id when the editor has it (the jump accepts an action id), never by a path that may index the base game.
    const move = (kind: LineKind, text: string): void => {
      const a = def.actions.find(x => x.label === actionName(e.text))
      if (a) line(kind, text, null, a.id)
      else line(kind, text, def.extends ? null : e.path, null)
    }
    // A rule is opened by its id; a stage by its path, which is only trusted when the game has no base game.
    const rule = (): void => { line('rule', `Rule: ${ruleName(def, e.ruleId)}`, null, e.ruleId && def.rules?.some(r => r.id === e.ruleId) ? e.ruleId : null) }
    // A rule written on a stage (35.3) is named by the stage and what happens to it: "Deal: starts".
    const stageRule = (): boolean => {
      for (const p of def.phases) {
        const r = (p.rules ?? []).find(x => (x.id ?? `${p.id}.${x.on}`) === e.ruleId)
        if (r) { line('rule', `${p.label || spaced(p.id)}: ${PHASE_EVENT_WORDS[r.on].toLowerCase().replace(/^the stage /, '')}`, def.extends ? null : e.path, null); return true }
      }
      return false
    }
    const stage = (): void => { line('step', `Now: ${stageName(e.text)}`, def.extends ? null : e.path, null) }
    switch (`${e.step}/${e.kind}`) {
      case 'check/accepted': move('move', `${who(e.text)}: ${actionName(e.text)}`); break
      case 'do/effect': break
      case 'do/submission': move('move', `${who(e.text)} chose ${actionName(e.text)}`); break
      case 'check/refused':
      case 'check/require':
      case 'check/denied': line('refused', `Not allowed: ${e.text.replace(/^Refused:\s*/, '')}`); break
      case 'advance/rule':
      case 'do/rule': if (!stageRule()) rule(); break
      case 'react/rule':
      case 'settle/rule': rule(); break
      case 'advance/goto': stage(); break
      case 'advance/enter': stage(); break
      case 'advance/leave': line('step', 'Back to the step before'); break
      case 'do/hold': line('ask', `${who(e.text)} is asked to confirm`); break
      case 'check/answer': if (!ends) line('ask', `${who(e.text)} answered`); break
      case 'do/resume': line('ask', 'The move went ahead'); break
      case 'do/cancel': line('ask', 'The move was dropped'); break
      case 'do/empty': break
      case 'do/endTurn': line('step', `${who(e.text)} ended the turn`); break
      case 'finish/hold': line('ask', `${who(e.text)} can end the turn`); break
      case 'do/timeout': line('note', 'Time ran out'); break
      case 'do/skipped': line('note', 'A move was skipped'); break
      case 'do/resolve': line('note', 'Choices were played out'); break
      case 'do/timer': line('note', 'A clock ran out'); break
      case 'check/tick': line('note', 'A clock ran out'); break
      case 'finish/clock': break
      case 'finish/gameOver': {
        const w = /Winners?:\s*(.+?)\.?$/.exec(e.text)?.[1]
        line('end', w ? `Game over. Won by ${w}` : /draw/.test(e.text) ? 'Game over. A draw' : 'Game over')
        break
      }
      case 'finish/error': line('refused', 'A rule went wrong'); break
      default: break
    }
  }
  return out
}
