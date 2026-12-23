// The game's start-up steps as one list, on a thing's panel ("At start…", only the steps that name it) and on the Rules page ("Game start", all of
// them). Both add through the same menu: what each thing can do when the game starts.
import { useMemo } from 'react'
import type { GameDefinition, Stmt } from '../../../../engine/types'
import { namesIn } from '../blocks/movesOf'
import { useWorkshop } from '../ctx'
import type { MenuEntry } from '../menus'
import { GAME, Thing } from '../model'
import { zoneLabel } from '../sentence/env'
import { ObjKind, Starter, dieSets, startOf } from '../sentence/objectMenu'
import { spaced } from '../sentence/words'
import { StartOn, pieceTotal, startOn, startOns } from '../boardEdit/placing'
import { SetupLine, Update, useSetup } from './Lines'
import { Section } from './Section'
import { addCmd } from '../palette/items'
import { stay } from '../rules/addMove'
import { StartValue, currentStart, setStart, startOptions } from './startWith'

export const objOf = (def: GameDefinition, t: Thing): { kind: ObjKind; id: string } => ({ kind: t.kind === 'piece' && dieSets(def).some(d => d.id === t.id) ? 'die' : (t.kind as ObjKind), id: t.id })

/** A space with no label: a track space 0 is "space 1", a grid space "2,0" is "row 3, column 1". */
export const spaceWord = (id: string): string => {
  const g = /^(\d+),(\d+)$/.exec(id)
  return g ? `row ${Number(g[1]) + 1}, column ${Number(g[2]) + 1}` : `space ${Number(id) + 1 || id}`
}

/** "Each player gets 1 piece on space 1": a piece starting on a board's first space. The board is named when the game has several. */
function onLine(def: GameDefinition, s: StartOn): string {
  const b = (def.boards ?? []).find(x => x.id === s.board)
  const space = (b?.spaces ?? []).find(x => x.id === s.space)?.label ?? spaceWord(s.space)
  const where = (def.boards ?? []).length > 1 ? `${space} of ${b?.label || spaced(s.board)}` : space
  const c = def.components.find(x => x.id === s.piece)
  const n = c ? pieceTotal(c) : 1
  return `${c?.scope === 'player' ? 'Each player gets' : 'Put'} ${n} ${spaced(s.piece)}${n === 1 ? '' : 's'} on ${where}`
}

/** What the game's places and values can do at the start, one group for each. */
function gameStarts(def: GameDefinition): { group: string; label: string; starters: Starter<Stmt>[] }[] {
  const objs = [...def.zones.map(z => ({ kind: 'place' as const, id: z.id, label: zoneLabel(def, z.id) })), ...dieSets(def).map(d => ({ kind: 'die' as const, id: d.id, label: spaced(d.id) })), ...def.vars.map(v => ({ kind: 'value' as const, id: v.id, label: spaced(v.id) }))]
  return objs.map(o => ({ group: `${o.kind}:${o.id}`, label: o.label, starters: startOf(def, o) })).filter(g => g.starters.length > 0)
}

