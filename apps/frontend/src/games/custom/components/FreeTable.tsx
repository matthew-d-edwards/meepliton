import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent } from 'react'
import styles from '../styles.module.css'
import free from './free.module.css'
import { buildBlocks } from '../widgets/blocks'
import { BlocksContext, ModelContext } from '../widgets/context'
import type { LiveWidget } from '../widgets/context'
import { coverOf } from '../widgets/cover'
import { layoutForStage } from '../widgets/grid'
import type { LayoutName } from '../widgets/grid'
import { WIDGET_COMPONENTS } from '../widgets'
import { resolveLayout } from '../widgets/layout'
import { readingOrder } from '../widgets/order'
import type { TableWidgets } from '../widgets/useWidgets'
import type { TableModel } from '../useTableModel'
import { TableSettingsButton } from './TableSettingsButton'
import { Tray } from './Tray'

/** The stage's width decides the layout: phone grid under 43.75rem, wide grid from there. */
function useStageLayout() {
  const ref = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<LayoutName>(() => (typeof window === 'undefined' ? 'wide' : layoutForStage(window.innerWidth)))
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      const w = el.clientWidth
      if (w > 0) setLayout(layoutForStage(w, rem))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('resize', measure)
    return () => { ro.disconnect(); window.removeEventListener('resize', measure) }
  }, [])
  return { ref, layout }
}

/** Shared boards and zones that are shown but that no widget names (an expansion, hand-edited JSON): placed at the end. */
function withStrays(widgets: LiveWidget[], tw: TableWidgets): LiveWidget[] {
  const named = new Set<string>()
  for (const w of widgets) {
    if ((w.type === 'board' || w.type === 'zone') && w.of) named.add(w.of)
    if (w.type === 'tabs') for (const id of w.show ?? []) named.add(id)
  }
  const strays: LiveWidget[] = []
  for (const b of tw.inventory.boards) if (!named.has(b.id)) strays.push({ id: `auto:${b.id}`, type: 'board', of: b.id })
  for (const z of tw.inventory.zones) if (!named.has(z.id)) strays.push({ id: `auto:${z.id}`, type: 'zone', of: z.id })
  return strays.length === 0 ? widgets : [...widgets, ...strays]
}

interface Props {
  model: TableModel
  table: TableWidgets
}

/** The played table: only the widgets in the layout, on a 24-column grid (8 on a phone), plus the tray when play needs it. */
export function FreeTable({ model: m, table }: Props) {
  const { ref, layout } = useStageLayout()
  const list = useMemo(() => withStrays(table.widgets, table), [table])
  const placed = useMemo(
    () => resolveLayout(list, layout, { sizeOf: table.sizeOf, phonePreferred: table.phonePreferred }).placed,
    [list, layout, table.sizeOf, table.phonePreferred],
  )
  const ordered = useMemo(() => readingOrder(placed), [placed])
  const cover = useMemo(() => coverOf(placed), [placed])
  const blocks = buildBlocks(m)

  const stageEl = () => m.stageRef.current
  const focusIn = (selector: string): boolean => {
    const el = stageEl()?.querySelector<HTMLElement>(selector)
    if (!el) return false
    el.focus()
    return true
  }
  const toActions = (e: MouseEvent | KeyboardEvent) => {
    e.preventDefault()
    if (focusIn('[data-skip="actions"]')) return
    if (focusIn('[data-actionable="true"]')) return
    focusIn('[data-widget]')
  }
  const toHand = (e: MouseEvent | KeyboardEvent) => {
    e.preventDefault()
    if (!focusIn('[data-seat="me"]')) focusIn('[data-widget]')
  }

  return (
    <ModelContext.Provider value={m}>
      <BlocksContext.Provider value={blocks}>
        <div className={free.chrome}>
          <div className={free.skips}>
            <a href="#actions" className={styles.skipLink} onClick={toActions}>Skip to actions</a>
            <a href="#hand" className={styles.skipLink} onClick={toHand}>Skip to your hand</a>
          </div>
          {m.me && !m.gameOver && (
            <TableSettingsButton
              askFirst={m.askFirst}
              onAskFirst={m.setAskFirst}
              shortcuts={m.shortcutsOn}
              onShortcuts={m.setShortcutsOn}
              legal={m.ordinary}
              canTakeBack={m.takeBackKey !== null}
            />
          )}
        </div>
        <div className={free.stage} ref={ref}>
          <div className={free.grid} data-layout={layout}>
            {ordered.map(o => {
              const C = WIDGET_COMPONENTS[o.widget.type]
              return C ? <C key={o.widget.id} def={o.widget as LiveWidget} place={{ rect: o.rect, ariaHidden: o.ariaHidden, layout }} /> : null
            })}
          </div>
        </div>
        <Tray model={m} blocks={blocks} cover={cover} />
      </BlocksContext.Provider>
    </ModelContext.Provider>
  )
}
