// What a thing is in: two short lists, "Players can…" (moves that use it) and "When…" (rules that react to it). They are a filtered view
// of the game's one list of moves and rules; a line opens in place with the same editor the Rules page uses.
import { Fragment, ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import type { ActionDef, GameDefinition, RuleDef, Script, Stmt } from '../../../../engine/types'
import { ActionMenu } from '../ActionMenu'
import { VerbBlock } from '../blocks/VerbBlock'
import { addBlock, blockById } from '../blocks/blockModel'
import { commitBlock } from '../blocks/commitBlock'
import { namesIn, ownerOf, touching } from '../blocks/movesOf'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import type { MenuEntry } from '../menus'
import { GAME, Thing } from '../model'
import { MoveCard } from '../rules/MoveCard'
import { RuleSentenceView } from '../RuleCards'
import { sayScript, useActionSummary, useRuleTitle, useSaidScript } from '../RuleCard'
import { useSource } from '../sentence/Cards'
import { baseEnv, envForRule } from '../sentence/env'
import { ObjKind, canDoOf, dieSets, eventsOf, startOf } from '../sentence/objectMenu'
import { StepList } from '../sentence/Steps'
import { sayStep } from '../sentence/words'
import { stateKeys, whenChanges } from './whenModel'
import './drawer.css'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void
const SHOWN = 6

/** One line: its sentence, and under it, when open, its editor. The arrow goes to the line on the Rules page. */
function Line({ text, open, onToggle, onJump, children }: { text: string; open: boolean; onToggle: () => void; onJump: () => void; children: ReactNode }) {
  return (
    <li className="dz-tr-item" data-open={open || undefined}>
      <div className="dz-tr-row">
        <button type="button" className="dz-tr-line" aria-expanded={open} title={text} onClick={onToggle}>
          <span aria-hidden="true">{open ? '\u25BE' : '\u25B8'} </span>{text}
        </button>
        {open && <button type="button" className="dz-icon-btn dz-tr-jump" aria-label="Open in Rules" title="Open in Rules" onClick={onJump}>{'\u2197'}</button>}
      </div>
      {open && <div className="dz-tr-body dz-form">{children}</div>}
    </li>
  )
}

function MoveLine({ a, open, onToggle, update }: { a: ActionDef; open: boolean; onToggle: () => void; update: Update }) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const summary = useActionSummary(def, a).does
  const block = (() => { const o = ownerOf(def, a.id); return o?.kind.startsWith('verb.') ? blockById(def, o.blockId) : undefined })()
  const index = def.actions.findIndex(x => x.id === a.id)
  return (
    <Line text={`${a.label || a.id} \u2014 ${summary}`} open={open} onToggle={onToggle} onJump={() => ws.select({ kind: 'action', id: a.id })}>
      {block ? <VerbBlock block={block} /> : <MoveCard def={def} index={index} update={update} readOnly={readOnly} />}
    </Line>
  )
}

function RuleLine({ r, open, onToggle, update }: { r: RuleDef; open: boolean; onToggle: () => void; update: Update }) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const said = useSaidScript(def, r.do, d => envForRule(d, r))
  const text = `${useRuleTitle(def, r.id)} \u2014 ${sayScript(said)}`
  return (
    <Line text={text} open={open} onToggle={onToggle} onJump={() => ws.select({ kind: 'rule', id: r.id })}>
      <RuleSentenceView def={def} index={(def.rules ?? []).findIndex(x => x.id === r.id)} update={update} readOnly={readOnly} />
    </Line>
  )
}

interface Plus { entries: MenuEntry[]; run: (id: string) => void }

/** A list with its "+": picking an entry adds a line, and that new line opens. */
function Section({ title, keys, line, plus }: { title: string; keys: string[]; line: (key: string, open: boolean, toggle: () => void) => ReactNode; plus: Plus }) {
  const ws = useWorkshop()
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const armed = useRef(false)
  const sig = keys.join('\n')
  const seen = useRef(new Set(keys))
  const body = useRef<HTMLUListElement>(null)
  // A chip on the Rules page sends you here with its line open.
  useEffect(() => {
    const want = ws.line.open
    if (want && keys.includes(want)) { setOpen(want); setAll(true) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.line.open, sig])
  // After "+", the line that appeared opens, and focus goes to its first field.
  useEffect(() => {
    const fresh = keys.find(k => !seen.current.has(k))
    seen.current = new Set(keys)
    if (!armed.current || !fresh) return
    armed.current = false
    setOpen(fresh); setAll(true)
    window.setTimeout(() => body.current?.querySelector<HTMLElement>('[data-open] .dz-tr-body input, [data-open] .dz-tr-body select, [data-open] .dz-tr-body textarea, [data-open] .dz-tr-body button')?.focus(), 60)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])
  const shown = all ? keys : keys.slice(0, SHOWN)
  return (
    <section className="dz-tr-list" aria-label={title}>
      <div className="dz-tr-head">
        <h3 className="dz-dr-head">{title}</h3>
        {!ws.readOnly && plus.entries.length > 0 && (
          <button type="button" className="dz-icon-btn dz-tr-plus" aria-label={`Add to ${title}`} aria-haspopup="menu" title={`Add to ${title}`}
            onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setAt({ x: r.left, y: r.bottom + 4 }) }}>+</button>
        )}
      </div>
      {at && (
        <ActionMenu title={title} entries={plus.entries} at={at} plain onClose={() => setAt(null)} onPick={e => { setAt(null); armed.current = true; plus.run(e.id) }} />
      )}
      {keys.length > 0 && (
        <ul className="dz-tr-lines" ref={body}>
          {shown.map(k => <Fragment key={k}>{line(k, open === k, () => setOpen(open === k ? null : k))}</Fragment>)}
          {keys.length > shown.length && <li><button type="button" className="dz-tr-more" onClick={() => setAll(true)}>{keys.length - shown.length} more</button></li>}
        </ul>
      )}
    </section>
  )
}

