import { UseList, uniqueUses } from './UseList'
import { ReactNode, useEffect, useRef, useState } from 'react'
import type { GameDefinition } from '../../../engine/types'
import { DiagnosticList } from '../ui'
import { fieldId } from '../context'
import { PieceTypeFields } from '../tabs/PiecesTab'
import { CalcSentenceView, RoutineSentenceView, RuleSentenceView, StageSentenceView } from './RuleCards'
import { MoveEditor } from './drawer/Lines'
import { useWorkshop } from './ctx'
import * as C from './commands'
import { KIND_WORD, Thing, indexOfThing, nameOf, pathOfThing, sectionOf, splitSpace, thingKey, usesOf } from './model'
import { Icon, KindIcon } from './icons'
import { PowersEditor } from './PowerCards'
import { useRuleText } from './advanced'
import { PromptSentenceView } from './PromptCards'
import { PieceSheet } from './sheet/PieceSheet'
import { readSheet } from './sheet/sheetModel'
import { BoardTabs, SpaceTabs } from './drawer/BoardTabs'
import { DrawerTab, DrawerTabs } from './drawer/DrawerTabs'
import { LookTab } from './drawer/LookTab'
import { PieceExtras } from './drawer/PieceExtras'
import { PlaceDetails, PlaceWho } from './drawer/PlaceDetails'
import { ValueDetails } from './drawer/ValueDetails'
import { Fold } from './drawer/Fold'
import { ThingRules } from './drawer/ThingRules'
import { Glyph } from './drawer/Glyph'

export { Fold }

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

/** Every place that mentions this thing, in one fold. */
function UsedIn({ thing }: { thing: Thing }) {
  const ws = useWorkshop()
  const uses = usesOf(ws.def, thing)
  return (
    <Fold title="Used in" count={uniqueUses(uses).length} defaultOpen={false}>
      {uses.length === 0 ? <p className="dz-hint">None</p> : (
        <UseList def={ws.def} uses={uses} limit={40} onPick={u => ws.select(u.thing, u.path)} />
      )}
    </Fold>
  )
}

/** The name is a field: typing in it renames the thing, and every rule that mentions it follows. */
function NameField({ t, update }: { t: Thing; update: Update }) {
  const ws = useWorkshop()
  const sec = sectionOf(t.kind)
  const path = pathOfThing(ws.def, t)
  // A move is named in its own card (one field, at the top), so its heading here only reads.
  if (!sec || t.kind === 'space' || t.kind === 'action' || !path) return <h2 className="dz-inspector-name" tabIndex={-1} id="dz-inspector-name">{nameOf(ws.def, t)}</h2>
  const i = indexOfThing(ws.def, t)
  const list = ws.def[sec.root] as unknown as { id: string; label?: string }[]
  // A thing with a name of its own is renamed by that name; its id (which rules use) stays put and is never shown.
  const named = t.kind !== 'piece' && t.kind !== 'rule' && list[i] !== undefined && 'label' in list[i]
  const bad = !named && !/^[A-Za-z][A-Za-z0-9_]*$/.test(t.id)
  return (
    <input id={fieldId(`${path}.${named ? 'label' : 'id'}`)} className="dz-dr-namefield" type="text" value={named ? list[i].label ?? '' : t.id} readOnly={ws.readOnly} spellCheck={false} autoComplete="off"
      aria-label={`Name of this ${KIND_WORD[t.kind]}`} aria-invalid={bad || undefined} title={bad ? 'Start with a letter; then letters, digits and _' : undefined}
      onChange={e => update(d => ({ ...d, [sec.root]: (d[sec.root] as unknown as { id: string }[]).map((x, j) => (j === i ? { ...x, [named ? 'label' : 'id']: e.target.value } : x)) }))} />
  )
}

function Footer({ t }: { t: Thing }) {
  const ws = useWorkshop()
  if (t.kind === 'game' || t.kind === 'space') return null
  return (
    <>
      <UsedIn thing={t} />
      {!ws.readOnly && (
        <div className="dz-dr-foot">
          <button type="button" className="dz-quiet" title="Copy (Ctrl+D)" onClick={() => ws.commit('Duplicate', d => C.duplicateThing(d, t))}><Glyph name="copy" /> Copy</button>
          <span className="dz-dr-foot-spacer" />
          <button type="button" className="dz-quiet dz-dr-danger" title="Delete (Delete key)" onClick={() => { ws.requestDelete(t); window.setTimeout(() => document.querySelector<HTMLElement>('.dz-drawer .dz-dr-namefield, .dz-drawer .dz-drawer-close')?.focus(), 80) }}><Glyph name="trash" /> Delete</button>
        </div>
      )}
    </>
  )
}

