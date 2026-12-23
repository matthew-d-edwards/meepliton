// "Can this game get stuck?": a small simulation after a change settles, and a way to find one stuck game to look at.
import { useEffect, useRef, useState } from 'react'
import type { GameDefinition, SimulationReport } from '../../../engine/types'
import { PreviewResponse, Variant, fetchPreview, variantBody } from './previewApi'
import { hasEnd, plainRuntime, problemsOf } from './problemWords'
import { isSetupFault } from './setupFault'
import { fetchSimulate } from './simulateApi'
import type { PlayedMove } from './useTry'
import { namesIn } from './blocks/movesOf'
import { ruleTitle } from './rules/events'

export const CHECK_GAMES = 30
const SETTLE_MS = 2500

export interface CheckRun { players: number; report: SimulationReport; why?: Refused[] }
/** A move the stuck position refuses, in the words "Why can't I...?" uses. `never`: it was refused before anybody had moved. */
export interface Refused { move: string; label: string; reason: string; never: boolean }
export interface StuckCheck {
  state: 'idle' | 'waiting' | 'running' | 'done' | 'skipped' | 'unavailable'
  runs: CheckRun[]
}

export interface CheckEntry {
  id: string
  kind: 'stuck' | 'limit' | 'rule'
  text: string
  /** Seat count to replay with when the entry is about stuck games. */
  players: number
  /** The rule a failure most likely came from, so the entry can say which and open it. */
  rule?: { id: string; title: string }
}

/** "Cannot read 'Hand' of nothing": the rule (or move) that reads that name, the first one when several do. */
export function culprit(def: GameDefinition | null | undefined, message: string): { id: string; title: string; name: string } | null {
  const name = /Cannot read '([^']+)'/.exec(message)?.[1]
  if (!def || !name) return null
  const low = name.toLowerCase()
  const reads = (v: unknown): boolean => [...namesIn(v)].some(n => n.toLowerCase() === low)
  const rule = (def.rules ?? []).find(r => reads([r.if, r.do]))
  if (rule) return { id: rule.id, title: ruleTitle(def, rule.id), name }
  const action = def.actions.find(a => reads([a.require, a.effect]))
  return action ? { id: action.id, title: action.label || action.id, name } : null
}

/** The plain-words entries for the Problems area. An empty list means every test game finished or ended normally. */
export function checkEntries(check: StuckCheck, def?: GameDefinition | null): CheckEntry[] {
  const out: CheckEntry[] = []
  const several = new Set(check.runs.map(r => r.players)).size > 1
  for (const { players, report, why } of check.runs) {
    const who = several ? ` with ${players} players` : ''
    const messages = report.ruleErrors ?? []
    const ranOnly = messages.length > 0 && messages.every(m => /did not finish within/i.test(m))
    const stuck = ranOnly ? 0 : report.deadEnds
    const limit = report.limitHits + (ranOnly ? report.deadEnds : 0)
    // A game with no way to end is stuck at the end of every game: "No way to win yet" is listed, with its fix, and says it.
    if (stuck > 0 && !(def && !hasEnd(def))) {
      const no = why?.[0]
      const said = no ? ` ${no.label} is ${no.never ? 'never' : 'not'} allowed: ${no.reason}` : ''
      out.push({ id: `stuck-${players}`, kind: 'stuck', players, text: `${stuck} of ${report.games} test games${who} got stuck \u2014 nobody could move.${said}`, ...(no ? { rule: { id: no.move, title: no.label } } : {}) })
    }
    // Games that never finish usually have a known gap (no way to win, a turn that never passes): that gap is already listed, with its fix, so the limit is not listed again.
    const known = def ? problemsOf(def, []).length > 0 : false
    if (limit > 0 && !known) out.push({ id: `limit-${players}`, kind: 'limit', players, text: `${limit} of ${report.games} test games${who} hit a limit and never finished. They may go on for ever.` })
    const seen = new Set<string>()
    for (const m of messages) {
      if (/^dead end/i.test(m) || /did not finish within/i.test(m) || seen.has(m)) continue
      seen.add(m)
      // A start that cannot run is told once, as a Game start line with Show (setupFault.ts); here it is only a count of seats.
      const c = isSetupFault(m) ? null : culprit(def, m)
      const base = isSetupFault(m) ? `Game start does not run${who}` : `A rule failed${who}: ${plainRuntime(def ?? null, m)}`
      out.push({ id: `rule-${players}-${out.length}`, kind: 'rule', players, text: c ? `${base}. Likely in \u201C${c.title}\u201D, the step that reads ${c.name}.` : base, ...(c ? { rule: { id: c.id, title: c.title } } : {}) })
    }
  }
  return out
}

