import { useMemo, useState } from 'react'
import type { AssetRef, SheetDef } from '../../../../engine/types'
import { Dialog } from '../../ui'
import { GameImage } from '../../../../games/custom/components/GameImage'
import { assetUrl } from '../../api'
import { useImageSize } from '../../../../games/custom/images'
import { useWorkshop } from '../ctx'
import { cellCount, cellNameProblem, imageCell, setSheet, tidySheet } from './artModel'
import './art.css'

const clampInt = (v: string, lo: number, hi: number): number => {
  const n = Math.floor(Number(v))
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo
}

/** "This image holds many pictures": cut an image into a grid, see the cut live, name the cells. */
export function SheetDialog({ asset, onClose }: { asset: AssetRef; onClose: () => void }) {
  const ws = useWorkshop()
  const learned = useImageSize(asset.id)
  const W = asset.width ?? learned?.w ?? null
  const H = asset.height ?? learned?.h ?? null
  const [cols, setCols] = useState(asset.sheet?.cols ?? 4)
  const [rows, setRows] = useState(asset.sheet?.rows ?? 1)
  const [gap, setGap] = useState(asset.sheet?.gap ?? 0)
  const [margin, setMargin] = useState(asset.sheet?.margin ?? 0)
  const [names, setNames] = useState<string[]>(asset.sheet?.names ?? [])
  const [showAll, setShowAll] = useState(false)
  const [naming, setNaming] = useState((asset.sheet?.names ?? []).some(n => n))
  const total = cols * rows
  const tooMany = total > 400

  const sheet: SheetDef = useMemo(() => ({ cols, rows, gap, margin, names }), [cols, rows, gap, margin, names])
  const cw = W ? (W - 2 * margin - (cols - 1) * gap) / cols : null
  const ch = H ? (H - 2 * margin - (rows - 1) * gap) / rows : null
  const cutProblem = cw !== null && ch !== null && (cw <= 0 || ch <= 0)
    ? 'The gap and margin leave no room for the pictures. Make them smaller.'
    : cw !== null && ch !== null && (!Number.isInteger(cw) || !Number.isInteger(ch))
      ? `Each picture would be ${Math.round(cw * 10) / 10} \u00D7 ${Math.round(ch * 10) / 10} pixels. That is not a whole number, so the cuts may be slightly off. Check the columns, rows, gap and margin.`
      : null

  const nameProblems = names.map((n, i) => cellNameProblem(n ?? '', names.filter((x, j) => j !== i && x)))
  const anyNameProblem = nameProblems.some((p, i) => p && i < total)
  const shown = showAll ? total : Math.min(total, 12)
  const pct = (px: number, whole: number): string => `${(px / whole) * 100}%`

  function save(): void {
    if (tooMany || cutProblem !== null && cw !== null && cw <= 0 || anyNameProblem) return
    const s = tidySheet({ ...sheet, names: naming ? names : [] })
    ws.commit(`Cut ${asset.name} into ${cols} by ${rows}`, setSetSheet(asset.name, s))
    onClose()
  }
  function setSetSheet(name: string, s: SheetDef) {
    return setSheet(name, s, `${name} is now a sheet of ${s.cols} by ${s.rows} pictures (${cellCount(s)} in all).`)
  }
  function clear(): void {
    ws.commit(`${asset.name} holds one picture`, setSheet(asset.name, undefined, `${asset.name} is one picture again.`))
    onClose()
  }

  return (
    <Dialog title={`Cut ${asset.name} into pictures`} onClose={onClose} wide initialFocusSelector="#dz-sheet-cols">
      <p className="dz-hint">Say how many pictures go across and down. The grid on the image shows where the cuts fall.</p>
      <div className="dz-sheet-grid">
        <div className="dz-sheet-controls">
          <div className="dz-field"><label className="dz-label" htmlFor="dz-sheet-cols">Pictures across (columns)</label>
            <input id="dz-sheet-cols" type="number" inputMode="numeric" min={1} max={40} value={cols} onChange={e => setCols(clampInt(e.target.value, 1, 40))} /></div>
          <div className="dz-field"><label className="dz-label" htmlFor="dz-sheet-rows">Pictures down (rows)</label>
            <input id="dz-sheet-rows" type="number" inputMode="numeric" min={1} max={40} value={rows} onChange={e => setRows(clampInt(e.target.value, 1, 40))} /></div>
          <div className="dz-field"><label className="dz-label" htmlFor="dz-sheet-gap">Space between pictures (pixels, optional)</label>
            <input id="dz-sheet-gap" type="number" inputMode="numeric" min={0} max={4096} value={gap} onChange={e => setGap(clampInt(e.target.value, 0, 4096))} /></div>
          <div className="dz-field"><label className="dz-label" htmlFor="dz-sheet-margin">Border around the sheet (pixels, optional)</label>
            <input id="dz-sheet-margin" type="number" inputMode="numeric" min={0} max={4096} value={margin} onChange={e => setMargin(clampInt(e.target.value, 0, 4096))} /></div>
          <p className="dz-hint" role="status">
            {W && H ? `The image is ${W} \u00D7 ${H} pixels. ` : ''}That makes {total} picture{total === 1 ? '' : 's'}{cw && ch && cw > 0 && ch > 0 ? `, each about ${Math.round(cw)} \u00D7 ${Math.round(ch)} pixels` : ''}.
          </p>
          {tooMany && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: A sheet can hold at most 400 pictures. Use fewer columns or rows.</p>}
          {cutProblem && !tooMany && <p className="dz-diag dz-diag-warning" role="status"><span aria-hidden="true">{'\u25B2'} </span>Warning: {cutProblem}</p>}
        </div>
        <div className="dz-sheet-view">
          <div className="dz-sheet-stage" style={W && H ? { aspectRatio: `${W} / ${H}` } : undefined}>
            <img src={assetUrl(asset.id)} alt={`The whole image ${asset.name}, with a grid showing the cuts`} className="dz-sheet-img" />
            {!tooMany && W && H && !(cw !== null && cw <= 0) && (
              <div className="dz-sheet-overlay" aria-hidden="true">
                {Array.from({ length: total }, (_, i) => {
                  const c = i % cols, r = Math.floor(i / cols)
                  const x = margin + c * ((cw ?? 0) + gap), y = margin + r * ((ch ?? 0) + gap)
                  return (
                    <span key={i} className="dz-sheet-cell" style={{ left: pct(x, W), top: pct(y, H), width: pct(cw ?? 0, W), height: pct(ch ?? 0, H) }}>
                      {total <= 120 && <span className="dz-sheet-num">{i + 1}</span>}
                    </span>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {!tooMany && W && H && (
        <section aria-label="The pictures that would be cut out">
          <h3 className="dz-art-sub">The cut pictures</h3>
          <ol className="dz-sheet-strip">
            {Array.from({ length: shown }, (_, i) => {
              const cell = imageCell({ ...asset, sheet: tidySheet(sheet) }, i)
              return (
                <li key={i} className="dz-sheet-chip">
                  <span className="dz-sheet-chip-img">{cell && <GameImage image={{ id: asset.id, cell }} alt={`${names[i] || `Picture ${i + 1}`}`} fit="contain" ratio={cw && ch ? cw / ch : undefined} />}</span>
                  <span className="dz-sheet-chip-name">{names[i] || i + 1}</span>
                </li>
              )
            })}
          </ol>
          {total > 12 && <button type="button" className="btn btn-secondary btn-sm dz-tap" aria-expanded={showAll} onClick={() => setShowAll(a => !a)}>{showAll ? 'Show fewer' : `Show all ${total}`}</button>}
        </section>
      )}

      <section aria-label="Names for the pictures">
        <label className="dz-check"><input type="checkbox" checked={naming} onChange={e => setNaming(e.target.checked)} /> Give the pictures names (optional)</label>
        <p className="dz-hint">Names make rules easier to read, such as <code>cards#back</code> instead of a number. Without names, pictures are numbered from 0.</p>
        {naming && !tooMany && (
          <ol className="dz-sheet-names" style={{ gridTemplateColumns: `repeat(${Math.min(cols, 6)}, minmax(0, 1fr))` }}>
            {Array.from({ length: Math.min(total, 120) }, (_, i) => (
              <li key={i} className="dz-field">
                <label className="dz-label" htmlFor={`dz-cellname-${i}`}>Picture {i + 1}</label>
                <input id={`dz-cellname-${i}`} value={names[i] ?? ''} autoComplete="off" spellCheck={false} aria-invalid={nameProblems[i] ? true : undefined} aria-describedby={nameProblems[i] ? `dz-cellname-${i}-err` : undefined}
                  onChange={e => setNames(l => { const n = [...l]; while (n.length <= i) n.push(''); n[i] = e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 40); return n })} />
                {nameProblems[i] && <p id={`dz-cellname-${i}-err`} className="dz-diag dz-diag-error"><span aria-hidden="true">{'\u2716'} </span>Error: {nameProblems[i]}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="dz-actions">
        <button type="button" className="btn btn-primary dz-tap" disabled={tooMany || anyNameProblem} onClick={save}>{asset.sheet ? 'Save the sheet' : 'Cut it into pictures'}</button>
        {asset.sheet && <button type="button" className="btn btn-secondary dz-tap" onClick={clear}>This holds one picture</button>}
        <button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Cancel</button>
      </div>
    </Dialog>
  )
}