function PieceTabs({ i, id, update }: { i: number; id: string; update: Update }) {
  const ws = useWorkshop()
  const { def } = ws
  const [adv, setAdv] = useState<boolean | undefined>(undefined)
  const ruleText = useRuleText()
  const set = def.components[i]
  // Powers are for what a piece does beyond the basics: out of the way until it has one or More > Rule text is on.
  const hasPower = Object.keys(set?.abilities ?? {}).length + Object.keys(set?.modifiers ?? {}).length + (set?.rules ?? []).length > 0
  const tabs: DrawerTab[] = [
    {
      id: 'sheet', label: 'Details', body: (
        <>
          <PieceSheet def={def} index={i} update={update} readOnly={ws.readOnly} />
          {(ruleText || hasPower) && <PowersEditor def={def} index={i} update={update} readOnly={ws.readOnly} />}
          <PieceExtras def={def} index={i} update={update} />
          <Fold key={id} title="Advanced" defaultOpen={readSheet(def.components[i]) === null} open={adv} onToggle={setAdv}><PieceTypeFields def={def} index={i} update={update} inDrawer /></Fold>
        </>
      ),
    },
    { id: 'look', label: 'Look', body: <LookTab tiles={[
      { label: 'Face', title: 'How it looks: plain, a picture with its name, or a full picture', req: { kind: 'faces', pieceId: id } },
      { label: 'Sheet', title: 'A different picture from one sheet for each piece', req: { kind: 'sheetUse', pieceId: id } },
    ]} /> },
  ]
  return <DrawerTabs kind="piece" label={`${id}: tabs`} tabs={tabs} />
}

function PlaceTabs({ i, id, update }: { i: number; id: string; update: Update }) {
  const ws = useWorkshop()
  const tabs: DrawerTab[] = [
    { id: 'details', label: 'Details', body: <PlaceDetails def={ws.def} index={i} update={update} /> },
    { id: 'look', label: 'Look', body: <LookTab tiles={[{ label: 'Mat', title: 'A picture behind it, such as a player mat', req: { kind: 'mat', placeId: id } }]} /> },
  ]
  return <DrawerTabs kind="place" label={`${id}: tabs`} tabs={tabs} />
}

/** What a place is called on its panel: the kind of place it is, never the engine's word for it. */
// What a place is called follows its layout, never whose it is: a hand made shared stays a hand.
const placeWord = (z: { scope?: string; layout?: string } | undefined): string => (z?.layout === 'fan' ? 'hand' : z?.layout === 'row' ? 'row' : z?.scope === 'player' ? 'area' : 'pile')

const RULE_KINDS: ReadonlySet<string> = new Set(['piece', 'place', 'board', 'space', 'value'])

export function Inspector({ update, onClose }: { update: Update; onClose?: () => void }) {
  const ws = useWorkshop()
  const { def, selected: t } = ws
  const problems = ws.problems.get(thingKey(t)) ?? []
  const i = indexOfThing(def, t)
  const key = thingKey(t)
  const head = useRef<HTMLElement>(null)
  // A different thing opens at its name, never part-way down the last one's fields.
  useEffect(() => { head.current?.closest('.dz-drawer')?.scrollTo({ top: 0 }) }, [key])

  let body: ReactNode = null
  if (t.kind === 'game' || t.kind === 'option') body = <p className="dz-hint">Nothing selected</p>
  else if (i < 0 && t.kind !== 'space') body = <p className="dz-hint">Removed</p>
  else {
    switch (t.kind) {
      case 'piece': body = <PieceTabs key={t.id} i={i} id={t.id} update={update} />; break
      case 'place': body = <PlaceTabs key={t.id} i={i} id={t.id} update={update} />; break
      case 'board': body = <BoardTabs key={t.id} def={def} index={i} update={update} />; break
      case 'space': {
        const bi = (def.boards ?? []).findIndex(b => b.id === splitSpace(t.id)[0])
        body = bi < 0 ? <p className="dz-hint">Removed</p> : <SpaceTabs key={t.id} def={def} boardIndex={bi} spaceId={t.id} />
        break
      }
      case 'value': body = <ValueDetails def={def} index={i} update={update} />; break
      case 'stage': body = <StageSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />; break
      case 'action': body = <MoveEditor id={t.id} update={update} />; break
      case 'rule': body = <RuleSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />; break
      case 'prompt': body = <PromptSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />; break
      case 'routine': body = <RoutineSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />; break
      case 'calc': body = <CalcSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />; break
    }
  }
  const word = t.kind === 'place' ? placeWord(def.zones.find(z => z.id === t.id)) : KIND_WORD[t.kind]
  const kind = t.kind === 'game' ? 'The game' : `${word[0].toUpperCase()}${word.slice(1)}`
  return (
    <div className="dz-inspector-body">
      <header ref={head} className="dz-inspector-head">
        <KindIcon kind={t.kind} />
        <div className="dz-inspector-titles">
          <p className="dz-kicker">{kind}</p>
          <NameField t={t} update={update} />
        </div>
        {onClose && <button type="button" className="dz-icon-btn dz-tap dz-drawer-close" aria-label="Close details" title="Close details (Esc)" onClick={onClose}><Icon name="close" /></button>}
      </header>
      {t.kind === 'place' && i >= 0 && <PlaceWho key={`who-${t.id}`} def={def} index={i} update={update} />}
      {RULE_KINDS.has(t.kind) && i >= 0 && <ThingRules key={thingKey(t)} thing={t} update={update} />}
      {problems.length > 0 && (
        <div className="dz-problems-here" role="group" aria-label="Problems with this">
          <p className="dz-kicker"><span aria-hidden="true">{'\u25B2'} </span>{problems.length} problem{problems.length === 1 ? '' : 's'} here</p>
          <DiagnosticList items={problems} />
        </div>
      )}
      <div className="dz-inspector-form dz-form">{body}</div>
      <Footer t={t} />
    </div>
  )
}
