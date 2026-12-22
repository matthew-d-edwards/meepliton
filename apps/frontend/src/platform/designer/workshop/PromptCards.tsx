// A question the game can ask (section 20.5), edited as plain sentences: its wording, who waits, what the player answers with,
// the choices and what each does. Anything these cards cannot say is kept and shown as text beside them.
import { useEffect, useMemo, useState } from 'react'
import type { Expr, GameDefinition, PromptChoiceDef, PromptDef } from '../../../engine/types'
import { CheckField, NumberField, SelectField, TextField, uniqueId } from '../fields'
import { InfoButton } from '../ui'
import { ExprSlot } from '../slots/RuleSlot'
import { WhenControl } from '../slots/WhenControl'
import { useWorkshop } from './ctx'
import { Pick, Seg, Switch } from './drawer/controls'
import { Fold } from './drawer/Fold'
import { FineScope, FineTune } from './sentence/FineTune'
import { formatNode, parseText } from './sentence/ast'
import { ScriptCard } from './sentence/Cards'
import { baseEnv } from './sentence/env'
import type { Env } from './sentence/env'
import { MessageEditor, readMessage, writeMessage } from './sentence/LogMessage'
import { plainWords, textExpr } from './sentence/plainText'
import { DraftInput } from './sentence/Slots'
import { sayExpr } from './sentence/words'
import * as P from './promptModel'
import './PromptCards.css'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

/** The names a question's own steps can use: what it was told, and what the player answered. */
export function envForPrompt(def: GameDefinition, p: PromptDef): Env {
  const told = (p.params ?? []).map(n => ({ name: n, label: n }))
  const answer = p.pick || p.order ? [{ name: 'picked', label: 'answer' }] : p.number ? [{ name: 'picked', label: 'answer', numeric: true }] : p.entry ? [{ name: 'picked', label: 'answer' }] : []
  return baseEnv(def, { params: [...told, ...answer], inPrompt: true })
}

/** A place or a list written as text, offered as a list of places; anything else is shown as a rule. */
function placeOptions(def: GameDefinition): { value: string; label: string }[] {
  return def.zones.filter(z => z.id).map(z => (z.scope === 'player' ? { value: `me.${z.id}`, label: `Your ${z.label || z.id}` } : { value: z.id, label: z.label || z.id }))
}

function TextPicker({ path, label, hint, value, options, none, params, onChange }: {
  path: string; label: string; hint?: string; value: Expr | undefined; options: { value: string; label: string }[]; none: string; params: string[]; onChange: (v: Expr | undefined) => void
}) {
  const v = typeof value === 'string' ? value : value === undefined ? '' : null
  if (v === null || (v !== '' && !options.some(o => o.value === v))) {
    return (
      <>
        <ExprSlot path={path} label={`${label} (worked out by a rule)`} optional value={value} params={params} hint={hint} onChange={onChange} />
        <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onChange(undefined)}>Choose from a list instead</button>
      </>
    )
  }
  return (
    <SelectField path={path} label={label} hint={hint} value={v} options={[{ value: '', label: none }, ...options]} onChange={x => onChange(x === '' ? undefined : x)} />
  )
}

/** A whole number, written the way it was (text or number). A calculation is shown as a rule. */
function CountField({ path, label, hint, value, as, params, optional, min, max, onChange }: {
  path: string; label: string; hint?: string; value: Expr | undefined; as: 'text' | 'number'; params: string[]; optional?: boolean; min?: number; max?: number; onChange: (v: Expr | undefined) => void
}) {
  const asNumber = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : undefined
  if (value !== undefined && asNumber === undefined) return <ExprSlot path={path} label={`${label} (worked out by a rule)`} optional={optional} value={value} params={params} hint={hint} onChange={onChange} />
  return (
    <>
      <NumberField path={path} label={label} hint={hint} min={min} max={max} value={asNumber ?? min ?? 1} onChange={n => onChange(as === 'text' ? String(n) : n)} />
      {optional && value !== undefined && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onChange(undefined)}>Leave this out</button>}
    </>
  )
}