/** The start-up list: of `thing` when given, else of the whole game. A page that tracks the open line itself passes `open` and `toggle`, keyed `setup:{n}`. */
export function StartList({ update, thing, open, toggle }: { update: Update; thing?: Thing; open?: string | null; toggle?: (key: string) => void }) {
  const ws = useWorkshop()
  const { def } = ws
  const setup = useSetup(update)
  // Cards start in a pile, and "Deal" is the pile's: it is offered from the cards too.
  const pile = thing?.kind === 'piece' ? def.zones.find(z => z.scope === 'shared' && z.id === def.components.find(c => c.id === thing.id)?.zone && z.id !== 'table') : undefined
  const groups = useMemo(() => (thing ? [{ group: '', label: '', starters: startOf(def, pile ? { kind: 'place', id: pile.id } : objOf(def, thing)) }] : gameStarts(def)), [def, thing, pile])
  if (!setup) return null
  const { steps, edit } = setup
  // A piece starts in the place it is made in; the steps that take it from there are its own.
  const home = thing?.kind === 'piece' ? def.components.find(c => c.id === thing.id)?.zone : undefined
  const mine = steps.flatMap((st, i) => (!thing || namesIn(st).has(thing.id) || (home !== undefined && namesIn(st).has(home)) ? [i] : []))
  const found = new Map<string, Starter<Stmt>>()
  const ons = startOns(def, thing ? (thing.kind === 'piece' ? thing.id : '') : undefined)
  // A hand starts with pieces from a pile, dealt to each player: the same step the pile's menu writes, one entry for each pile.
  const place = thing?.kind === 'place' ? def.zones.find(z => z.id === thing.id && z.scope === 'player') : undefined
  const cur = place ? currentStart(def, steps, place.id) : null
  const startEntries = place && cur ? startOptions(def, place.id, cur.value).filter(o => o.value !== '' && o.value !== cur.value && o.value !== '$deck') : []
  const onEntry = (s: StartOn): MenuEntry => ({ id: `on:${s.piece}:${s.board}`, label: onLine(def, s), group: 'add' as const })
  // A game with nothing on the table yet: the "+" offers what to put there first.
  const makes: MenuEntry[] = [['deck', 'Deck'], ['pile', 'Pile'], ['hand', 'Hand']].map(([id, label]) => ({ id: `make:${id}`, label: `Add a ${label.toLowerCase()}`, group: 'add' as const }))
  const entries: MenuEntry[] = thing
    ? [...startEntries.map(o => ({ id: `start:${o.value}`, label: `Start with ${o.label}`, group: 'add' as const })), ...groups[0].starters.map(e => { found.set(e.id, e); return { id: e.id, label: e.label, group: 'add' as const } }), ...ons.map(onEntry)]
    : [...groups.map(g => ({ id: g.group, label: g.label, group: 'add' as const, children: g.starters.map(e => { found.set(`${g.group}:${e.id}`, e); return { id: `${g.group}:${e.id}`, label: e.label, group: 'add' as const } }) })), ...ons.map(onEntry)]
  if (mine.length === 0 && (thing ? entries.length === 0 : ws.readOnly)) return null
  const plus = {
    entries: entries.length > 0 ? entries : makes,
    run: (id: string) => {
      if (id.startsWith('make:')) { ws.commit(`Add a ${id.slice(5)}`, stay(addCmd(id.slice(5)))); return }
      if (id.startsWith('start:') && place) {
        const value = id.slice(6) as StartValue
        ws.commit('Change what it starts with', d => ({ def: setStart(d, steps, place.id, value, place.scope === 'player' ? 5 : 1), message: 'Changed what it starts with.' }))
        return
      }
      const on = ons.find(x => onEntry(x).id === id)
      if (on) {
        ws.commit(onLine(def, on), d => { const r = startOn(d, on); return 'error' in r ? null : { def: r.def, message: r.message } })
        return
      }
      const made = found.get(id)
      const st = made?.make?.()
      if (!made || !st) return
      // A line that needs a thing the game lacks (a Hand to deal to) adds it in the same step.
      if (made.ensure) { const add = made.ensure; ws.commit('Deal', d => ({ def: { ...add(d), setup: [...steps, st] }, message: 'Added the deal. Also: a Hand for each player.' })) }
      else edit(st.op === 'do' && st.fn === 'shuffle' ? [st, ...steps] : [...steps, st])
      if (toggle) toggle(`setup:${st.op === 'do' && st.fn === 'shuffle' ? 0 : steps.length}`)
    },
  }
  return (
    <Section title={thing ? 'At start…' : 'Game start'} focus={thing ? undefined : 'pseudo:setup'} plus={plus} keys={mine.map(String)} limit={thing ? undefined : Infinity}
      line={(k, o, t) => <SetupLine setup={setup} i={Number(k)} open={toggle ? open === `setup:${k}` : o} onToggle={toggle ? () => toggle(`setup:${k}`) : t} onJump={thing ? () => ws.select(GAME, 'setup') : undefined} />} />
  )
}
