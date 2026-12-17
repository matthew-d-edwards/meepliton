// The command palette's catalogue (menus.ts) must keep every command the old pop-up menus offered. The fixture is the list of command ids
// every thing of the 18 example games had before the menus were taken off the screen; none may go missing.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../scripts/exampleGames'
import { buildMenu, MenuEntry } from './menus'
import { GAME, listThings } from './model'

const flat = (es: MenuEntry[], pre = ''): string[] => es.flatMap(e => [`${pre}${e.id}`, ...(e.children ? flat(e.children, `${pre}${e.id}/`) : [])])
const fixture = JSON.parse(readFileSync(new URL('./menus.catalogue.fixture.json', import.meta.url), 'utf8')) as { lists: string[][]; things: Record<string, number> }
const before: Record<string, string[]> = Object.fromEntries(Object.entries(fixture.things).map(([k, i]) => [k, fixture.lists[i]]))

describe('the command catalogue behind Ctrl+K', () => {
  const now: Record<string, string[]> = {}
  for (const [name, def] of loadExamples()) {
    now[`${name}|game`] = flat(buildMenu(def, GAME, {}))
    for (const r of listThings(def)) now[`${name}|${r.thing.kind}:${r.thing.id}`] = flat(buildMenu(def, r.thing, {}))
  }
  it('has an entry for every thing it had', () => { expect(Object.keys(now).sort()).toEqual(Object.keys(before).sort()) })
  it('lost no command id', () => {
    const lost: string[] = []
    for (const [k, ids] of Object.entries(before)) for (const id of ids) if (!(now[k] ?? []).includes(id)) lost.push(`${k} ${id}`)
    expect(lost).toEqual([])
  })
  it('lists the same ids in the same order', () => { expect(now).toEqual(before) })
})
