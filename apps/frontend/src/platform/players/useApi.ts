import { useCallback, useEffect, useState } from 'react'

export type ApiState<T> =
  | { status: 'loading' }
  | { status: 'notFound' }
  | { status: 'error' }
  | { status: 'ready'; data: T }

/** GET a JSON endpoint; reload() retries. */
export function useApi<T>(url: string): { state: ApiState<T>; reload: () => void } {
  const [state, setState] = useState<ApiState<T>>({ status: 'loading' })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    fetch(url, { credentials: 'include' })
      .then(async r => {
        if (cancelled) return
        if (r.status === 404) setState({ status: 'notFound' })
        else if (!r.ok) setState({ status: 'error' })
        else setState({ status: 'ready', data: (await r.json()) as T })
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [url, tick])

  const reload = useCallback(() => setTick(t => t + 1), [])
  return { state, reload }
}
