// One block as a card: icon, title, its settings inline, and what to do when it was edited by hand or is broken.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { BuilderBlock, GameDefinition, Json } from '../../../../engine/types'
import { useWorkshop } from '../ctx'
import { commitBlock } from './commitBlock'
import { changeSettings, detachBlock, removeBlock, removalRisk, resetBlock, statusOf, type ModelResult } from './blockModel'
import { kindOf } from './registry'
import type { Question } from './types'
import { CMPS, END, WHOSE, type Cmp, type Fx, type When, onSpace, paid, rowWords, showsWords, spaceWords, whenKey } from './mech/effects'
import '../problems.css'
import type { BlockStatus, Settings } from './types'
import { Choice } from '../Also'

interface Props {
  block: BuilderBlock
  /** Extra controls under the settings (the movement painter). */
  extra?: ReactNode
  /** Settings that have to follow a change (a new board's painted squares). */
  fit?: (def: GameDefinition, set: Settings) => Settings
}

function NumberField({ q, value, disabled, onCommit }: { q: Extract<Question, { kind: 'number' }>; value: number | null; disabled: boolean; onCommit: (n: number, typing?: boolean) => void }) {
  const id = useId()
  const [draft, setDraft] = useState(String(value ?? ''))
  useEffect(() => setDraft(String(value ?? '')), [value])
  // A number that is valid as typed is saved as typed, so leaving the page can never lose it.
  const typed = (text: string): void => {
    setDraft(text)
    const n = Number(text)
    if (text.trim() !== '' && Number.isInteger(n) && n >= q.min && n <= q.max && n !== value) onCommit(n, true)
  }
  const done = (): void => {
    const n = Math.trunc(Number(draft))
    if (draft.trim() === '' || !Number.isFinite(n)) { setDraft(String(value ?? '')); return }
    const c = Math.min(q.max, Math.max(q.min, n))
    setDraft(String(c))
    if (c !== value) onCommit(c)
  }
  return (
    <span className="dz-bk-field">
      <label htmlFor={id}>{q.label}</label>
      <input id={id} type="number" inputMode="numeric" min={q.min} max={q.max} value={draft} disabled={disabled}
        onChange={e => typed(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); done() } }} />
    </span>
  )
}

/** Space numbers as typed ("5, 10, 15"). */
function SpaceList({ on, count, onChange }: { on: number[]; count: number; onChange: (on: number[]) => void }) {
  const id = useId()
  const [draft, setDraft] = useState(on.join(', '))
  const read = (text: string): number[] => [...new Set((text.match(/\d+/g) ?? []).map(Number))].filter(n => n >= 1 && n <= count)
  return (
    <span className="dz-bk-field">
      <label htmlFor={id}>Space numbers</label>
      <input id={id} type="text" inputMode="numeric" value={draft} placeholder={`1 to ${count}`} onChange={e => { setDraft(e.target.value); onChange(read(e.target.value)) }} onBlur={() => setDraft(read(draft).join(', '))} />
    </span>
  )
}

/**
 * "On Forest: Wood +2": the rows, one line each, and for a cost the ticked "only with enough". A move has a list for each place it arrives at; a
 * roll has one that always happens and one for each "If the roll is".
 */
