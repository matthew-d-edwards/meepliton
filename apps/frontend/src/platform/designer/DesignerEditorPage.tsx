import { lazy, Suspense } from 'react'
import { useParams } from 'react-router-dom'

const WorkshopPage = lazy(() => import('./workshop/WorkshopPage'))

/** `/designer/:id` opens the Workshop. */
export default function DesignerEditorPage() {
  const { id = '' } = useParams()
  return (
    <Suspense fallback={<p className="dz-loading" aria-busy="true">Loading{'\u2026'}</p>}>
      <WorkshopPage key={id} />
    </Suspense>
  )
}
