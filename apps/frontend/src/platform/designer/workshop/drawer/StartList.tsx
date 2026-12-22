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
import { SetupLine, Update, useSetup } from './Lines'
import { Section } from './Section'

export const objOf = (def: GameDefinition, t: Thing): { kind: ObjKind; id: string } => ({ kind: t.kind === 'piece' && dieSets(def).some(d => d.id === t.id) ? 'die' : (t.kind as ObjKind), id: t.id })

/** What the game's places and values can do at the start, one group for each. */
function gameStarts(def: GameDefinition): { group: string; label: string; starters: Starter<Stmt>[] }[] {
  const objs = [...def.zones.map(z => ({ kind: 'place' as const, id: z.id, label: zoneLabel(def, z.id) })), ...def.vars.map(v => ({ kind: 'value' as const, id: v.id, label: spaced(v.id) }))]
  return objs.map(o => ({ group: `${o.kind}:${o.id}`, label: o.label, starters: startOf(def, o) })).filter(g => g.starters.length > 0)
}

/** The start-up list: of `thing` when given, else of the whole game. A page that tracks the open line itself passes `open` and `toggle`, keyed `setup:{n}`. */
export function StartList({ update, thing, open, toggle }: { update: Update; thing?: Thing; open?: string | null; toggle?: (key: string) => void }) {
  const ws = useWorkshop()
  const { def } = ws
  const setup = useSetup(update)
  const groups = useMemo(() => (thing ? [{ group: '', label: '', starters: startOf(def, objOf(def, thing)) }] : gameStarts(def)), [def, thing])
  if (!setup) return null
  const { steps, edit } = setup
  const mine = steps.flatMap((st, i) => (!thing || namesIn(st).has(thing.id) ? [i] : []))
  const found = new Map<string, Starter<Stmt>>()
  const entries: MenuEntry[] = thing
    ? groups[0].starters.map(e => { found.set(e.id, e); return { id: e.id, label: e.label, group: 'add' as const } })
    : groups.map(g => ({ id: g.group, label: g.label, group: 'add' as const, children: g.starters.map(e => { found.set(`${g.group}:${e.id}`, e); return { id: `${g.group}:${e.id}`, label: e.label, group: 'add' as const } }) }))
  if (mine.length === 0 && (thing ? entries.length === 0 : ws.readOnly)) return null
  const plus = {
    entries,
    run: (id: string) => {
      const st = found.get(id)?.make?.()
      if (!st) return
      edit(st.op === 'do' && st.fn === 'shuffle' ? [st, ...steps] : [...steps, st])
      if (toggle) toggle(`setup:${st.op === 'do' && st.fn === 'shuffle' ? 0 : steps.length}`)
    },
  }
  return (
    <Section title={thing ? 'At start…' : 'Game start'} plus={plus} keys={mine.map(String)} limit={thing ? undefined : Infinity}
      line={(k, o, t) => <SetupLine setup={setup} i={Number(k)} open={toggle ? open === `setup:${k}` : o} onToggle={toggle ? () => toggle(`setup:${k}`) : t} onJump={thing ? () => ws.select(GAME, 'setup') : undefined} />} />
  )
}
