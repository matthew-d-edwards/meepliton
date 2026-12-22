// "The game could not be set up": which Game start line does not run. The engine only says a step failed, so this plays the
// start again with fewer and fewer of the steps (the same preview the table uses) until the first one that breaks is found.
import { useEffect, useState } from 'react'
import type { Diagnostic, GameDefinition } from '../../../engine/types'
import { Variant, fetchPreview, variantBody } from './previewApi'
import { baseEnv } from './sentence/env'
import { sayStep } from './sentence/words'

export const isSetupFault = (message: string | null | undefined): boolean => !!message && /could not be set up/i.test(message)

/** The first Game start step (0-based) that breaks the start, or null when it cannot be told. */
export async function findBrokenStep(def: GameDefinition, players: number, variant: Variant | undefined, signal?: AbortSignal): Promise<number | null> {
  const steps = def.setup
  if (!Array.isArray(steps) || steps.length === 0) return null
  const fails = async (n: number): Promise<boolean | null> => {
    const out = await fetchPreview({ content: { ...def, setup: steps.slice(0, n) }, seed: 1, players, ...variantBody(variant) }, signal)
    return out.ok ? false : isSetupFault(out.message) ? true : null
  }
  let lo = 1
  let hi = steps.length
  if ((await fails(hi)) !== true) return null
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    const r = await fails(mid)
    if (r === null) return null
    if (r) hi = mid; else lo = mid + 1
  }
  return lo - 1
}

/** A problem about one Game start line, in the form the Problems list already shows (with Show), or null while there is none. */
export function useSetupFault(def: GameDefinition | null, message: string | null | undefined, players: number, variant: Variant | undefined): Diagnostic | null {
  const [fault, setFault] = useState<Diagnostic | null>(null)
  const json = def ? JSON.stringify(def.setup) : ''
  const bad = isSetupFault(message)
  useEffect(() => {
    if (!def || !bad) { setFault(null); return undefined }
    const c = new AbortController()
    const tell = (path: string, line: string): void => setFault({ severity: 'error', path, message: `Game start: ${line}` })
    tell('setup', 'does not run')
    findBrokenStep(def, players, variant, c.signal).then(i => {
      if (i === null || !Array.isArray(def.setup)) return
      tell(`setup[${i}]`, `${sayStep(def.setup[i], baseEnv(def))} does not run`)
    }).catch(() => undefined)
    return () => c.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [json, bad, players])
  return fault
}
