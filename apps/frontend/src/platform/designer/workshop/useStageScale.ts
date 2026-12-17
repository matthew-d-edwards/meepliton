import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useMediaQuery } from '../ui'

/** How big the table is drawn: 'fit' fills the space, a number is a zoom (scrolls inside its frame). */
export type TableZoom = 'fit' | number
export const TABLE_ZOOMS: TableZoom[] = ['fit', 1, 1.25, 1.5, 2]
/** The renderer's own root is at most 1400px wide, so a wider stage would only add empty space. */
const MAX_STAGE_W = 1440

interface Options {
  zoom: TableZoom
  /** Smallest scale 'fit' will use; a taller table then scrolls inside the frame. */
  minFit: number
  /** 'whole': shrink until the whole table is visible. 'larger': use the bigger of what the width and the height allow. */
  mode: 'whole' | 'larger'
  /** Anything that changes the table's content: re-measure when it does. */
  content: unknown
}

export interface StageScale {
  boxRef: React.RefObject<HTMLDivElement>
  stageRef: React.RefObject<HTMLDivElement>
  fitting: boolean
  layoutW: number
  scale: number
  stageH: number
}

/**
 * The renderer lays itself out for a width, so it is given a "stage" of a chosen width and the stage is scaled (a CSS
 * transform) to fit the frame (`boxRef`). On a phone-width screen the renderer uses its one-column layout, so it is
 * drawn at full width and the frame scrolls. Pointer positions stay right at any scale: the browser maps them through
 * the transform.
 */
export function useStageScale({ zoom, minFit, mode, content }: Options): StageScale {
  const boxRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 })
  const [stageH, setStageH] = useState(0)
  const [stageW, setStageW] = useState(0)
  const tries = useRef(0)
  const phoneView = useMediaQuery('(max-width: 699px)')

  useLayoutEffect(() => {
    const el = boxRef.current
    const st = stageRef.current
    if (!el || !st) return undefined
    const measure = (): void => {
      setBoxSize(prev => (prev.w === el.clientWidth && prev.h === el.clientHeight ? prev : { w: el.clientWidth, h: el.clientHeight }))
      setStageH(st.offsetHeight)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(el); ro.observe(st)
    return () => ro.disconnect()
  }, [content])
  useEffect(() => { tries.current = 0 }, [boxSize.w, boxSize.h, zoom, phoneView])

  const fitting = zoom === 'fit' && !phoneView
  const z = typeof zoom === 'number' ? zoom : 1
  const avail = Math.max(0, boxSize.h - 2)
  const byHeight = stageH > 0 && avail > 0 ? avail / stageH : 1
  const byWidth = boxSize.w > 0 ? boxSize.w / MAX_STAGE_W : 0
  const fitScale = Math.min(1, Math.max(minFit, mode === 'larger' ? Math.max(byHeight, byWidth) : byHeight))
  // The width the renderer lays itself out for.
  const wantW = boxSize.w <= 0 ? 0 : fitting ? Math.max(boxSize.w, Math.min(MAX_STAGE_W, Math.ceil(boxSize.w / fitScale))) : Math.round(boxSize.w / z)
  useEffect(() => {
    if (wantW <= 0) return
    if (!fitting) { setStageW(wantW); return }
    if (Math.abs(wantW - stageW) > 12 && tries.current < 5) { tries.current += 1; setStageW(wantW) }
  }, [wantW, fitting, stageW])
  const layoutW = stageW > 0 ? stageW : boxSize.w
  const scale = fitting ? Math.min(fitScale, layoutW > 0 ? boxSize.w / layoutW : 1) : z
  return { boxRef, stageRef, fitting, layoutW, scale, stageH }
}