/** Runs the check once the game has stopped changing, never on every keystroke, and drops an answer that is out of date. */
export function useStuckCheck(def: GameDefinition | null, variant: Variant, enabled: boolean): StuckCheck {
  const [check, setCheck] = useState<StuckCheck>({ state: 'idle', runs: [] })
  const json = def ? JSON.stringify(def) : ''
  const vjson = JSON.stringify(variant)
  const ctrl = useRef<AbortController | null>(null)

  useEffect(() => {
    ctrl.current?.abort()
    if (!def || !enabled) { setCheck({ state: 'idle', runs: [] }); return undefined }
    setCheck({ state: 'waiting', runs: [] })
    const c = new AbortController()
    ctrl.current = c
    const handle = window.setTimeout(async () => {
      try {
        setCheck({ state: 'running', runs: [] })
        const counts = [...new Set([def.meta.minPlayers, def.meta.maxPlayers])].filter(n => n >= 1)
        const runs: CheckRun[] = []
        for (const n of counts) {
          const out = await fetchSimulate(def, n, CHECK_GAMES, variant, c.signal)
          if (!out.ok) {
            // A game with problems cannot be simulated yet: say nothing here, the problems list already has the reasons.
            setCheck({ state: out.status === 400 ? 'skipped' : 'unavailable', runs: [] })
            return
          }
          runs.push({ players: n, report: out.report, ...(out.report.deadEnds > 0 ? { why: await whyStuck(def, n, variant, c.signal) } : {}) })
        }
        setCheck({ state: 'done', runs })
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setCheck({ state: 'unavailable', runs: [] })
      }
    }, SETTLE_MS)
    return () => { window.clearTimeout(handle); c.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [json, vjson, enabled])

  return check
}

// ── Show me one, and Play it out ─────────────────────────────────────────────
// The simulator only reports counts, so there is nothing to replay from its answer. Instead this plays random legal moves
// through the same preview the table uses: with different shuffles until the table has nobody who can move (stuck), or from
// where the table is now until somebody wins (play it out).

export interface StuckGame { seed: number; players: number; moves: PlayedMove[] }

const MAX_SHUFFLES = 10
const MAX_MOVES = 160
const MAX_REQUESTS = 600
/** Play it out stops here: the preview replays every move on each request, and takes at most 500. */
const MAX_PLAY_OUT = 400

interface Step { seat: number; type: string; params: Record<string, unknown> }

/** A random legal move, or 'stuck' when nobody can move at all, or null when it is nobody's turn to pick one. A move that picks a thing (a card, a space) counts three times, so a bare move such as Draw cannot crowd out play. */
export function randomMove(r: PreviewResponse, favourPicks: boolean): Step | 'stuck' | null {
  const options: Step[] = []
  let anyLegal = false
  for (const s of Object.keys(r.views).map(Number).sort((a, b) => a - b)) {
    const v = r.views[String(s)]
    if (v.legalActions.length > 0) anyLegal = true
    if (!v.activePlayerIds.includes(`seat-${s}`)) continue
    for (const a of v.legalActions) {
      if (a.inputs && a.inputs.length > 0) continue
      const step = { seat: s, type: a.type, params: a.params as Record<string, unknown> }
      const copies = favourPicks && Object.keys(step.params).length > 0 ? 3 : 1
      for (let i = 0; i < copies; i++) options.push(step)
    }
  }
  if (!anyLegal) return 'stuck'
  return options.length === 0 ? null : options[Math.floor(Math.random() * options.length)]
}

const asMove = (p: Step): PlayedMove => ({ seat: p.seat, action: { type: p.type, ...(Object.keys(p.params).length > 0 ? { params: p.params } : {}) } })

export async function findStuckGame(
  def: GameDefinition, players: number, variant: Variant, signal: AbortSignal, onProgress?: (shuffle: number) => void,
): Promise<StuckGame | null> {
  let requests = 0
  for (let seed = 1; seed <= MAX_SHUFFLES; seed++) {
    onProgress?.(seed)
    const moves: PlayedMove[] = []
    for (let step = 0; step < MAX_MOVES; step++) {
      if (requests++ > MAX_REQUESTS) return null
      const out = await fetchPreview({ content: def, seed, players, actions: moves, ...variantBody(variant) }, signal)
      if (!out.ok) return null
      if (out.response.rejection || out.response.over) break
      const pick = randomMove(out.response, false)
      if (pick === 'stuck') return { seed, players, moves }
      if (pick === null) break
      moves.push(asMove(pick))
    }
  }
  return null
}

/** What the stuck position refuses the player whose turn it is: the start when nobody can move there, else one stuck game found by play. */
export async function whyStuck(def: GameDefinition, players: number, variant: Variant, signal: AbortSignal): Promise<Refused[]> {
  const at = (seed: number, actions: PlayedMove[]) => fetchPreview({ content: def, seed, players, actions, ...variantBody(variant) }, signal)
  let out = await at(1, [])
  const never = out.ok && randomMove(out.response, false) === 'stuck'
  if (!never) {
    const found = await findStuckGame(def, players, variant, signal)
    if (!found) return []
    out = await at(found.seed, found.moves)
  }
  if (!out.ok) return []
  const mine = Object.entries(out.response.views).find(([s, v]) => v.activePlayerIds.includes(`seat-${s}`))?.[0] ?? '0'
  return (out.response.explain ?? []).filter(e => !e.available && String(e.seat) === mine).map(e => ({ move: e.action, label: e.label, reason: e.reason ?? e.text, never }))
}

/** Plays random legal moves from where the game is, to the end. `over` is false when it stopped short (stuck, refused, or too long). */
export async function playItOut(
  def: GameDefinition, seed: number, players: number, from: PlayedMove[], variant: Variant, signal: AbortSignal,
): Promise<{ moves: PlayedMove[]; over: boolean }> {
  const moves = [...from]
  while (moves.length < MAX_PLAY_OUT) {
    const out = await fetchPreview({ content: def, seed, players, actions: moves, ...variantBody(variant) }, signal)
    if (!out.ok || out.response.rejection) return { moves, over: false }
    if (out.response.over) return { moves, over: true }
    const pick = randomMove(out.response, true)
    if (pick === null || pick === 'stuck') return { moves, over: false }
    moves.push(asMove(pick))
  }
  return { moves, over: false }
}
