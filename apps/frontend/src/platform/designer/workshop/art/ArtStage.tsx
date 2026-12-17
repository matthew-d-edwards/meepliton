// A small stage that draws pieces the way the table does (same theme, same card back, same icons), for previews in dialogs.
import { useMemo } from 'react'
import type { ReactNode } from 'react'
import type { GameDefinition, ImageRef, StyleView } from '../../../../engine/types'
import styles from '../../../../games/custom/styles.module.css'
import { StyleContext } from '../../../../games/custom/StyleContext'
import type { ArtContext } from '../../../../games/custom/StyleContext'
import { stageTheme } from '../../../../games/custom/theme'
import { resolveImage } from './artModel'

/** The style a definition describes, resolved to pictures: what the server would send, without asking it. */
export function styleFromDef(def: GameDefinition): StyleView {
  const st = def.style ?? {}
  const img = (t: string | undefined): ImageRef | null => resolveImage(def, t)
  const icons: Record<string, ImageRef> = {}
  for (const [w, t] of Object.entries(st.icons ?? {})) { const r = img(t); if (r) icons[w] = r }
  const zones: Record<string, { image: ImageRef | null; fit?: 'contain' | 'cover' }> = {}
  for (const [z, v] of Object.entries(st.zones ?? {})) zones[z] = { image: img(v.image), ...(v.fit && v.fit !== 'contain' ? { fit: v.fit } : {}) }
  const boards: StyleView['boards'] = {}
  for (const [b, v] of Object.entries(st.boards ?? {})) boards[b] = { image: img(v.image), showGrid: v.showGrid !== false, ...(v.fit ? { fit: v.fit } : {}), ...(v.showSpaces ? { showSpaces: v.showSpaces } : {}), ...(v.showLinks === false ? { showLinks: false } : {}), ...(v.showLabels === false ? { showLabels: false } : {}) }
  return { theme: st.theme ?? {}, backgroundImage: img(st.backgroundImage), cardBackImage: img(st.cardBackImage), boards, icons, zones }
}

export function ArtStage({ def, children, className = '' }: { def: GameDefinition; children: ReactNode; className?: string }) {
  const style = useMemo(() => styleFromDef(def), [def])
  const theme = useMemo(() => stageTheme(style), [style])
  const art: ArtContext = useMemo(() => ({ cardBackImage: style.cardBackImage, icons: style.icons ?? {}, zones: style.zones ?? {} }), [style])
  return (
    <StyleContext.Provider value={art}>
      <div className={`${styles.stage} dz-artstage ${className}`} data-has={theme.has || undefined} style={theme.vars}>{children}</div>
    </StyleContext.Provider>
  )
}