function NamesEditor({ path, names, onChange, readOnly }: { path: string; names: string[]; onChange: (n: string[]) => void; readOnly: boolean }) {
  return (
    <div className="dz-field" id={`dz-f-${path.replace(/[^A-Za-z0-9]+/g, '-')}`}>
      <span className="dz-label-row"><span className="dz-label">Names passed in</span><InfoButton label="About names passed in" text={'For example the card or the amount in question. The \u201CAsk a question\u201D step gives each one a value, and the wording and answers can use them.'} /></span>
      <ul className="dz-sublist">
        {names.map((n, k) => (
          <li key={k} className="dz-subitem dz-grid-2">
            <TextField path={`${path}[${k}]`} slug label={`Name ${k + 1}`} value={n} onChange={v => onChange(names.map((x, j) => (j === k ? v : x)))} />
            {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onChange(names.filter((_, j) => j !== k))}>Remove<span className="sr-only"> {n}</span></button>}
          </li>
        ))}
      </ul>
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onChange([...names, uniqueId('thing', names)])}>Add something it is told about</button>}
    </div>
  )
}

type Who = P.Who

/** The question's wording: words you type, and values that fill in (the player's name, what it was told) as chips. */
function QuestionText({ path, text, env, ro, onChange }: { path: string; text: Expr; env: Env; ro: boolean; onChange: (t: Expr) => void }) {
  const words = plainWords(text)
  const [parsed, setParsed] = useState<{ key: string; node: Expr | null } | null>(null)
  const key = typeof text === 'string' ? text : JSON.stringify(text)
  useEffect(() => {
    if (words !== null || typeof text !== 'string') return
    let live = true
    void parseText(text, 'expr').then(r => { if (live) setParsed({ key, node: Array.isArray(r.node) ? null : r.node }) })
    return () => { live = false }
  }, [key, words, text])
  const write = (node: Expr): void => { void formatNode(node, 'expr').then(t => onChange(t)) }
  const chips: { label: string; node: Expr }[] = [
    { label: 'their name', node: { op: 'get', target: { op: 'ref', name: 'me' }, prop: 'name' } },
    ...env.params.filter(x => !x.numeric).map(x => ({ label: x.label, node: { op: 'ref', name: x.name } as Expr })),
    ...env.params.filter(x => x.numeric).map(x => ({ label: x.label, node: { op: 'ref', name: x.name } as Expr })),
  ]
  const add = (node: Expr, base: string): void => write(writeMessage([{ kind: 'text', value: base === '' ? '' : `${base} ` }, { kind: 'value', node }]))
  if (words !== null) {
    return (
      <div className="dz-qu-text" id={`dz-f-${path.replace(/[^A-Za-z0-9]+/g, '-')}`}>
        <DraftInput label="The question" value={words} disabled={ro} className="dz-qu-input" onCommit={v => onChange(textExpr(v))} />
        {!ro && chips.length > 0 && (
          <div className="dz-qu-chips" role="group" aria-label="Add a value">
            {chips.map(c => <button key={c.label} type="button" className="dz-qu-chip" onClick={() => add(c.node, words)}><span aria-hidden="true">+{'\u00A0'}</span>{c.label}</button>)}
          </div>
        )}
      </div>
    )
  }
  const node = parsed && parsed.key === key ? parsed.node : null
  const parts = node === null ? null : readMessage(node)
  if (node !== null && parts !== null) return <div className="dz-qu-text"><MessageEditor node={node} env={env} ro={ro} onChange={write} /></div>
  return <ExprSlot path={path} label="The question (worked out by a rule)" value={text} params={env.params.map(x => x.name)} onChange={v => onChange(v ?? textExpr(''))} />
}

// Who the game asks -----------------------------------------------------------

const MORE_NONE = ''

