// What a thing is in: two short lists, "Players can…" (moves that use it) and "When…" (rules that react to it). They are a filtered view
// of the game's one list of moves and rules; a line opens in place with the same editor the Rules page uses.
import { Fragment, ReactNode, useMemo, useState } from 'react'
import type { ActionDef, GameDefinition, RuleDef } from '../../../../engine/types'
import { VerbBlock } from '../blocks/VerbBlock'
import { blockById } from '../blocks/blockModel'
import { ownerOf, touching } from '../blocks/movesOf'
import { useWorkshop } from '../ctx'
import { Thing } from '../model'
import { MoveCard } from '../rules/MoveCard'
import { choiceOf, eventPhrase, readEvent } from '../rules/events'
import { RuleSentenceView } from '../RuleCards'
import { sayScript, useActionSummary, useSaidScript } from '../RuleCard'
import { envForRule } from '../sentence/env'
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
  const text = useActionSummary(def, a).does
  const block = (() => { const o = ownerOf(def, a.id); return o?.kind.startsWith('verb.') ? blockById(def, o.blockId) : undefined })()
  const index = def.actions.findIndex(x => x.id === a.id)
  return (
    <Line text={text} open={open} onToggle={onToggle} onJump={() => ws.select({ kind: 'action', id: a.id })}>
      {block ? <VerbBlock block={block} /> : <MoveCard def={def} index={index} update={update} readOnly={readOnly} />}
    </Line>
  )
}

function RuleLine({ r, open, onToggle, update }: { r: RuleDef; open: boolean; onToggle: () => void; update: Update }) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const said = useSaidScript(def, r.do, d => envForRule(d, r))
  const text = `${eventPhrase(def, choiceOf(readEvent(def, r)))}: ${sayScript(said)}`
  return (
    <Line text={text} open={open} onToggle={onToggle} onJump={() => ws.select({ kind: 'rule', id: r.id })}>
      <RuleSentenceView def={def} index={(def.rules ?? []).findIndex(x => x.id === r.id)} update={update} readOnly={readOnly} />
    </Line>
  )
}

function Section({ title, lines }: { title: string; lines: { key: string; node: (open: boolean, toggle: () => void) => ReactNode }[] }) {
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const shown = all ? lines : lines.slice(0, SHOWN)
  return (
    <section className="dz-tr-list" aria-label={title}>
      <h3 className="dz-dr-head">{title}</h3>
      {lines.length > 0 && (
        <ul className="dz-tr-lines">
          {shown.map(l => <Fragment key={l.key}>{l.node(open === l.key, () => setOpen(open === l.key ? null : l.key))}</Fragment>)}
          {lines.length > shown.length && <li><button type="button" className="dz-tr-more" onClick={() => setAll(true)}>{lines.length - shown.length} more</button></li>}
        </ul>
      )}
    </section>
  )
}

export function ThingRules({ thing, update }: { thing: Thing; update: Update }) {
  const { def } = useWorkshop()
  const { moves, rules } = useMemo(() => touching(def, thing), [def, thing])
  return (
    <div className="dz-tr">
      <Section title="Players can…" lines={moves.map(a => ({ key: a.id, node: (open, toggle) => <MoveLine a={a} open={open} onToggle={toggle} update={update} /> }))} />
      <Section title="When…" lines={rules.map(r => ({ key: r.id, node: (open, toggle) => <RuleLine r={r} open={open} onToggle={toggle} update={update} /> }))} />
    </div>
  )
}
