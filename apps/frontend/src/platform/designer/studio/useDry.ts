// Every player count the game allows is dealt in the background; the count being played is replayed with its moves.
import { useEffect, useMemo, useState } from 'react'
import { latestWins } from '../latestWins'
import { fetchPreview, previewable, variantBody, type Variant } from '../previewApi'
import type { PlayedMove } from '../useTry'
import { firstDry, probe, type Dry } from './model/dry'
import type { Def } from './model/objects'

export function useDry(def: Def, players: number, moves: PlayedMove[], seed: number, variant?: Variant): (Dry & { players: number })[] {
  const [dry, setDry] = useState<(Dry & { players: number })[]>([])
  const [queue] = useState(() => latestWins())
  const probed = useMemo(() => probe(def), [def])
  const json = probed && JSON.stringify([probed.content, players, moves, seed, variant])
  useEffect(() => {
    if (!probed) { setDry([]); return undefined }
    let live = true
    const out: (Dry & { players: number })[] = []
    let n = def.meta.minPlayers
    const soon = window.setTimeout(() => queue.put(async giveUp => {
      for (; live && n <= def.meta.maxPlayers; n++) {
        const r = await fetchPreview({ content: previewable(probed.content), seed, players: n, actions: n === players ? moves : [], ...variantBody(variant) })
        if (!r.ok && r.status === 429 && !giveUp) return true
        const short = r.ok ? firstDry(probed.found, r.response.log) : undefined
        if (short) out.push({ ...short, players: n })
      }
      if (live) setDry(out)
      return false
    }), 400)
    return () => { live = false; window.clearTimeout(soon) }
  }, [json]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => queue.stop(), [queue])
  return dry
}