/** Chips for who is asked, and a list for the less common ones. A way of asking written by hand shows as words and stays until changed. */
function WhoChips({ ctx, who, custom, onPick, ro, label = 'Asks' }: { ctx: P.WhoCtx; who: Who; custom: string; onPick: (w: Who) => void; ro: boolean; label?: string }) {
  const main = P.whoOptions(ctx)
  const more = P.moreWhoOptions(ctx)
  const moreKey = who.id === 'seat' ? `seat:${who.arg}` : who.id === 'current' || who.id === 'team' ? who.id : who.id === 'custom' ? 'custom' : MORE_NONE
  return (
    <div className="dz-qu-who">
      <Seg label={label} value={who.id} disabled={ro} options={main.map(o => ({ value: o.id, label: o.label }))}
        onChange={id => onPick(id === 'chosen' ? { id, arg: ctx.chosen[0] } : { id })} />
      <div className="dz-qu-whoextra">
        {who.id === 'chosen' && ctx.chosen.length > 1 && (
          <Pick label="Which player" value={String(who.arg)} disabled={ro} options={ctx.chosen.map(n => ({ value: n, label: n }))} onChange={n => onPick({ id: 'chosen', arg: n })} />
        )}
        {(more.length > 0 || who.id === 'custom') && (
          <select className="dz-qu-select" aria-label="Someone else" value={moreKey} disabled={ro}
            onChange={e => { const v = e.target.value; if (v === 'custom' || v === MORE_NONE) return; onPick(v.startsWith('seat:') ? { id: 'seat', arg: Number(v.slice(5)) } : { id: v as P.WhoId }) }}>
            <option value={MORE_NONE} disabled>Someone else{'\u2026'}</option>
            {who.id === 'custom' && <option value="custom" disabled>{custom}</option>}
            {more.map(o => <option key={o.id === 'seat' ? `seat:${o.arg}` : o.id} value={o.id === 'seat' ? `seat:${o.arg}` : o.id}>{o.label}</option>)}
          </select>
        )}
      </div>
    </div>
  )
}

