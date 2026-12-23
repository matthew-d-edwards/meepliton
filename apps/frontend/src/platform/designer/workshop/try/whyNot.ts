// Why a dimmed card cannot be played, from the move's own "Only if": "Needs the same suit or rank as 7♠", else that line in words.
import type { CustomView, Expr, GameDefinition } from '../../../../engine/types'
import { isRef, parseText, readMatchTop } from '../sentence/ast'
import { envForAction } from '../sentence/env'
import { HAND, sayCondBrief, spaced } from '../sentence/words'

export async function whyNot(def: GameDefinition, view: CustomView, card: string): Promise<string | null> {
  const zone = view.zones.find(z => z.cards?.some(c => c.id === card))?.id
  for (const a of def.actions) {
    if (!zone || !(a.params ?? []).some(p => String(p.from).includes(zone))) continue
    for (const r of a.require ?? []) {
      const node = typeof r.when === 'string' ? (await parseText(r.when, 'expr')).node as Expr | null : r.when
      if (node === null) continue
      const top = readMatchTop(node)
      const pile = top && isRef(top.place) ? view.zones.find(z => z.id === (top.place as { name: string }).name)?.cards : null
      const shown = top?.end === 'first' ? pile?.[0] : pile?.[pile.length - 1]
      if (top && shown) return `Needs the same ${top.cols.map(spaced).join(' or ')} as ${shown.label}`
      const words = sayCondBrief(node, envForAction(def, a))
      if (words !== HAND) return `Only if ${words}`
    }
  }
  return null
}
