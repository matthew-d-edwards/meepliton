import { lazy, Suspense } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'

const ClassicEditorPage = lazy(() => import('./ClassicEditorPage'))
const WorkshopPage = lazy(() => import('./workshop/WorkshopPage'))

/** `/designer/:id` opens the Workshop; `?view=classic` keeps the tabbed editor reachable. */
export default function DesignerEditorPage() {
  const [params] = useSearchParams()
  const { id = '' } = useParams()
  const classic = params.get('view') === 'classic'
  return (
    <Suspense fallback={<p className="dz-loading" aria-busy="true">Loading{'\u2026'}</p>}>
      {classic ? <ClassicEditorPage /> : <WorkshopPage key={id} />}
    </Suspense>
  )
}