/** One compact list of every choice, for a question that is asked from several places. */
function WhoSelect({ ctx, who, custom, label, onPick, ro }: { ctx: P.WhoCtx; who: Who; custom: string; label: string; onPick: (w: Who) => void; ro: boolean }) {
  const key = (w: Who): string => (w.id === 'seat' ? `seat:${w.arg}` : w.id === 'chosen' ? `chosen:${w.arg ?? ''}` : w.id)
  const opts: { value: string; label: string; who: Who }[] = [
    ...P.whoOptions(ctx).flatMap(o => (o.id === 'chosen' ? ctx.chosen.map(n => ({ value: `chosen:${n}`, label: ctx.chosen.length > 1 ? `Chosen: ${n}` : o.label, who: { id: 'chosen', arg: n } as Who })) : [{ value: o.id, label: o.label, who: { id: o.id } as Who }])),
    ...P.moreWhoOptions(ctx).map(o => ({ value: o.id === 'seat' ? `seat:${o.arg}` : o.id, label: o.label, who: (o.id === 'seat' ? { id: 'seat', arg: o.arg } : { id: o.id }) as Who })),
  ]
  return (
    <select className="dz-qu-select" aria-label={label} value={who.id === 'custom' ? 'custom' : key(who)} disabled={ro}
      onChange={e => { const o = opts.find(x => x.value === e.target.value); if (o) onPick(o.who) }}>
      {who.id === 'custom' && <option value="custom" disabled>{custom}</option>}
      {opts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
}

// Where it is asked from -------------------------------------------------------

function useSites(def: GameDefinition, promptId: string): { sites: P.Site[] | null } {
  const key = useMemo(() => JSON.stringify(P.slotsAsking(def, promptId).map(s => [s.path, P.getAt(def, s.path)])), [def, promptId])
  const [state, setState] = useState<{ key: string; sites: P.Site[] } | null>(null)
  useEffect(() => {
    let live = true
    void P.readSites(def, promptId).then(sites => { if (live) setState({ key, sites }) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, promptId])
  return { sites: state && state.key === key ? state.sites : state ? state.sites : null }
}

/** Before the question is asked anywhere, the choice waits here and is used by the first "Ask it from". */
const waitingCtx = (def: GameDefinition): P.WhoCtx => ({ me: true, chosen: [], seats: Math.max(2, Math.trunc(def.meta.maxPlayers || 2)), teams: def.meta.teams === 'seatParity', actorLabel: 'The player who moved' })

function AskedBy({ part, def, p, sites, pending, setPending, update, ro }: {
  part: 'who' | 'where'
  def: GameDefinition; p: PromptDef; sites: P.Site[] | null; pending: Who; setPending: (w: Who) => void; update: (fn: (d: GameDefinition) => GameDefinition) => void; ro: boolean }) {
  const ws = useWorkshop()
  const places = useMemo(() => P.askPlaces(def), [def])
  const asking = new Set((sites ?? []).filter(s => s.asks.some(a => !a.held)).map(s => s.path.join('.')))
  const rows = (sites ?? []).flatMap(s => s.asks.map((a, k) => ({ site: s, ask: a, k })))
  const live = rows.filter(r => !r.ask.held)
  const only = live.length === 1 ? live[0] : null
  const say = (r: { site: P.Site; ask: P.Ask }): string => (r.ask.target === undefined ? '' : sayExpr(r.ask.target, baseEnv(def)))
  /** Applies a script change; when the script was changed by someone else since it was read, nothing is written and the designer is told. */
  const applyEdit = (fn: (d: GameDefinition) => GameDefinition | null): void => {
    if (fn(ws.def) === null) { ws.announce('That step changed meanwhile. Nothing was changed; try again.'); return }
    update(d => fn(d) ?? d)
  }
  const retarget = (r: { site: P.Site; ask: P.Ask }, w: Who): void => { void P.editSite(r.site, steps => P.setAskTarget(steps, r.ask.at, P.whoExpr(w, r.site.ctx))).then(applyEdit) }
  const remove = (r: { site: P.Site; ask: P.Ask }): void => { void P.editSite(r.site, steps => P.removeAsk(steps, r.ask.at)).then(applyEdit) }
  const ask = (place: P.AskPlace): void => update(d => P.askFrom(d, place, p.id, pending)?.def ?? d)
  const moves = places.filter(x => x.kind === 'move')
  const rules = places.filter(x => x.kind === 'rule')
  const steps = places.filter(x => x.kind === 'step')
    if (part === 'who') {
    if (only) return <WhoChips ctx={only.site.ctx} who={P.whoOf(only.ask.target, only.site.ctx)} custom={say(only)} ro={ro} onPick={w => retarget(only, w)} />
    if (live.length > 1) return <p className="dz-qu-sub">Asks a different player in each place below.</p>
    return <WhoChips ctx={waitingCtx(def)} who={pending} custom="" ro={ro} onPick={setPending} />
  }
  return (
    <>
      <section className="dz-qu-group" aria-label="Asked by">
        <h4 className="dz-qu-head">Asked by</h4>
        {rows.length === 0 && sites !== null && <p className="dz-qu-none">Not asked yet</p>}
        {rows.length > 0 && (
          <ul className="dz-qu-sites">
            {rows.map(r => (
              <li key={`${r.site.path.join('.')}:${r.ask.at.join('.')}`} className="dz-qu-site">
                {r.site.thing
                  ? <button type="button" className="dz-qu-link" onClick={() => ws.select(r.site.thing as NonNullable<typeof r.site.thing>)}>{r.site.label}</button>
                  : <span className="dz-qu-link dz-qu-plain">{r.site.label}</span>}
                {r.ask.held
                  ? <span className="dz-qu-sub">asks first, then the move waits</span>
                  : !only && r.site.steps
                    ? <WhoSelect ctx={r.site.ctx} who={P.whoOf(r.ask.target, r.site.ctx)} custom={say(r)} label={`Who ${r.site.label} asks`} ro={ro} onPick={w => retarget(r, w)} />
                    : null}
                {!ro && !r.ask.held && r.site.steps && <button type="button" className="dz-qu-x" aria-label={`Stop asking from ${r.site.label}`} title={`Stop asking from ${r.site.label}`} onClick={() => remove(r)}>{'\u2715'}</button>}
              </li>
            ))}
          </ul>
        )}
        {sites !== null && sites.some(s => s.steps === null) && <p className="dz-qu-sub">Also asked from a script that sentences cannot read. Its text is under More.</p>}
      </section>
      {!ro && (
        <section className="dz-qu-group" aria-label="Ask it from">
          <h4 className="dz-qu-head">Ask it from</h4>
          {moves.length > 0 && (moves.length <= 8
            ? <div className="dz-qu-chips" role="group" aria-label="A move">
              {moves.map(m => <button key={m.id} type="button" className="dz-qu-chip dz-qu-chipbtn" title={`Ask after ${m.label}`} disabled={asking.has(m.path.join('.'))} onClick={() => ask(m)}><span aria-hidden="true">+{'\u00A0'}</span>{m.label}{asking.has(m.path.join('.')) && <span className="sr-only"> (already asks)</span>}</button>)}
            </div>
            : <FromSelect label="A move" none={`A move\u2026`} items={moves} onPick={ask} />)}
          {rules.length > 0 && <FromSelect label="A When rule" none={`A When rule\u2026`} items={rules} onPick={ask} />}
          {steps.length > 0 && <FromSelect label="A step starts" none={`When a step starts\u2026`} items={steps} onPick={ask} />}
        </section>
      )}
    </>
  )
}

function FromSelect({ label, none, items, onPick }: { label: string; none: string; items: P.AskPlace[]; onPick: (p: P.AskPlace) => void }) {
  return (
    <select className="dz-qu-select dz-qu-from" aria-label={label} value="" onChange={e => { const i = items.find(x => `${x.kind}:${x.id}` === e.target.value); if (i) onPick(i) }}>
      <option value="">{none}</option>
      {items.map(i => <option key={`${i.kind}:${i.id}`} value={`${i.kind}:${i.id}`}>{i.label}</option>)}
    </select>
  )
}

// The answers -----------------------------------------------------------------

function AnswerCard({ def, p, base, k, c, onChange, onRemove, onMove, readOnly, env, last, fixed }: {
  def: GameDefinition; p: PromptDef; base: string; k: number; c: PromptChoiceDef; onChange: (c: PromptChoiceDef) => void; onRemove: () => void; onMove: (d: -1 | 1) => void; readOnly: boolean; env: Env; last: boolean; fixed: boolean
}) {
  const path = `${base}.choices[${k}]`
  const assets = def.assets ?? []
  const taken = (p.choices ?? []).filter((_, j) => j !== k).map(x => x.id)
  return (
    <li className="dz-qu-answer">
      {!fixed && <DraftInput label={`Answer ${k + 1} button`} value={c.label ?? ''} disabled={readOnly} className="dz-qu-input" onCommit={v => onChange({ ...c, label: v })} />}
      <ScriptCard path={`${path}.do`} label={`If ${c.label ? `\u201C${c.label}\u201D` : 'this'}`} optional env={env} ro={readOnly} value={c.do} onChange={v => { const n = { ...c }; if (v === undefined) delete n.do; else n.do = v; onChange(n) }} />
      {!fixed && !readOnly && (
        <div className="dz-qu-rowbtns" role="group" aria-label={`Answer ${k + 1}`}>
          <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={k === 0} title={k === 0 ? 'First already' : undefined} onClick={() => onMove(-1)}>Earlier</button>
          <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={last} title={last ? 'Last already' : undefined} onClick={() => onMove(1)}>Later</button>
          <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={onRemove}>Remove<span className="sr-only"> answer {k + 1}</span></button>
        </div>
      )}
      {!fixed && (
        <Fold title="Name and picture" defaultOpen={false}>
          <TextField path={`${path}.id`} slug label="Name (for rules)" value={c.id} hint={taken.includes(c.id) ? 'Two answers share this name.' : undefined} onChange={v => onChange({ ...c, id: v })} />
          {assets.length > 0 && (
            <SelectField path={`${path}.image`} label="Picture on the button" value={c.image ?? ''}
              options={[{ value: '', label: 'No picture' }, ...(c.image && !assets.some(a => a.name === c.image?.split('#')[0]) ? [{ value: c.image, label: c.image }] : []), ...assets.map(a => ({ value: a.name, label: a.name }))]}
              onChange={v => { const n = { ...c }; if (v) n.image = v; else delete n.image; onChange(n) }} />
          )}
        </Fold>
      )}
    </li>
  )
}

// The clock -------------------------------------------------------------------

const PRESETS = [10, 20, 30, 60]

function Clock({ path, p, env, ro, upd }: { path: string; p: PromptDef; env: Env; ro: boolean; upd: (n: PromptDef) => void }) {
  const choices = p.choices ?? []
  const timed = p.timeLimit !== undefined
  const secs = typeof p.timeLimit === 'number' ? p.timeLimit : typeof p.timeLimit === 'string' && /^\d+$/.test(p.timeLimit.trim()) ? Number(p.timeLimit.trim()) : null
  const to = p.onTimeout
  const [wantSteps, setWantSteps] = useState(false)
  const empty = to === undefined || to === '' || (Array.isArray(to) && to.length === 0)
  const mode: 'skip' | 'answer' | 'steps' = typeof to === 'string' && choices.some(c => c.id === to) ? 'answer' : !empty || wantSteps ? 'steps' : 'skip'
  const setSecs = (n: number): void => upd({ ...p, timeLimit: String(Math.max(5, Math.min(3600, n))) })
  const setMode = (m: 'skip' | 'answer' | 'steps'): void => {
    setWantSteps(m === 'steps')
    // An empty script says "nothing more happens": the question just closes, and the checker is satisfied.
    upd({ ...p, onTimeout: m === 'answer' ? choices[choices.length - 1]?.id ?? '' : '' })
  }
  return (
    <section className="dz-qu-group" aria-label="Clock">
      <h4 className="dz-qu-head">Clock</h4>
      <Switch label="Time limit" on={timed} disabled={ro} onChange={on => { const n = { ...p }; if (on) { n.timeLimit = '30'; if (n.onTimeout === undefined) n.onTimeout = '' } else { delete n.timeLimit; delete n.onTimeout; setWantSteps(false) } upd(n) }} />
      {timed && (
        secs === null
          ? <ExprSlot path={`${path}.timeLimit`} label="Seconds (worked out by a rule)" value={p.timeLimit} params={env.params.map(x => x.name)} onChange={v => upd({ ...p, timeLimit: v ?? '30' })} />
          : (
            <>
              <Seg label="Seconds" value={PRESETS.includes(secs) ? String(secs) : ''} disabled={ro} options={PRESETS.map(n => ({ value: String(n), label: `${n}s` }))} onChange={v => setSecs(Number(v))} />
              <div className="dz-qu-step" role="group" aria-label="Seconds to answer">
                <button type="button" className="dz-quiet dz-dr-stepbtn" aria-label="5 seconds less" disabled={ro || secs <= 5} onClick={() => setSecs(secs - 5)}>{'\u2212'}</button>
                <output className="dz-dr-stepval" aria-label={`${secs} seconds`}>{secs}s</output>
                <button type="button" className="dz-quiet dz-dr-stepbtn" aria-label="5 seconds more" disabled={ro} onClick={() => setSecs(secs + 5)}>+</button>
              </div>
            </>
          )
      )}
      {timed && (
        <>
          <Seg label="When time runs out" value={mode} disabled={ro}
            options={[{ value: 'skip', label: 'Skip it' }, { value: 'answer', label: 'Answer for them', disabled: choices.length === 0 }, { value: 'steps', label: 'Do steps' }]}
            onChange={setMode} />
          {mode === 'answer' && <Pick label="Their answer" value={String(to)} disabled={ro} options={choices.map(c => ({ value: c.id, label: c.label || c.id }))} onChange={v => upd({ ...p, onTimeout: v })} />}
          {mode === 'steps' && <ScriptCard path={`${path}.onTimeout`} label="When time runs out" env={env} ro={ro} value={typeof to === 'string' || Array.isArray(to) ? to : ''} onChange={v => upd({ ...p, onTimeout: v ?? '' })} />}
        </>
      )}
    </section>
  )
}

/** When a question holds something the cards cannot show, its whole definition is here as text. Applying it replaces the question. */
function PromptText({ prompt, onApply }: { prompt: PromptDef; onApply: (p: PromptDef) => void }) {
  const [text, setText] = useState(() => JSON.stringify(prompt, null, 2))
  const [err, setErr] = useState<string | null>(null)
  const [seen, setSeen] = useState(JSON.stringify(prompt))
  if (JSON.stringify(prompt) !== seen) { setSeen(JSON.stringify(prompt)); setText(JSON.stringify(prompt, null, 2)); setErr(null) }
  return (
    <>
      <label className="dz-label" htmlFor="dz-prompt-json">This question as text</label>
      <textarea id="dz-prompt-json" className="dz-textarea" rows={12} spellCheck={false} value={text} onChange={e => { setText(e.target.value); setErr(null) }} />
      {err && <p className="dz-diag dz-diag-error"><span aria-hidden="true">{'\u2716'} </span>Error: {err}</p>}
      <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => {
        try {
          const v = JSON.parse(text) as PromptDef
          if (typeof v !== 'object' || v === null || typeof v.id !== 'string') throw new Error('A question needs a name ("id") and its wording ("text").')
          onApply(v)
        } catch (e) { setErr(e instanceof Error ? e.message : 'That text is not a valid question. Check it and try again.') }
      }}>Apply the text</button>
    </>
  )
}

export function PromptSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const p = (def.prompts ?? [])[i]
  const path = `prompts[${i}]`
  const upd = (n: PromptDef): void => update(d => ({ ...d, prompts: (d.prompts ?? []).map((x, j) => (j === i ? n : x)) }))
  const env = envForPrompt(def, p)
  const params = env.params.map(x => x.name)
  const kind = P.kindOfPrompt(p)
  const tile = P.tileOfPrompt(p)
  const choices = p.choices ?? []
  const setChoices = (cs: PromptChoiceDef[]): void => upd({ ...p, choices: cs })
  const asksInput = kind !== 'choices' && kind !== 'yesno'
  const showOptions = [...(p.params ?? []).filter(Boolean).map(n => ({ value: n, label: `The ${n} it is told about` })), ...placeOptions(def)]
  const { sites } = useSites(def, p.id)
  const [pending, setPending] = useState<P.Who>({ id: 'actor' })
  const teams = def.meta.teams === 'seatParity'
  const inputSpec = p.pick ?? p.order
  const setInput = (patch: Partial<NonNullable<PromptDef['pick']>>): void => upd(p.pick ? { ...p, pick: { ...p.pick, ...patch } } : { ...p, order: { ...(p.order ?? { from: '' }), ...patch } })
  const playerPicks = P.PLAYER_PICKS(teams)
  const pickFrom = typeof p.pick?.from === 'string' ? p.pick.from : ''
  return (
    <FineScope><div className="dz-qu">
      {p.text !== undefined && <QuestionText path={`${path}.text`} text={p.text} env={env} ro={readOnly} onChange={t => upd({ ...p, text: t })} />}
      <AskedBy part="who" def={def} p={p} sites={sites} pending={pending} setPending={setPending} update={update} ro={readOnly} />

      <Seg label="Answer with" value={tile === 'order' ? 'piece' : tile} disabled={readOnly}
        options={P.TILE_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
        onChange={v => upd(P.changeTile(p, v))} />

      {!asksInput && (
        <section className="dz-qu-group" aria-label="What each answer does">
          <h4 className="dz-qu-head">What each answer does</h4>
          <ul className="dz-qu-answers">
            {choices.map((c, k) => (
              <AnswerCard key={k} def={def} p={p} base={path} k={k} c={c} readOnly={readOnly} env={env} last={k === choices.length - 1} fixed={kind === 'yesno'}
                onChange={n => setChoices(choices.map((x, j) => (j === k ? n : x)))}
                onRemove={() => setChoices(choices.filter((_, j) => j !== k))}
                onMove={d => { const m = choices.slice(); [m[k + d], m[k]] = [m[k], m[k + d]]; setChoices(m) }} />
            ))}
          </ul>
          {!readOnly && kind === 'choices' && (
            <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => {
              const label = `Choice ${choices.length + 1}`
              setChoices([...choices, { id: P.choiceIdFrom(label, choices.map(c => c.id)), label }])
            }}>Add answer</button>
          )}
        </section>
      )}

      {tile === 'piece' && inputSpec && (
        <>
          <TextPicker path={`${path}.pick.from`} label="Choose from" none="Choose a place" options={placeOptions(def)} params={params}
            value={inputSpec.from === '' ? undefined : inputSpec.from} onChange={v => setInput({ from: v ?? '' })} />
          <CountField path={`${path}.pick.count`} label="How many" min={1} as="number" optional={false} params={params} value={p.pick?.count} onChange={v => setInput({ count: v })} />
        </>
      )}
      {tile === 'order' && inputSpec && (
        <>
          <p className="dz-qu-sub">This puts pieces in an order. Its steps are under More.</p>
          <TextPicker path={`${path}.order.from`} label="Choose from" none="Choose a place" options={placeOptions(def)} params={params}
            value={inputSpec.from === '' ? undefined : inputSpec.from} onChange={v => setInput({ from: v ?? '' })} />
        </>
      )}
      {tile === 'player' && p.pick && (
        playerPicks.some(o => o.value === pickFrom)
          ? <Pick label="Who can be picked" value={pickFrom} disabled={readOnly} options={playerPicks} onChange={v => setInput({ from: v })} />
          : <ExprSlot path={`${path}.pick.from`} label="Who can be picked (worked out by a rule)" value={p.pick.from} params={params} onChange={v => setInput({ from: v ?? 'opponents(me)' })} />
      )}
      {tile === 'number' && p.number && (
        <div className="dz-qu-pair">
          <CountField path={`${path}.number.min`} label="Smallest" as="text" params={params} value={p.number.min} onChange={v => upd({ ...p, number: { ...p.number as { min: Expr; max: Expr }, min: v ?? '1' } })} />
          <CountField path={`${path}.number.max`} label="Largest" as="text" params={params} value={p.number.max} onChange={v => upd({ ...p, number: { ...p.number as { min: Expr; max: Expr }, max: v ?? '10' } })} />
        </div>
      )}
      {tile === 'text' && p.entry && (
        <NumberField path={`${path}.entry.maxLength`} label="Longest, in letters" min={1} max={80} value={p.entry.maxLength ?? 40}
          onChange={v => upd({ ...p, entry: { ...p.entry, maxLength: Math.min(80, Math.max(1, v)) } })} />
      )}
      {asksInput && tile !== 'order' && (
        <ScriptCard path={`${path}.do`} label="What the answer does" env={env} ro={readOnly} value={p.do} hint={'In the steps, what the player answered is called \u201Canswer\u201D.'} onChange={v => upd({ ...p, do: v ?? '' })} />
      )}

      <Clock path={path} p={p} env={env} ro={readOnly} upd={upd} />

      <AskedBy part="where" def={def} p={p} sites={sites} pending={pending} setPending={setPending} update={update} ro={readOnly} />

      <Fold title="More" defaultOpen={false}>
        <TextField path={`${path}.id`} slug label="Name" value={p.id} onChange={v => upd({ ...p, id: v })} hint="The name the Ask a question step uses." />
        <fieldset className="dz-card dz-comfort" aria-label="Who waits">
          <legend className="dz-card-label">Others<InfoButton label="About others" text={'Whoever is asked answers. Everyone else can wait, or carry on.'} /></legend>
          <CheckField path={`${path}.blocks`} label="Others wait" readOnly={readOnly} checked={p.blocks !== false}
            onChange={on => { const n = { ...p }; if (on) delete n.blocks; else n.blocks = false; upd(n) }} />
          <CheckField path={`${path}.public`} label="Others can see it" readOnly={readOnly} checked={p.public === true}
            onChange={on => { const n = { ...p }; if (on) n.public = true; else delete n.public; upd(n) }} />
        </fieldset>
        <NamesEditor path={`${path}.params`} names={p.params ?? []} readOnly={readOnly}
          onChange={n => { const x = { ...p }; if (n.length === 0) delete x.params; else x.params = n; upd(x) }} />
        <TextPicker path={`${path}.show`} label="Shown with the question" none="Nothing" options={showOptions} params={params}
          value={p.show} onChange={v => { const n = { ...p }; if (v === undefined) delete n.show; else n.show = v; upd(n) }} />
        {tile === 'text' && p.entry && (
          <ExprSlot path={`${path}.entry.oneOf`} label="Allowed words" optional value={p.entry.oneOf} params={params}
            hint={'A list of words, for example ["red", "blue"]. Leave empty to allow any text.'} onChange={v => { const e = { ...p.entry }; if (v === undefined) delete e.oneOf; else e.oneOf = v; upd({ ...p, entry: e }) }} />
        )}
        {asksInput && (
          <ScriptCard path={`${path}.onEmpty`} label="If there is nothing to choose" optional env={env} ro={readOnly} value={p.onEmpty}
            hint="Runs when the player has nothing to answer with. The question then closes by itself."
            onChange={v => { const n = { ...p }; if (v === undefined) delete n.onEmpty; else n.onEmpty = v; upd(n) }} />
        )}
        <WhenControl path={`${path}.when`} noun="question" when={p.when} onChange={v => { const n = { ...p }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
      </Fold>
      <FineTune><PromptText prompt={p} onApply={n => upd(n)} /></FineTune>
    </div></FineScope>
  )
}
