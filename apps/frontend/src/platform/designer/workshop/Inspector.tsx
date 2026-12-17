import { ReactNode, useId, useState } from 'react'
import type { GameDefinition } from '../../../engine/types'
import { DiagnosticList } from '../ui'
import { BoardFields, PieceTypeFields, ZoneFields } from '../tabs/PiecesTab'
import { ActionSentenceView, CalcSentenceView, RoutineSentenceView, RuleSentenceView, StageSentenceView, ValueSentenceView } from './RuleCards'
import { menuTriggerProps, useWorkshop } from './ctx'
import { KIND_WORD, Thing, indexOfThing, nameOf, splitSpace, thingKey, usesOf } from './model'
import { Icon, KindIcon } from './icons'
import { PowersEditor } from './PowerCards'
import { PromptSentenceView } from './PromptCards'
import { PieceSheet } from './sheet/PieceSheet'
import { readSheet } from './sheet/sheetModel'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

export function Fold({ title, count, defaultOpen = true, children }: { title: string; count?: number; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <section className="dz-fold">
      <h3 className="dz-fold-title">
        <button type="button" className="dz-fold-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
          <span aria-hidden="true">{open ? '\u25BE' : '\u25B8'}</span> {title}{count !== undefined ? ` (${count})` : ''}
        </button>
      </h3>
      {open && <div id={id} className="dz-fold-body">{children}</div>}
    </section>
  )
}

function UsedBy({ thing }: { thing: Thing }) {
  const ws = useWorkshop()
  const uses = usesOf(ws.def, thing)
  const rules = uses.filter(u => u.thing.kind === 'rule' || u.thing.kind === 'action')
  const others = uses.filter(u => !(u.thing.kind === 'rule' || u.thing.kind === 'action'))
  const list = (items: typeof uses): ReactNode => (
    <ul className="dz-uselist">
      {items.slice(0, 40).map((u, i) => (
        <li key={`${u.path}${i}`}>
          <button type="button" className="dz-use" onClick={() => ws.select(u.thing, u.path)}>
            <KindIcon kind={u.thing.kind} /><span className="dz-use-name">{nameOf(ws.def, u.thing)}</span>
            <code className="dz-use-snippet">{u.snippet}</code>
          </button>
        </li>
      ))}
    </ul>
  )
  return (
    <>
      <Fold title="Rules about this" count={rules.length} defaultOpen={rules.length > 0}>
        {rules.length === 0 ? <p className="dz-hint">No rules or actions mention {nameOf(ws.def, thing)} yet. Use the {'\u22EF'} menu to add one.</p> : list(rules)}
      </Fold>
      <Fold title="Where is this used?" count={others.length} defaultOpen={false}>
        {others.length === 0 ? <p className="dz-hint">Nothing else uses it.</p> : list(others)}
      </Fold>
    </>
  )
}

export function Inspector({ update, onClose }: { update: Update; onClose?: () => void }) {
  const ws = useWorkshop()
  const { def, selected: t } = ws
  const problems = ws.problems.get(thingKey(t)) ?? []
  const i = indexOfThing(def, t)
  const name = nameOf(def, t)

  let body: ReactNode = null
  if (t.kind === 'game' || t.kind === 'option') body = <p className="dz-hint">Pick a piece, place, rule or anything else in the section to see its details here. The game's own settings are in Start, Rules, Look and Share.</p>
  else if (i < 0 && t.kind !== 'space') body = <p className="dz-hint">This {KIND_WORD[t.kind]} no longer exists.</p>
  else {
    switch (t.kind) {
      case 'piece': body = <><PieceSheet def={def} index={i} update={update} readOnly={ws.readOnly} /><PowersEditor def={def} index={i} update={update} readOnly={ws.readOnly} /><Fold key={t.id} title="Advanced" defaultOpen={readSheet(def.components[i]) === null}><PieceTypeFields def={def} index={i} update={update} /></Fold></>; break
      case 'place': body = <ZoneFields def={def} index={i} update={update} />; break
      case 'board': body = <BoardFields def={def} index={i} update={update} />; break
      case 'space': {
        const bi = (def.boards ?? []).findIndex(b => b.id === splitSpace(t.id)[0])
        body = bi < 0 ? <p className="dz-hint">This space no longer exists.</p> : <><p className="dz-hint">Spaces are edited with their board. Move them, link them and name them here.</p><BoardFields def={def} index={bi} update={update} /></>
        break
      }
      case 'value': body = <ValueSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />; break
      case 'stage': body = <StageSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />; break
      case 'action': body = <ActionSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />; break
      case 'rule': body = <RuleSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />; break
      case 'prompt': body = <PromptSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />; break
      case 'routine': body = <RoutineSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />; break
      case 'calc': body = <CalcSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />; break
    }
  }
  return (
    <div className="dz-inspector-body">
      <header className="dz-inspector-head">
        <KindIcon kind={t.kind} />
        <div className="dz-inspector-titles">
          <p className="dz-kicker">{t.kind === 'game' ? 'The game' : `${KIND_WORD[t.kind][0].toUpperCase()}${KIND_WORD[t.kind].slice(1)}`}</p>
          <h2 className="dz-inspector-name" tabIndex={-1} id="dz-inspector-name">{name}</h2>
        </div>
        <button type="button" className="dz-icon-btn dz-tap" aria-label={`Actions for ${name}`} aria-haspopup="menu"
          onClick={e => { const r = e.currentTarget.getBoundingClientRect(); ws.openMenu(t, { x: r.left - 200, y: r.bottom }, e.currentTarget) }}
          {...(({ onKeyDown }) => ({ onKeyDown }))(menuTriggerProps(ws, t))}>{'\u22EF'}</button>
        {onClose && <button type="button" className="dz-icon-btn dz-tap dz-drawer-close" aria-label="Close details" title="Close details (Esc)" onClick={onClose}><Icon name="close" /></button>}
      </header>
      {problems.length > 0 && (
        <div className="dz-problems-here" role="group" aria-label="Problems with this">
          <p className="dz-kicker"><span aria-hidden="true">{'\u25B2'} </span>{problems.length} problem{problems.length === 1 ? '' : 's'} here</p>
          <DiagnosticList items={problems} />
        </div>
      )}
      <div className="dz-inspector-form dz-form">{body}</div>
      {t.kind !== 'game' && t.kind !== 'space' && <UsedBy thing={t} />}
    </div>
  )
}
