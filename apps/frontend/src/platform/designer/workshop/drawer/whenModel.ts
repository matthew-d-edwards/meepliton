// The "When" row: a few tiles that each make the same rule the old menu item made, and a list of the rules a thing already has.
import type { GameDefinition } from '../../../../engine/types'
import { valueIds } from '../../../../engine/values'
import * as C from '../commands'
import { Thing, splitSpace, usesOf } from '../model'

export interface WhenTile {
  id: string
  label: string
  /** The old menu wording, shown as the tooltip. */
  title: string
  run: C.Cmd
}

/** The declared changeable values of a piece type, a place or a board. */
export function stateKeys(def: GameDefinition, t: Thing): string[] {
  const vars = t.kind === 'piece' ? def.components.find(x => x.id === t.id)?.vars
    : t.kind === 'place' ? def.zones.find(x => x.id === t.id)?.vars
    : t.kind === 'board' ? (def.boards ?? []).find(x => x.id === t.id)?.vars : undefined
  return valueIds(vars)
}

/** "Changes" for something with changeable values: the rule for one value. With none yet, it gives the thing a yes/no value first. */
export function whenChanges(def: GameDefinition, t: Thing, key?: string): C.CmdResult | null {
  let d = def
  let k = key ?? stateKeys(def, t)[0]
  if (!k) {
    const made = C.addDeclaredValue(def, t, 'toggle')
    if (!made) return null
    d = made.def
    k = stateKeys(d, t)[0]
    if (!k) return null
  }
  const r = C.whenWatched(d, `${t.id}.${k}`, `${t.id} ${k}`)
  return r
}

export function whenTiles(t: Thing, stage?: string): WhenTile[] {
  const id = t.id
  switch (t.kind) {
    case 'piece': return [
      { id: 'played', label: 'Played', title: 'When this is played', run: d => C.whenPlayed(d, id, stage) },
      { id: 'onlyIf', label: 'Play only if', title: 'Only allow playing this if', run: d => C.whenPlayed(d, id, stage, true) },
      { id: 'arrives', label: 'Arrives', title: 'When this arrives somewhere', run: d => C.whenPieceMoves(d, id, 'arrives') },
      { id: 'leaves', label: 'Leaves', title: 'When this leaves a place', run: d => C.whenPieceMoves(d, id, 'leaves') },
    ]
    case 'place': return [
      { id: 'arrives', label: 'Arrives', title: 'When something arrives here', run: d => C.whenPlaceChanges(d, id, 'arrives') },
      { id: 'leaves', label: 'Leaves', title: 'When something leaves here', run: d => C.whenPlaceChanges(d, id, 'leaves') },
    ]
    case 'space': {
      const [b, s] = splitSpace(id)
      const key = `${b}@${s}`
      return [
        { id: 'arrives', label: 'Lands on', title: 'When a piece lands on this space', run: d => ({ ...C.whenPlaceChanges(d, key, 'arrives'), message: `Added rule: when a piece lands on ${s}. Choose what happens.` }) },
        { id: 'leaves', label: 'Leaves', title: 'When a piece leaves this space', run: d => C.whenPlaceChanges(d, key, 'leaves') },
      ]
    }
    case 'value': return [
      { id: 'reaches', label: 'Reaches', title: 'When this reaches', run: d => C.whenValueChanges(d, id, true) },
      { id: 'changes', label: 'Changes', title: 'When this changes', run: d => C.whenValueChanges(d, id, false) },
    ]
    default: return []
  }
}

/** Rules that mention a thing, so a rule made from a tile is found again from the thing. */
export function rulesOf(def: GameDefinition, t: Thing): { id: string }[] {
  if (t.kind === 'space') {
    const [b, s] = splitSpace(t.id)
    return (def.rules ?? []).filter(r => JSON.stringify(r).includes(`${b}@${s}`)).map(r => ({ id: r.id }))
  }
  const seen = new Set<string>()
  const out: { id: string }[] = []
  for (const u of usesOf(def, t)) {
    if (u.thing.kind !== 'rule' || seen.has(u.thing.id)) continue
    seen.add(u.thing.id)
    out.push({ id: u.thing.id })
  }
  return out
}
