import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode, Ref } from 'react'
import css from './widgets.module.css'
import { fitOf } from './inventory'
import type { WidgetProps } from './context'
import { applyFit } from './fitPieces'

/** Default frame by type: most things sit plain on the table (they draw their own plate where they need one); the turn line and tabs get a panel. */
const PANEL = new Set(['turn', 'tabs'])

interface FrameProps extends WidgetProps {
  /** The accessible name (also the region's name). */
  name: string
  /** Visible heading text, when the widget has one of its own to show. */
  heading?: ReactNode
  /** False: the content already is one labelled region, so the frame is a plain box (no second landmark). */
  region?: boolean
  actionable?: boolean
  /** `me`: this widget holds the viewer's own things (skip link target). */
  mine?: boolean
  /** The box is only as tall as its content (up to its cell box): a panel that is mostly empty does not draw a big empty frame. */
  hug?: boolean
  /** The pop-out actions panel is open: the frame lifts above its neighbours. */
  raised?: boolean
  className?: string
  frameRef?: Ref<HTMLElement>
  children: ReactNode
}

/** One rectangle on the table grid: position from custom properties, panel or plain, scrolling or fitting. */
export function WidgetFrame({ def, place, name, heading, region = true, actionable = false, mine = false, hug = false, raised = false, className = '', frameRef, children }: FrameProps) {
  const { rect } = place
  const vars = { '--x': rect.x, '--y': rect.y, '--w': rect.w, '--h': rect.h } as CSSProperties
  const frame = def.frame ?? (PANEL.has(def.type) ? 'panel' : 'plain')
  const Tag = region ? 'section' : 'div'
  return (
    <Tag
      ref={frameRef as Ref<HTMLDivElement> | undefined}
      className={`${css.widget} ${className}`}
      style={vars}
      aria-label={region ? (actionable ? `${name}, choose here` : name) : undefined}
      aria-hidden={place.ariaHidden ? true : undefined}
      tabIndex={-1}
      data-widget={def.type}
      data-widget-id={def.id}
      data-layer={def.layer}
      data-frame={frame}
      data-fit={fitOf(def)}
      data-actionable={actionable ? 'true' : undefined}
      data-seat={mine ? 'me' : undefined}
      data-raised={raised ? 'true' : undefined}
      data-hug={hug ? 'true' : undefined}
    >
      <div className={css.box}>
        {heading !== undefined && heading !== null && <h3 className={css.heading}>{heading}</h3>}
        {actionable && <span className={css.badge} aria-hidden="true">Choose</span>}
        {children}
      </div>
    </Tag>
  )
}

/**
 * Content that scrolls inside its box; it becomes a labelled tab stop only when something is out of view.
 * `pieces`: the box holds a place, so its pieces are sized to the room there is (see fitPieces).
 */
export function Scroll({ label, className = '', pieces = false, children }: { label: string; className?: string; pieces?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      if (pieces) applyFit(el)
      setOver(el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    const mo = new MutationObserver(measure)
    mo.observe(el, { childList: true, subtree: true, characterData: true })
    return () => { ro.disconnect(); mo.disconnect() }
  }, [pieces])
  return (
    <div
      ref={ref}
      className={`${css.content} ${css.scroll} ${pieces ? css.placeBox : ''} ${className}`}
      tabIndex={over ? 0 : undefined}
      role={over ? 'group' : undefined}
      aria-label={over ? `${label}, scrollable` : undefined}
    >
      {children}
    </div>
  )
}

/**
 * Content that is scaled or fitted to the box and never scrolls the page. A board inside is sized from the room left over
 * once its heading and zoom bar are counted (`--fit-h`, read by the board's own box), so a board never outgrows its cell box.
 */
export function Fit({ className = '', children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const apply = () => {
      // On a phone the box is as tall as the board (the stylesheet bounds it), so there is nothing to measure against.
      if (el.closest('[data-layout="phone"]')) { el.style.removeProperty('--fit-h'); return }
      const sec = el.firstElementChild
      const box = sec?.querySelector('[style*="--aspect"]')
      if (!(sec instanceof HTMLElement) || !(box instanceof HTMLElement)) { el.style.removeProperty('--fit-h'); return }
      // An opened stack panel is not board chrome: it must not shrink the board.
      const aside = Array.from(sec.querySelectorAll('[data-nofit]')).reduce((h, n) => h + n.getBoundingClientRect().height, 0)
      const chrome = sec.getBoundingClientRect().height - box.getBoundingClientRect().height - aside
      el.style.setProperty('--fit-h', `${Math.max(48, Math.floor(el.clientHeight - chrome - 2))}px`)
      // A board that cannot be shrunk to its box (small spaces on a touch screen) scrolls in it instead (the board's own zoom buttons stay).
      el.dataset.scroll = sec.scrollHeight > el.clientHeight + 2 ? 'true' : 'false'
    }
    apply()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    const sec = el.firstElementChild
    if (sec) ro.observe(sec)
    return () => ro.disconnect()
  }, [])
  return <div ref={ref} className={`${css.content} ${css.fit} ${className}`}>{children}</div>
}
