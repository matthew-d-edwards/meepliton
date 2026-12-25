import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent } from 'react'
import type { WidgetDef, WidgetRect } from '../../../engine/types'
import styles from '../styles.module.css'
import free from './free.module.css'
import { nameOf, settle } from '../widgets/arrange'
import type { Arrange } from '../widgets/arrange'
import { buildBlocks } from '../widgets/blocks'
import { BlocksContext, ClaimContext, ModelContext, claimedBy } from '../widgets/context'
import { StripContext } from '../widgets/context'
import type { LiveWidget } from '../widgets/context'
import { SCREEN_ROWS } from '../widgets/derive'
import { coverOf } from '../widgets/cover'
import { layoutForStage } from '../widgets/grid'
import type { LayoutName } from '../widgets/grid'
import { WIDGET_COMPONENTS } from '../widgets'
import { resolveLayout } from '../widgets/layout'
import { readingOrder } from '../widgets/order'
import type { Placed } from '../widgets/order'
import type { TableWidgets } from '../widgets/useWidgets'
import type { TableModel } from '../useTableModel'
import { Handles } from './Handles'
import { TableSettingsButton } from './TableSettingsButton'
import { Tray } from './Tray'

/**
 * The stage's width decides the layout: phone grid under 43.75rem, wide grid from there. On a page of its own the wide
 * grid also fits a screenful of rows into the window's height (`--room-h`), so a table is seen whole.
 */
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
      if (el.closest('[data-embedded]')) el.style.removeProperty('--room-h')
      else el.style.setProperty('--room-h', `${Math.max(320, window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - 8 - (el.parentElement?.querySelector('[data-about]') ? 44 : 0))}px`)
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
  /** Set while a designer arranges the table: every widget gets a handle, and play is switched off under them. */
  arrange?: Arrange
}

/** The played table: only the widgets in the layout, on a 24-column grid (8 on a phone), plus the tray when play needs it. */
export function FreeTable({ model: m, table, arrange }: Props) {
  const { ref, layout } = useStageLayout()
  const noLog = m.bare && !arrange && m.view.log.length === 0
  const list = useMemo(() => withStrays(table.widgets, table).filter(w => !(noLog && w.type === 'log')), [table, noLog])
  const { placed: settled, custom } = useMemo(
    () => resolveLayout(list, layout, { sizeOf: table.sizeOf, phonePreferred: table.phonePreferred }),
    [list, layout, table.sizeOf, table.phonePreferred],
  )
  // While a widget is dragged, and until the game answers with the new arrangement, the table shows where things would go.
  const [draft, setDraft] = useState<Map<string, WidgetRect> | null>(null)
  useEffect(() => setDraft(null), [settled])
  const placed = useMemo(() => (draft ? settled.map(p => ({ ...p, rect: draft.get(p.widget.id) ?? p.rect })) : settled), [settled, draft])
  // A picture's file is known to the definition, not to the view: whoever arranges keeps their own copy of everything but the places.
  const send = (rects: ReadonlyMap<string, WidgetRect | 'hide'>) =>
    arrange?.onChange(layout, list.map(({ imageRef: _, ...w }): WidgetDef => ({ ...w, [layout]: rects.get(w.id) ?? 'hide' })))
  const names = useMemo(() => {
    const labels = new Map<string, string>()
    for (const z of m.view.zones) labels.set(z.id, z.label)
    for (const p of m.view.players) for (const v of p.vars) labels.set(v.id, v.label)
    for (const v of m.view.globals) labels.set(v.id, v.label)
    return labels
  }, [m.view])
  const ordered = useMemo(() => readingOrder(placed), [placed])
  const claims = useMemo(() => claimedBy(placed.map(p => p.widget)), [placed])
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

  const draw = (o: Placed & { ariaHidden: boolean }) => {
    const C = WIDGET_COMPONENTS[o.widget.type]
    return C ? <C key={o.widget.id} def={o.widget as LiveWidget} place={{ rect: o.rect, ariaHidden: o.ariaHidden, layout }} /> : null
  }
  const rows = Math.max(SCREEN_ROWS, ...placed.map(p => p.rect.y + p.rect.h - 1))
  // The gear rides in the strip of moves; a table without one keeps it above the grid.
  const gear = m.me && !m.gameOver && !m.bare ? (
    <TableSettingsButton askFirst={m.askFirst} onAskFirst={m.setAskFirst} shortcuts={m.shortcutsOn} onShortcuts={m.setShortcutsOn} legal={m.ordinary} canTakeBack={m.takeBackKey !== null} />
  ) : null
  const inStrip = placed.some(p => p.widget.type === 'actions')
  const turnShown = placed.some(p => p.widget.type === 'turn')
  const strip = useMemo(() => ({ gear: inStrip ? gear : null, turn: !turnShown }), [inStrip, turnShown, gear]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <ModelContext.Provider value={m}>
      <BlocksContext.Provider value={blocks}>
        <ClaimContext.Provider value={claims}>
        <div className={free.chrome}>
          <div className={free.skips}>
            <a href="#actions" className={styles.skipLink} onClick={toActions}>Skip to actions</a>
            <a href="#hand" className={styles.skipLink} onClick={toHand}>Skip to your pieces</a>
          </div>
          {!inStrip && gear}
        </div>
        <StripContext.Provider value={strip}>
          <div className={free.stage} ref={ref}>
            <div className={free.grid} data-layout={layout} data-arrange={arrange ? '' : undefined} data-custom={custom ? '' : undefined} data-strip={placed.some(p => p.widget.type === 'actions' && p.rect.y === 1 && p.rect.h === (layout === 'phone' ? 2 : 1)) ? '' : undefined} style={{ ['--rows' as string]: arrange ? rows + 2 : rows }}>
              {arrange ? <div className={free.under} {...{ inert: '' }}>{ordered.map(draw)}</div> : ordered.map(draw)}
              {arrange && (
                <Handles handles={ordered.map(o => ({ id: o.widget.id, name: nameOf(o.widget, table.inventory, names), rect: o.rect }))}
                  onPlace={(id, rect, done) => { const next = settle(settled, id, rect, layout); setDraft(next); if (done) send(next) }}
                  onHide={id => send(new Map<string, WidgetRect | 'hide'>([...settled.map(p => [p.widget.id, p.rect] as const), [id, 'hide']]))} />
              )}
            </div>
          </div>
        </StripContext.Provider>
        <Tray model={m} blocks={blocks} cover={cover} />
        </ClaimContext.Provider>
      </BlocksContext.Provider>
    </ModelContext.Provider>
  )
}
