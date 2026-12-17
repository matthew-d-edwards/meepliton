import { useWorkshop } from './ctx'
import { Thing, thingKey } from './model'
export function ProblemBadge({ count, severity = 'error' }: { count: number; severity?: 'error' | 'warning' }) {
  if (count === 0) return null
  return (
    <span className={`dz-wbadge dz-wbadge-${severity}`}>
      <span aria-hidden="true">{severity === 'error' ? '\u25B2' : '\u25B3'} {count}</span>
      <span className="sr-only">, {count} {severity === 'error' ? 'problem' : 'warning'}{count === 1 ? '' : 's'}</span>
    </span>
  )
}

export function useThingProblems(t: Thing): { errors: number; warnings: number } {
  const ws = useWorkshop()
  const list = ws.problems.get(thingKey(t)) ?? []
  return { errors: list.filter(d => d.severity === 'error').length, warnings: list.filter(d => d.severity !== 'error').length }
}
