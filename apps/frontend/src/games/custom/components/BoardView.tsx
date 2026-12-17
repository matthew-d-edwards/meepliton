import { useId } from 'react'
import type { CSSProperties } from 'react'
import type { BoardView as BoardModel, SpaceView } from '../../../engine/types'
import styles from '../styles.module.css'
import { describeCard, Face } from './Cards'

interface Props {
  board: BoardModel
  selectable: ReadonlyMap<string, string>
  selectedIds: ReadonlySet<string>
  actionNames: ReadonlyMap<string, string[]>
  onPick: (id: string) => void
}

/** The id this space answers to when clicked: the space itself, else the first pickable piece on it. */
export function spaceTarget(
  space: SpaceView,
  selectable: ReadonlyMap<string, string>,
  selectedIds: ReadonlySet<string>,
): string | null {
  if (selectable.has(space.key) || selectedIds.has(space.key)) return space.key
  for (let i = space.cards.length - 1; i >= 0; i--) {
    const id = space.cards[i].id
    if (selectable.has(id) || selectedIds.has(id)) return id
  }
  return null
}

function spaceName(space: SpaceView): string {
  const where = `row ${space.row + 1}, column ${space.col + 1}`
  if (space.cards.length === 0) return `${where}, empty`
  const top = describeCard(space.cards[space.cards.length - 1])
  return space.cards.length > 1 ? `${where}, ${top} on top of ${space.cards.length} pieces` : `${where}, ${top}`
}

export function BoardView({ board, selectable, selectedIds, actionNames, onPick }: Props) {
  const headingId = useId()
  const rows: SpaceView[][] = []
  for (const s of board.spaces) (rows[s.row] ??= []).push(s)
  // Computed column count is the only inline value: CSS cannot derive it from the data.
  const gridVars = { '--cols': board.cols } as CSSProperties

  return (
    <section className={`${styles.zone} ${styles.boardZone}`} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.zoneHeading}>{board.label}</h3>
      <div className={styles.board} role="grid" aria-labelledby={headingId} style={gridVars}>
        {rows.map((cells, r) => (
          <div key={r} className={styles.boardRow} role="row">
            {cells.map(space => {
              const target = spaceTarget(space, selectable, selectedIds)
              const selected = target !== null && selectedIds.has(target)
              const top = space.cards[space.cards.length - 1]
              const dark = (space.row + space.col) % 2 === 1
              const cls = [
                styles.cell,
                dark ? styles.cellDark : '',
                target !== null ? styles.cellTarget : '',
                selected ? styles.cellSelected : '',
                target !== null && !selected && space.cards.length === 0 ? styles.cellEmptyTarget : '',
              ].join(' ')
              const inner = (
                <>
                  {top && <Face card={top} cell />}
                  {space.cards.length > 1 && <span className={styles.stackBadge} aria-hidden="true">{space.cards.length}</span>}
                </>
              )
              if (target === null) {
                return (
                  <div key={space.key} role="gridcell" className={styles.cellWrap} aria-label={spaceName(space)}>
                    <div className={cls}>{inner}</div>
                  </div>
                )
              }
              const actions = actionNames.get(target)?.join(' or ')
              const name = `${spaceName(space)}${selected ? ', selected' : actions ? `, ${actions}` : ''}`
              return (
                <div key={space.key} role="gridcell" className={styles.cellWrap}>
                  <button type="button" className={cls} aria-pressed={selected} aria-label={name} onClick={() => onPick(target)}>
                    {inner}
                  </button>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
}
