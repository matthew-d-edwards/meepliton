import type { ReactNode } from 'react'
import { useWorkshop } from '../ctx'
import { Icon } from '../icons'
import { SECTION_META, SectionId, opensDrawer } from '../sectionMap'

/**
 * The top of every section: its h2 (the landmark's label, and where focus lands when you switch section) and a
 * toolbar. Every section file renders exactly one of these first. `children` are the section's own tools.
 * When the selected thing has details but the drawer is closed, a "Details" button is added so it can be reopened.
 */
export function SectionHeader({ section, children }: { section: SectionId; children?: ReactNode }) {
  const ws = useWorkshop()
  const canReopen = opensDrawer(ws.selected, section) && !ws.drawer.open
  return (
    <div className="dz-section-head">
      <h2 id="dz-section-h" className="dz-region-title dz-section-title" tabIndex={-1}>{SECTION_META[section].label}</h2>
      <div className="dz-section-tools">
        {children}
        {canReopen && <button type="button" className="dz-quiet" onClick={() => ws.drawer.setOpen(true)}><Icon name="details" />Details</button>}
      </div>
    </div>
  )
}
