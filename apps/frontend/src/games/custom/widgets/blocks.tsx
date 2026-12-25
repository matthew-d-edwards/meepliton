import type { ZoneView as ZoneModel } from '../../../engine/types'
import { BoardView } from '../components/BoardView'
import { CountChip } from '../components/CountChip'
import { ZoneView } from '../components/ZoneView'
import { boardActionable, boardCount, effectiveMode, zoneActionable } from '../display'
import type { TableModel } from '../useTableModel'
import type { Block, BoardBlock, Blocks } from './context'

const NO_NAMES: ReadonlyMap<string, string[]> = new Map()

/** Every board and shared zone the player can see now, drawn once (a hidden one comes back while it can be chosen). */
export function buildBlocks(m: TableModel): Blocks {
  const { view, pickSel, picker, canAct, ask, zoneProps, shared } = m
  const copies: BoardBlock[] = []
  for (const b of view.boards) {
    const actionable = boardActionable(b, pickSel, picker.selectedIds)
    const mode = effectiveMode(b.display, actionable)
    if (mode === 'none') continue
    copies.push({
      id: b.id,
      owner: b.owner ?? null,
      label: b.label,
      actionable,
      node: mode === 'count'
        ? <CountChip label={b.label} count={boardCount(b)} />
        : <BoardView board={b} art={view.style.boards[b.id]} selectable={pickSel} selectedIds={picker.selectedIds} actionNames={canAct && !ask ? picker.actionNames : NO_NAMES} onPick={picker.pick} players={view.players} mini={b.owner != null && b.owner !== m.me?.id && !actionable} />,
    })
  }
  // By id, the viewer's own copy of a per-player board (a spectator sees the first).
  const boards = new Map<string, Block>()
  for (const c of copies) if (!boards.has(c.id) || c.owner === m.me?.id) boards.set(c.id, c)
  const zones = new Map<string, Block>()
  for (const z of shared) {
    zones.set(z.id, { label: z.label, actionable: zoneActionable(z, pickSel, picker.selectedIds), node: <ZoneView zone={z} {...zoneProps} /> })
  }
  return { boards, copies, zones }
}

/** The zones one player holds, with the same hiding rule. */
export function actionableIn(m: TableModel, zones: ZoneModel[]): boolean {
  return zones.some(z => zoneActionable(z, m.pickSel, m.picker.selectedIds))
}
