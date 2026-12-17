import type { GameDefinition } from '../../../../engine/types'
import { GameImage } from '../../../../games/custom/components/GameImage'
import { assetByName, cellCount, cellIndex, cellName, cellToken, parseImageText, resolveImage } from './artModel'

interface Props {
  def: GameDefinition
  id: string
  label: string
  /** `name` or `name#cell`, or undefined for none. */
  value: string | undefined
  onChange: (text: string | undefined) => void
  noneLabel?: string
  hint?: string
  readOnly?: boolean
  /** Hide pictures that are sheets (a space or a value takes one picture, or one cell). */
  onOpenLibrary?: () => void
}

/** Choose a picture, or one cell of a sheet. Shows what was chosen. */
export function PicturePicker({ def, id, label, value, onChange, noneLabel = 'No picture', hint, readOnly, onOpenLibrary }: Props) {
  const p = parseImageText(value)
  const asset = p ? assetByName(def, p.name) : undefined
  const sheet = asset?.sheet
  const cell = sheet && p?.cell !== undefined ? cellIndex(sheet, p.cell) : -1
  const preview = resolveImage(def, value)
  const assets = def.assets ?? []
  return (
    <div className="dz-pp">
      <div className="dz-field">
        <label className="dz-label" htmlFor={id}>{label}</label>
        <select id={id} value={p?.name ?? ''} disabled={readOnly} aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={e => {
            const name = e.target.value
            if (!name) { onChange(undefined); return }
            const a = assetByName(def, name)
            onChange(a?.sheet ? `${name}#${cellToken(a.sheet, 0)}` : name)
          }}>
          <option value="">{noneLabel}</option>
          {p && !asset && <option value={p.name}>{p.name} (missing)</option>}
          {assets.map(a => <option key={a.id} value={a.name}>{a.name}{a.sheet ? ` (sheet of ${cellCount(a.sheet)})` : ''}</option>)}
        </select>
        {hint && <p id={`${id}-hint`} className="dz-hint">{hint}</p>}
      </div>
      {sheet && asset && (
        <div className="dz-field">
          <label className="dz-label" htmlFor={`${id}-cell`}>Which picture of the sheet</label>
          <select id={`${id}-cell`} value={cell < 0 ? '' : String(cell)} disabled={readOnly} onChange={e => onChange(`${asset.name}#${cellToken(sheet, Number(e.target.value))}`)}>
            {cell < 0 && <option value="">Choose a picture</option>}
            {Array.from({ length: cellCount(sheet) }, (_, i) => <option key={i} value={i}>{cellName(sheet, i)}</option>)}
          </select>
        </div>
      )}
      {preview && <span className="dz-pp-prev"><GameImage image={preview} alt={`Chosen picture: ${value}`} fit="contain" /></span>}
      {assets.length === 0 && (
        <p className="dz-hint">There are no pictures yet.{onOpenLibrary && <> <button type="button" className="dz-link-btn" onClick={onOpenLibrary}>Open the art library</button></>}</p>
      )}
    </div>
  )
}
