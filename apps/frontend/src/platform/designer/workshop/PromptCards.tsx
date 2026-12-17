// A question the game can ask (section 20.5), edited as plain sentences: its wording, who waits, what the player answers with,
// the choices and what each does. Anything these cards cannot say is kept and shown as text beside them.
import { useState } from 'react'
import type { Expr, GameDefinition, PromptChoiceDef, PromptDef } from '../../../engine/types'
import { CheckField, NumberField, SegField, SelectField, TextField, uniqueId } from '../fields'
import { ExprSlot } from '../slots/RuleSlot'
import { WhenControl } from '../slots/WhenControl'
import { Advanced } from './RuleCards'
import { ScriptCard } from './sentence/Cards'
import { baseEnv } from './sentence/env'
import type { Env } from './sentence/env'
import { plainWords, textExpr } from './sentence/plainText'
import * as P from './promptModel'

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
      <span className="dz-label">Things the question is told about</span>
      <p className="dz-hint">For example the card or the amount in question. The {'\u201C'}Ask a question{'\u201D'} step then gives each one a value, and the wording and answers can use them.</p>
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

function ChoiceEditor({ def, p, base, k, c, onChange, onRemove, onMove, readOnly, env, last }: {
  def: GameDefinition; p: PromptDef; base: string; k: number; c: PromptChoiceDef; onChange: (c: PromptChoiceDef) => void; onRemove: () => void; onMove: (d: -1 | 1) => void; readOnly: boolean; env: Env; last: boolean
}) {
  const path = `${base}.choices[${k}]`
  const assets = def.assets ?? []
  const taken = (p.choices ?? []).filter((_, j) => j !== k).map(x => x.id)
  return (
    <li className="dz-subitem dz-promptchoice">
      <p className="dz-hint"><strong>Answer {k + 1}</strong></p>
      <div className="dz-grid-2">
        <TextField path={`${path}.label`} label="Words on the button" value={c.label ?? ''}
          onChange={v => onChange({ ...c, label: v })} />
        <TextField path={`${path}.id`} slug label="Name (for rules)" value={c.id}
          hint={taken.includes(c.id) ? 'Two answers share this name.' : undefined}
          onChange={v => onChange({ ...c, id: v })} />
      </div>
      {assets.length > 0 && (
        <SelectField path={`${path}.image`} label="Picture on the button (optional)" value={c.image ?? ''}
          options={[{ value: '', label: 'No picture' }, ...(c.image && !assets.some(a => a.name === c.image?.split('#')[0]) ? [{ value: c.image, label: c.image }] : []), ...assets.map(a => ({ value: a.name, label: a.name }))]}
          onChange={v => { const n = { ...c }; if (v) n.image = v; else delete n.image; onChange(n) }} />
      )}
      <ScriptCard path={`${path}.do`} label={`When the player picks ${c.label ? `\u201C${c.label}\u201D` : 'this'}`} optional env={env} ro={readOnly} value={c.do} onChange={v => { const n = { ...c }; if (v === undefined) delete n.do; else n.do = v; onChange(n) }}
        hint="What happens next. Leave empty and nothing happens." />
      {!readOnly && (
        <div className="dz-step-actions" role="group" aria-label={`Answer ${k + 1}`}>
          <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={k === 0} onClick={() => onMove(-1)}>Move earlier</button>
          <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={last} onClick={() => onMove(1)}>Move later</button>
          <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={onRemove}>Remove this answer</button>
        </div>
      )}
    </li>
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
  const words = plainWords(p.text)
  const choices = p.choices ?? []
  const setChoices = (cs: PromptChoiceDef[]): void => upd({ ...p, choices: cs })
  const asksInput = kind !== 'choices' && kind !== 'yesno'
  const showOptions = [...(p.params ?? []).filter(Boolean).map(n => ({ value: n, label: `The ${n} it is told about` })), ...placeOptions(def)]
  const timeoutIsChoice = typeof p.onTimeout === 'string' && choices.some(c => c.id === p.onTimeout)
  const timed = p.timeLimit !== undefined
  const inputSpec = p.pick ?? p.order
  const setInput = (patch: Partial<NonNullable<PromptDef['pick']>>): void => upd(p.pick ? { ...p, pick: { ...p.pick, ...patch } } : { ...p, order: { ...(p.order ?? { from: '' }), ...patch } })
  return (
    <>
      <TextField path={`${path}.id`} slug label="Name" value={p.id} onChange={v => upd({ ...p, id: v })} hint="The name the Ask a question step uses." />
      {words !== null
        ? <TextField path={`${path}.text`} label="What it asks" value={words} hint="Use the icon button to put a picture word in the question." onChange={v => upd({ ...p, text: textExpr(v) })} />
        : <ExprSlot path={`${path}.text`} label="What it asks (worked out by a rule)" value={p.text} params={params} hint="This wording is built from parts of the game, so it is shown as a rule." onChange={v => upd({ ...p, text: v ?? textExpr('') })} />}
      <fieldset className="dz-card dz-comfort" aria-label="Who answers and who waits">
        <legend className="dz-card-label">Who answers</legend>
        <p className="dz-hint">Whoever the {'\u201C'}Ask a question{'\u201D'} step names. Everyone else can wait, or carry on:</p>
        <CheckField path={`${path}.blocks`} label="Everyone else waits until it is answered" readOnly={readOnly} checked={p.blocks !== false}
          onChange={on => { const n = { ...p }; if (on) delete n.blocks; else n.blocks = false; upd(n) }} />
        <CheckField path={`${path}.public`} label="Other players can see what is being asked" readOnly={readOnly} checked={p.public === true}
          onChange={on => { const n = { ...p }; if (on) n.public = true; else delete n.public; upd(n) }} />
      </fieldset>
      <NamesEditor path={`${path}.params`} names={p.params ?? []} readOnly={readOnly}
        onChange={n => { const x = { ...p }; if (n.length === 0) delete x.params; else x.params = n; upd(x) }} />
      <TextPicker path={`${path}.show`} label="A piece or place shown with the question (optional)" none="Nothing" options={showOptions} params={params}
        value={p.show}
        onChange={v => { const n = { ...p }; if (v === undefined) delete n.show; else n.show = v; upd(n) }} />
      <SegField path={`${path}.kind`} label="What the player answers with" readOnly={readOnly} value={kind === 'order' ? 'pick' : kind}
        hint={kind === 'order' ? 'This question puts pieces in an order. That is shown below as text.' : P.KIND_OPTIONS.find(o => o.value === kind)?.hint}
        options={P.KIND_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
        onChange={v => upd(P.changePromptKind(p, v))} />

      {!asksInput && (
        <section className="dz-card" aria-label="The answers">
          <h4 className="dz-card-label">The answers ({choices.length})</h4>
          {kind === 'yesno'
            ? <p className="dz-hint">Two buttons, Yes and No. Say what each does.</p>
            : <p className="dz-hint">Each answer is a button. Say what each one does.</p>}
          <ul className="dz-sublist">
            {choices.map((c, k) => (
              <ChoiceEditor key={k} def={def} p={p} base={path} k={k} c={c} readOnly={readOnly} env={env} last={k === choices.length - 1}
                onChange={n => setChoices(choices.map((x, j) => (j === k ? n : x)))}
                onRemove={() => setChoices(choices.filter((_, j) => j !== k))}
                onMove={d => { const m = choices.slice(); [m[k + d], m[k]] = [m[k], m[k + d]]; setChoices(m) }} />
            ))}
          </ul>
          {!readOnly && kind === 'choices' && (
            <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => {
              const label = `Choice ${choices.length + 1}`
              setChoices([...choices, { id: P.choiceIdFrom(label, choices.map(c => c.id)), label }])
            }}>Add an answer</button>
          )}
        </section>
      )}

      {(kind === 'pick' || kind === 'order') && inputSpec && (
        <>
          {kind === 'order' && <p className="dz-hint">Putting pieces in an order is not built into the cards yet. Edit it in the text below; nothing is lost.</p>}
          <TextPicker path={`${path}.${kind}.from`} label="Pieces to choose from" none="Choose a place" options={placeOptions(def)} params={params}
            value={inputSpec.from === '' ? undefined : inputSpec.from}
            onChange={v => setInput({ from: v ?? '' })} />
          {kind === 'pick' && (
            <CountField path={`${path}.pick.count`} label="How many to choose" min={1} as="number" optional={false} params={params} value={p.pick?.count}
              onChange={v => setInput({ count: v })} />
          )}
        </>
      )}
      {kind === 'number' && p.number && (
        <div className="dz-grid-2">
          <CountField path={`${path}.number.min`} label="Smallest number" as="text" params={params} value={p.number.min} onChange={v => upd({ ...p, number: { ...p.number as { min: Expr; max: Expr }, min: v ?? '1' } })} />
          <CountField path={`${path}.number.max`} label="Largest number" as="text" params={params} value={p.number.max} onChange={v => upd({ ...p, number: { ...p.number as { min: Expr; max: Expr }, max: v ?? '10' } })} />
        </div>
      )}
      {kind === 'text' && p.entry && (
        <>
          <NumberField path={`${path}.entry.maxLength`} label="Longest answer, in letters" min={1} max={80} value={p.entry.maxLength ?? 40}
            onChange={v => upd({ ...p, entry: { ...p.entry, maxLength: Math.min(80, Math.max(1, v)) } })} />
          <ExprSlot path={`${path}.entry.oneOf`} label="Allowed words (optional)" optional value={p.entry.oneOf} params={params}
            hint={'A list of words, for example ["red", "blue"]. Leave empty to allow any text.'} onChange={v => { const e = { ...p.entry }; if (v === undefined) delete e.oneOf; else e.oneOf = v; upd({ ...p, entry: e }) }} />
        </>
      )}
      {asksInput && kind !== 'order' && (
        <ScriptCard path={`${path}.do`} label="What happens with the answer" env={env} ro={readOnly} value={p.do} hint={'In the steps, what the player answered is called \u201Canswer\u201D.'} onChange={v => upd({ ...p, do: v ?? '' })} />
      )}
      {asksInput && (
        <ScriptCard path={`${path}.onEmpty`} label="If there is nothing to choose" optional env={env} ro={readOnly} value={p.onEmpty}
          hint="Runs when the player has nothing to answer with. The question then closes by itself."
          onChange={v => { const n = { ...p }; if (v === undefined) delete n.onEmpty; else n.onEmpty = v; upd(n) }} />
      )}

      <fieldset className="dz-card dz-comfort" aria-label="Time limit">
        <legend className="dz-card-label">Time limit</legend>
        <CheckField path={`${path}.timeLimit`} label="Give the player a time limit" readOnly={readOnly} checked={timed}
          onChange={on => { const n = { ...p }; if (on) n.timeLimit = '30'; else { delete n.timeLimit; delete n.onTimeout } upd(n) }} />
        {timed && (
          <>
            <CountField path={`${path}.timeLimit`} label="Seconds to answer" min={1} as="text" params={params} value={p.timeLimit} onChange={v => upd({ ...p, timeLimit: v ?? '30' })} />
            {p.onTimeout !== undefined && typeof p.onTimeout !== 'string' ? (
              <ScriptCard path={`${path}.onTimeout`} label="When time runs out" env={env} ro={readOnly} value={p.onTimeout} onChange={v => upd({ ...p, onTimeout: v ?? '' })} />
            ) : (
              <SelectField path={`${path}.onTimeout`} label="When time runs out" value={typeof p.onTimeout === 'string' ? p.onTimeout : ''}
                options={[{ value: '', label: 'Just close the question' }, ...(typeof p.onTimeout === 'string' && !timeoutIsChoice && p.onTimeout !== '' ? [{ value: p.onTimeout, label: p.onTimeout }] : []), ...choices.map(c => ({ value: c.id, label: `Take the answer ${c.label || c.id}` })), ...(asksInput ? [{ value: '__steps', label: 'Do something else...' }] : [])]}
                onChange={v => { const n = { ...p }; if (v === '') delete n.onTimeout; else if (v === '__steps') n.onTimeout = ''; else n.onTimeout = v; upd(n) }} />
            )}
          </>
        )}
      </fieldset>
      <WhenControl path={`${path}.when`} noun="question" when={p.when} onChange={v => { const n = { ...p }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
      <Advanced title="Edit this question as text">
        <PromptText prompt={p} onApply={n => upd(n)} />
      </Advanced>
    </>
  )
}