function Effects({ q, fx, disabled, onChange }: { q: Extract<Question, { kind: 'effects' }>; fx: Fx[]; disabled: boolean; onChange: (fx: Fx[], typing?: boolean) => void }) {
  const [open, setOpen] = useState('')
  const label = (id: string): string => q.values.find(v => v.value === id)?.label ?? id
  const short = (place: string): string => fx.flatMap(f => (f.at === place && !onSpace(f) && f.how ? [rowWords(f, label(f.value), label(f.how))] : [])).join(', ')
  const blank = (when: When): Fx => ({ ...when, value: (q.values.find(v => !fx.some(f => whenKey(f) === whenKey(when) && f.value === v.value)) ?? q.values[0])?.value ?? '', how: '', n: 0 })
  const rows = (when: When, name: string, add: string) => (
    <>
      {fx.map((f, i) => {
        if (whenKey(f) !== whenKey(when) || f.how === END) return null
        const v = q.values.find(x => x.value === f.value)
        const set = (change: Partial<Fx>, typing?: boolean): void => onChange(fx.map((x, j) => (j === i ? { ...x, ...change } : x)), typing)
        // What the box says there has to be: all the ticked costs of this value here, or with this one ticked too.
        const least = v && !q.noNeed && f.shows === undefined && !onSpace(f) && f.how === 'add' && f.n < 0 ? paid(fx, f) - (f.need === false ? f.n : 0) : null
        return (
          <span key={i} className="dz-bk-fx">
            <select aria-label="Value to change" value={f.value} onChange={e => set({ value: e.target.value })}>{q.values.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            <select aria-label={`How ${label(f.value) || 'it'} changes`} value={f.how} onChange={e => set({ how: e.target.value, n: e.target.value === 'add' ? 1 : 0 })}>
              {f.how === '' && <option value="">choose…</option>}{q.hows.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {(f.how === 'add' || f.how === 'set') && <NumberField q={{ kind: 'number', id: 'n', label: 'amount', min: -999, max: 999, default: null }} value={f.n} disabled={disabled} onCommit={(n, typing) => set({ n }, typing)} />}
            {f.how === 'add' && q.each && <label className="dz-bk-check"><input type="checkbox" checked={!!f.each} onChange={e => set({ each: e.target.checked ? { whose: q.each!.own ? 'own' : 'any', piece: q.each!.pieces[0].value, where: q.each!.where[0].value } : undefined })} /><span>for each</span></label>}
            {f.each && q.each && ([['whose', 'Whose', WHOSE], ['piece', 'Which piece', q.each.pieces], ['where', 'Where', q.each.where]] as const).map(([k, name, list]) => (
              <select key={k} aria-label={name} value={f.each![k]} onChange={e => set({ each: { ...f.each!, [k]: e.target.value } })}>{list.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            ))}
            <button type="button" className="dz-quiet" aria-label={`Remove the ${label(f.value)} change`} onClick={e => { e.currentTarget.closest('fieldset')?.focus(); onChange(fx.filter((_, j) => j !== i)) }}>{'\u00D7'}</button>
            {least !== null && v && <label className="dz-bk-check"><input type="checkbox" checked={f.need !== false} onChange={e => set({ need: e.target.checked })} /><span>only with at least {v.min + least} {v.label}</span></label>}
          </span>
        )
      })}
      {q.values.length > 0 && <button type="button" className="dz-quiet" aria-label={name} onClick={() => { setOpen(when.at ?? ''); onChange([...fx, blank(when)]) }}>{add}</button>}
    </>
  )
  const conds = [...new Map(fx.filter(f => (q.faces && f.shows !== undefined) || (q.spaces && onSpace(f))).map(f => [whenKey(f), f])).values()]
  const free = [...Array(q.faces ?? 0).keys()].map(i => i + 1).find(n => !conds.some(c => c.shows === n)) ?? 1
  return (
    // Takes the focus when the row or the closed line that had it goes.
    <fieldset className="dz-bk-field dz-bk-multi dz-bk-effects" tabIndex={-1} disabled={disabled}>
      <legend>{q.label}</legend>
      {q.places.map(p => (p.label && p.value !== open && short(p.value) ? (
        <button key={p.value} type="button" className="dz-quiet dz-bk-fxs" aria-label={`${p.label}: ${short(p.value)}. Change`} onClick={e => { e.currentTarget.closest('fieldset')?.focus(); setOpen(p.value) }}>{p.label}: {short(p.value)} {'\u270E'}</button>
      ) : (
        <div key={p.value} role="group" aria-label={p.label ? `On ${p.label}` : q.label} className="dz-bk-fxs">
          {p.label && <span>On {p.label}</span>}
          {rows(p.value ? { at: p.value } : {}, p.label ? `Add a change on ${p.label}` : 'Add a change', '+ add')}
        </div>
      )))}
      {conds.map((c, k) => {
        const mine = (f: Fx): boolean => whenKey(f) === whenKey(c)
        const move = (change: Partial<When>, typing?: boolean): void => onChange(fx.map(f => (mine(f) ? { ...f, ...change } : f)), typing)
        const ends = fx.some(f => mine(f) && f.how === END)
        const at = { at: c.at, shows: c.shows, cmp: c.cmp, on: c.on, kind: c.kind, last: c.last }
        const drop = (e: React.MouseEvent<HTMLButtonElement>): void => { e.currentTarget.closest('fieldset')?.focus(); onChange(fx.filter(f => !mine(f))) }
        if (onSpace(c) && q.spaces) {
          const kind = c.last ? 'last' : c.kind ?? 'on'
          return (
            <div key={k} role="group" aria-label={spaceWords(c)} className="dz-bk-fxs">
              <select aria-label="Which spaces" value={kind} onChange={e => move({ on: e.target.value === 'on' ? [] : undefined, kind: e.target.value.includes(':') ? e.target.value : undefined, last: e.target.value === 'last' || undefined })}>
                {q.spaces.count > 0 && <option value="on">on space(s)</option>}
                {q.spaces.kinds.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                {q.spaces.count > 0 && <option value="last">on the last space</option>}
              </select>
              {c.on && <SpaceList on={c.on} count={q.spaces.count} onChange={on => move({ on }, true)} />}
              <button type="button" className="dz-quiet" aria-label={`Remove: ${spaceWords(c)}`} onClick={drop}>{'\u00D7'}</button>
              {rows(at, `Add a change: ${spaceWords(c)}`, '+ add')}
            </div>
          )
        }
        return (
          <div key={k} role="group" aria-label={showsWords(c)} className="dz-bk-fxs">
            <NumberField q={{ kind: 'number', id: 'shows', label: 'If the roll is', min: 1, max: q.faces ?? 1, default: null }} value={c.shows ?? 1} disabled={disabled} onCommit={(n, typing) => move({ shows: n }, typing)} />
            <select aria-label="Exactly, at least or at most" value={c.cmp ?? 'is'} onChange={e => move({ cmp: e.target.value as Cmp })}>{CMPS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            <button type="button" className="dz-quiet" aria-label={`Remove: ${showsWords(c)}`} onClick={drop}>{'\u00D7'}</button>
            {rows(at, `Add a change: ${showsWords(c)}`, '+ add')}
            <label className="dz-bk-check"><input type="checkbox" checked={ends} onChange={e => onChange(e.target.checked ? [...fx, { ...at, value: '', how: END, n: 0 }] : fx.flatMap(f => (!mine(f) || f.how !== END ? [f] : fx.some(x => mine(x) && x.how !== END) ? [] : [blank(at)])))} /><span>and their turn ends</span></label>
          </div>
        )
      })}
      {q.faces !== undefined && <button type="button" className="dz-quiet" onClick={() => onChange([...fx, blank({ shows: free, cmp: 'is' })])}>+ if the roll is{'\u2026'}</button>}
      {q.spaces && <button type="button" className="dz-quiet" onClick={() => onChange([...fx, blank({ at: q.places[0].value, ...(q.spaces!.count > 0 ? { on: [] } : { kind: q.spaces!.kinds[0].value }) })])}>+ on some spaces{'\u2026'}</button>}
    </fieldset>
  )
}

const STATUS_WORD: Record<Exclude<BlockStatus, 'ok'>, string> = { edited: 'Edited by hand', broken: 'Broken', unknown: 'Unknown block' }
/** Said under the title, so the reason is on the screen and not only in a tooltip. */
const STATUS_WHY: Record<Exclude<BlockStatus, 'ok'>, string> = {
  edited: 'A rule it made was changed. Keep your changes, or reset to its settings.',
  broken: 'Something it made is gone.',
  unknown: 'Made by a newer Workshop.',
}

/** The small line under a tile: why it is off (with the link that fixes it) or what already does its job (Hand-made). */
export function TileNote({ id, lead, text, action }: { id: string; lead: string; text?: string; action?: { label: string; run: () => void } }) {
  return (
    <p id={id} className="dz-pb-why">
      <span className="dz-pb-lead">{lead}</span>
      {text && <span className="dz-pb-text"> {'\u00B7'} {text}</span>}
      {action && <> <button type="button" className="dz-pb-link" onClick={action.run}>{action.label}</button></>}
    </p>
  )
}

const same = (a: Json | undefined, b: Json): boolean => JSON.stringify(a) === JSON.stringify(b)

/** The settings of a block as controls: on its card, and in the question that makes it. An answer is the settings it changes. */
export function Questions({ questions, values, disabled, onSet }: { questions: Question[]; values: Settings; disabled: boolean; onSet: (change: Settings, typing?: boolean) => void }) {
  return (
    <div className="dz-bk-set">
      {questions.map(q => {
        if (q.kind === 'effects') return <Effects key={q.id} q={q} fx={(values[q.id] as unknown as Fx[] | undefined) ?? q.default} disabled={disabled} onChange={(fx, typing) => onSet({ [q.id]: fx as unknown as Json }, typing)} />
        if (q.kind === 'number') return <NumberField key={q.id} q={q} value={(values[q.id] ?? q.default) === null ? null : Number(values[q.id] ?? q.default)} disabled={disabled} onCommit={(n, typing) => onSet({ [q.id]: n }, typing)} />
        if (q.kind === 'yesno') {
          return (
            <label key={q.id} className="dz-bk-field dz-bk-check">
              <input type="checkbox" checked={values[q.id] === undefined ? q.default : values[q.id] === true} disabled={disabled} onChange={e => onSet({ [q.id]: e.target.checked })} />
              <span>{q.label}</span>
            </label>
          )
        }
        if (q.kind === 'multi') {
          const cur = Array.isArray(values[q.id]) ? (values[q.id] as Json[]).map(String) : q.default
          return (
            <fieldset key={q.id} className="dz-bk-field dz-bk-multi" disabled={disabled}>
              <legend>{q.label}</legend>
              {q.options.map(o => (
                <label key={o.value} className="dz-bk-check">
                  <input type="checkbox" checked={cur.includes(o.value)} onChange={e => onSet({ [q.id]: q.options.map(x => x.value).filter(v => (v === o.value ? e.target.checked : cur.includes(v))) })} />
                  <span>{o.label}</span>
                </label>
              ))}
            </fieldset>
          )
        }
        if (q.kind === 'text') {
          return (
            <label key={q.id} className="dz-bk-field">
              <span>{q.label}</span>
              <input type="text" value={String(values[q.id] ?? q.default)} disabled={disabled} onChange={e => onSet({ [q.id]: e.target.value }, true)} />
            </label>
          )
        }
        const chosen = q.options.find(o => o.set && Object.entries(o.set).every(([k, v]) => same(values[k], v)))
        const cur = chosen?.value ?? String(values[q.id] ?? q.default)
        const pick = (value: string): void => onSet(q.options.find(o => o.value === value)?.set ?? { [q.id]: value })
        if (q.look === 'buttons') return <Choice key={q.id} label={q.label} value={cur} options={q.options.map(o => [o.value, o.label] as [string, string])} onChange={pick} />
        const known = q.options.some(o => o.value === cur)
        return (
          <label key={q.id} className="dz-bk-field">
            <span>{q.label}</span>
            <select value={cur} disabled={disabled} onChange={e => pick(e.target.value)}>
              {!known && <option value={cur}>{cur === '' ? 'None' : `${cur} (missing)`}</option>}
              {q.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        )
      })}
    </div>
  )
}

/** A block's card, wired to the game: the only way a block's settings are changed, and the block removed, detached or made again. */
export function BlockCard({ block, extra, fit }: Props) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const kind = kindOf(block.kind)
  const [sure, setSure] = useState(false)
  const fix = useRef<HTMLDivElement>(null)
  const removeBtn = useRef<HTMLButtonElement>(null)
  // The confirmation takes focus when it appears; Cancel hands it back to the button that asked.
  useEffect(() => { if (sure) fix.current?.querySelector<HTMLElement>('button')?.focus() }, [sure])
  if (!kind) return null
  const status = statusOf(def, block)
  const risk = removalRisk(def, block)
  const stop = readOnly || status !== 'ok'
  // A move keeps its own name on the card; its line is for the Rules list.
  const title = (kind.group === 'verb' ? null : kind.line?.(def, block.set)) ?? kind.title
  const run = (label: string, fn: (d: GameDefinition) => ModelResult, coalesce?: string): void => { commitBlock(ws, label, fn, coalesce) }
  const set = (change: Settings, typing?: boolean): void => run(`Change ${kind.title}`, d => changeSettings(d, block.id, fit ? fit(d, { ...block.set, ...change }) : { ...block.set, ...change }), typing ? `block:${block.id}` : undefined)
  const onRemove = (): void => run(`Remove ${kind.title}`, d => removeBlock(d, block.id))
  const onDetach = (): void => run('Edits kept as plain rules', d => detachBlock(d, block.id))
  const onReset = (): void => run(`Reset ${kind.title}`, d => resetBlock(d, block.id))
  return (
    <li className="dz-bk" data-status={status} data-dz-focus={`block:${block.id}`} tabIndex={-1}>
      <div className="dz-bk-head">
        <span className="dz-bk-icon" aria-hidden="true">{kind.icon}</span>
        <span className="dz-bk-title">{title}</span>
        {status !== 'ok' && <span className="dz-bk-chip" role="status">{STATUS_WORD[status]}</span>}
        {!readOnly && (
          <button type="button" ref={removeBtn} className="dz-icon-btn dz-tap dz-bk-x" aria-label={`Remove ${title}`} title="Remove" onClick={risk ? () => setSure(true) : onRemove}><span aria-hidden="true">{'\u00D7'}</span></button>
        )}
      </div>
      {status !== 'ok' && <p className="dz-pb-why dz-pb-status">{STATUS_WHY[status]}</p>}
      <Questions questions={kind.controls(def, block.set)} values={block.set} disabled={stop} onSet={set} />
      {extra}
      {!readOnly && sure && risk && (
        <div className="dz-bk-fix" ref={fix} role="group" aria-label={`Remove ${title}`}>
          <span className="dz-pb-why">{risk === 'edited' ? 'Edited by hand.' : 'Your rules use what it made.'}</span>
          <button type="button" className="dz-quiet" onClick={() => { setSure(false); onDetach() }}>Detach</button>
          <button type="button" className="dz-quiet" onClick={() => { setSure(false); onRemove() }}>Remove</button>
          <button type="button" className="dz-quiet" onClick={() => { setSure(false); removeBtn.current?.focus() }}>Cancel</button>
        </div>
      )}
      {!readOnly && status === 'edited' && (
        <div className="dz-bk-fix">
          <button type="button" className="dz-quiet" onClick={onDetach}>Keep my edits</button>
          <button type="button" className="dz-quiet" onClick={onReset}>Reset</button>
        </div>
      )}
      {!readOnly && status === 'broken' && (
        <div className="dz-bk-fix">
          <button type="button" className="dz-quiet" onClick={onReset}>Rebuild</button>
        </div>
      )}
    </li>
  )
}
