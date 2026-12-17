import { useMemo, useState } from 'react'
import type { GameDefinition, Json } from '../../../engine/types'
import { assetUrl } from '../api'
import { Unknown, evalExpr, evalLambda } from '../evalExpr'
import { ChipInput } from '../ui'

const FALLBACK = ['sun', 'key', 'leaf']

/** Tries to read a real list for the preview from the first item that has one. */
function sampleFrom(def: GameDefinition): string[] {
  const parts = def.view?.card?.parts
  for (const set of def.components) {
    for (const it of set.items ?? []) {
      try {
        const v = evalExpr(parts, { card: { ...(set.props ?? {}), ...(it.props ?? {}), id: it.id } as unknown as Json })
        if (Array.isArray(v) && v.length > 0) return v.map(String)
      } catch (e) {
        if (!(e instanceof Unknown)) throw e
      }
    }
  }
  return FALLBACK
}

/** A live sketch of a many-symbol face: your list, your picture formula and your text formula. */
export function PartsPreview({ def }: { def: GameDefinition }) {
  const initial = useMemo(() => sampleFrom(def), [def.view?.card?.parts, def.components]) // eslint-disable-line react-hooks/exhaustive-deps
  const [samples, setSamples] = useState<string[] | null>(null)
  const values = samples ?? initial
  const look = def.view?.card ?? {}
  let guessed = false
  const parts = values.map(v => {
    let label = v
    let image: string | null = null
    if (look.partLabel !== undefined && look.partLabel !== '') {
      try { label = String(evalLambda(look.partLabel, v)) } catch { guessed = true }
    }
    if (look.partImage !== undefined && look.partImage !== '') {
      try {
        const name = String(evalLambda(look.partImage, v))
        const asset = (def.assets ?? []).find(a => a.name === name)
        if (asset) image = assetUrl(asset.id)
      } catch { guessed = true }
    }
    return { value: v, label, image }
  })
  return (
    <div className="dz-parts-preview">
      <div className="dz-field">
        <span className="dz-label" id="dz-parts-sample-l">Try it with these values</span>
        <ChipInput id="dz-parts-sample" label="Sample part values" values={values} onChange={setSamples} placeholder="Type a value and press Enter" />
        <p className="dz-hint">A preview only. Real faces use each piece{'\u2019'}s own list.{guessed ? ' This preview cannot work out one of your formulas, so it shows the plain value for it.' : ''}</p>
      </div>
      <div className="dz-parts-card" role="img" aria-label={`Preview of a face with ${parts.length} parts: ${parts.map(p => p.label).join(', ')}`}>
        {parts.map((p, i) => (
          <span key={i} className="dz-parts-part">
            {p.image ? <img src={p.image} alt="" className="dz-parts-img" /> : null}
            <span className="dz-parts-label">{p.label}</span>
          </span>
        ))}
        {parts.length === 0 && <span className="dz-parts-label">No parts</span>}
      </div>
    </div>
  )
}