/** A command made from a menu entry stays on the table: nothing is selected or jumped to, the new line opens in the list. */
const stay = (cmd: C.Cmd): C.Cmd => d => { const r = cmd(d); return r ? { ...r, select: undefined, focus: undefined } : null }

const objOf = (def: GameDefinition, t: Thing): { kind: ObjKind; id: string } => ({ kind: t.kind === 'piece' && dieSets(def).some(d => d.id === t.id) ? 'die' : (t.kind as ObjKind), id: t.id })

/** The game's start-up steps that name this thing, each one line; "+" adds a step the thing can do when the game starts. */
function Start({ thing, update }: { thing: Thing; update: Update }) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const env = useMemo(() => baseEnv(def), [def])
  const { src, edit } = useSource(def.setup, 'script', v => update(d => ({ ...d, setup: v as Script | undefined })), true)
  const entries = useMemo(() => startOf(def, objOf(def, thing)), [def, thing])
  if (src.state !== 'ready') return null
  const steps = src.node as Stmt[]
  const mine = steps.flatMap((st, i) => (namesIn(st).has(thing.id) ? [i] : []))
  if (mine.length === 0 && entries.length === 0) return null
  const plus: Plus = {
    entries: entries.map(e => ({ id: e.id, label: e.label, group: 'add' as const })),
    run: id => { const st = entries.find(e => e.id === id)?.make?.(); if (st) edit(st.op === 'do' && st.fn === 'shuffle' ? [st, ...steps] : [...steps, st]) },
  }
  return (
    <Section title="At start…" plus={plus} keys={mine.map(String)}
      line={(k, open, toggle) => {
        const i = Number(k)
        const st = steps[i]
        if (!st) return null
        return (
          <Line text={sayStep(st, env)} open={open} onToggle={toggle} onJump={() => ws.select(GAME, 'setup')}>
            <StepList steps={[st]} env={env} ro={readOnly} add={false} onChange={next => edit([...steps.slice(0, i), ...next, ...steps.slice(i + 1)])} />
          </Line>
        )
      }} />
  )
}

export function ThingRules({ thing, update }: { thing: Thing; update: Update }) {
  const ws = useWorkshop()
  const { def } = ws
  const { moves, rules } = useMemo(() => touching(def, thing), [def, thing])
  const can = useMemo(() => canDoOf(def, objOf(def, thing)), [def, thing])
  const events = useMemo(() => eventsOf(def, objOf(def, thing)), [def, thing])
  const keys = useMemo(() => stateKeys(def, thing), [def, thing])
  const showChanges = thing.kind === 'piece' || thing.kind === 'place' || thing.kind === 'board'
  const entry = (id: string, label: string, children?: MenuEntry[]): MenuEntry => ({ id, label, group: 'add', children })
  const canPlus: Plus = {
    entries: can.map(e => entry(e.id, e.label)),
    run: id => {
      const e = can.find(x => x.id === id)
      if (e?.verb) { const { kind, set } = e.verb; commitBlock(ws, `Add ${e.label}`, d => addBlock(d, kind, { ...set, ...(ws.stageHint ? { stage: ws.stageHint } : {}) })) }
      else if (e?.step) { const step = e.step; ws.commit(`Add ${e.label}`, stay(d => C.addMoveWith(d, step, ws.stageHint))) }
    },
  }
  const whenPlus: Plus = {
    entries: [
      ...events.map(e => entry(e.id, e.phrase)),
      ...(showChanges ? [keys.length > 1 ? entry('changes', 'A value of it changes', keys.map(k => entry(`changes:${k}`, k))) : entry('changes', 'A value of it changes')] : []),
    ],
    run: id => {
      const e = events.find(x => x.id === id)
      if (e) { ws.commit(e.phrase, stay(e.run)); return }
      if (id === 'changes' || id.startsWith('changes:')) ws.commit('A value changes', stay(d => whenChanges(d, thing, id.slice(8) || undefined)))
    },
  }
  return (
    <div className="dz-tr">
      <Section title="Players can…" plus={canPlus} keys={moves.map(a => a.id)}
        line={(k, open, toggle) => { const a = moves.find(x => x.id === k); return a ? <MoveLine a={a} open={open} onToggle={toggle} update={update} /> : null }} />
      <Section title="When…" plus={whenPlus} keys={rules.map(r => r.id)}
        line={(k, open, toggle) => { const r = rules.find(x => x.id === k); return r ? <RuleLine r={r} open={open} onToggle={toggle} update={update} /> : null }} />
      {(thing.kind === 'place' || thing.kind === 'value') && <Start thing={thing} update={update} />}
    </div>
  )
}
