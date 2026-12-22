// The face of a piece type, beside the table: a real piece drawn from the active row, and three controls
// (what it shows, what colours it, which column holds its picture) that write into `view.card`.
import { useHelp } from '../../helpText'
import { useMemo } from 'react'
import type { ComponentSet, GameDefinition } from '../../../../engine/types'
import { CardFace } from '../../../../games/custom/components/Cards'
import { ArtStage } from '../art/ArtStage'
import { useWorkshop } from '../ctx'
import { COLOURS, isSuitColumn, previewCard, readColour, readLabel, readPictureColumn, readShape, writeColour, writeLabel, writePictureColumn, writeSeatColour, writeShape } from './faceModel'
import { IconBtn } from './SheetBits'
import type { SheetModel } from './sheetModel'
import { textOf } from './sheetModel'
import { FACE, dieSets } from '../sentence/dice'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

const MAX_VALUES = 12

export function FaceControls({ def, set, model, row, update, readOnly }: { def: GameDefinition; set: ComponentSet; model: SheetModel; row: number; update: Update; readOnly: boolean }) {
  const ws = useWorkshop()
  const label = readLabel(def, set.id)
  const colour = readColour(def, set.id)
  const picture = readPictureColumn(def, set.id)
  const cols = model.columns
  // A die also has what it shows: the number it last rolled.
  const chips = dieSets(def).some(d => d.id === set.id) ? [FACE, ...cols] : cols
  const values = (c: string): string[] => {
    const seen: string[] = []
    for (const r of model.rows) { const t = textOf(r.props?.[c]); if (t !== '' && !seen.includes(t)) seen.push(t) }
    return seen
  }
  const suitCols = cols.filter(c => isSuitColumn(c, model.rows.map(r => r.props?.[c])))
  const shown = label.kind === 'cols' ? label.cols : []

  const toggle = (c: string): void => {
    const next = shown.includes(c) ? shown.filter(x => x !== c) : [...shown, c]
    const ordered = chips.filter(x => next.includes(x))
    update(d => writeLabel(d, set.id, ordered, suitCols))
  }
  const setColourColumn = (c: string): void => {
    if (c === '') { update(d => writeColour(d, set.id, undefined)); return }
    if (c === '__seat') { update(d => writeSeatColour(d, set.id)); return }
    const vs = values(c).slice(0, COLOURS.length - 1)
    const map: Record<string, string> = {}
    vs.forEach((v, i) => { map[v] = COLOURS[i + 1] })
    update(d => writeColour(d, set.id, { col: c, map, rest: 'plain' }))
  }
  const setValueColour = (v: string, c: string): void => {
    if (colour.kind !== 'by') return
    const map = { ...colour.map }
    if (c === colour.rest) delete map[v]; else map[v] = c
    update(d => writeColour(d, set.id, { col: colour.col, map, rest: colour.rest }))
  }
  const setRest = (c: string): void => {
    if (colour.kind !== 'by') return
    update(d => writeColour(d, set.id, { col: colour.col, map: colour.map, rest: c }))
  }

  const active = model.rows[Math.max(0, Math.min(row, model.rows.length - 1))]
  const card = useMemo(() => {
    const props = { ...(set.props ?? {}), ...(active?.props ?? {}), ...(chips.includes(FACE) ? { [FACE]: active?.props?.sides ?? 6 } : {}) }
    const name = active ? (cols.map(c => textOf(active.props?.[c])).filter(Boolean).join(' ') || active.id) : ''
    return previewCard(def, set, name, props)
  }, [def, set, active, cols, chips])

  const ruleHelp = useHelp('Written as a rule. Reset to choose columns.')
  const colourValues = colour.kind === 'by' ? values(colour.col) : []

  return (
    <div className="dz-ps-face">
      <div className="dz-ps-preview" role="img" aria-label={`Preview: ${card.label}`}>
        <ArtStage def={def}>
          <div className="dz-ps-piece"><CardFace card={card} zoneLabel="Preview" selectable={false} selected={false} dimmed={false} onPick={() => undefined} /></div>
        </ArtStage>
      </div>
      <div className="dz-ps-facectl">
        <div className="dz-ps-ctl" role="group" aria-label="Shows">
          <span className="dz-ps-ctl-name" aria-hidden="true">Shows</span>
          <div className="dz-ps-chips">
            {chips.length === 0 && <span className="dz-ps-none">{'\u2014'}</span>}
            {chips.map(c => (
              <button key={c} type="button" className="dz-ps-chip" aria-pressed={shown.includes(c)} disabled={readOnly} onClick={() => toggle(c)}>{c}</button>
            ))}
            {label.kind === 'custom' && !readOnly && <><button type="button" className="dz-ps-chip" onClick={() => update(d => writeLabel(d, set.id, [], []))} title="Written as a rule. Reset to choose columns." aria-describedby={ruleHelp.id}>{card.label || 'text'} {'\u2715'}</button>{ruleHelp.node}</>}
          </div>
        </div>
        <div className="dz-ps-ctl" role="group" aria-label="Colour">
          <label className="dz-ps-ctl-name" htmlFor="dz-ps-colby">Colour</label>
          <select id="dz-ps-colby" className="dz-ps-sel" value={colour.kind === 'by' ? colour.col : colour.kind === 'custom' ? '__rule' : colour.kind === 'seat' ? '__seat' : ''} disabled={readOnly} onChange={e => { if (e.target.value !== '__rule') setColourColumn(e.target.value) }}>
            <option value="">{'\u2014'}</option>
            {colour.kind === 'custom' && <option value="__rule">Custom</option>}
            {(set.scope === 'player' || colour.kind === 'seat') && <option value="__seat">Player's colour</option>}
            {cols.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        {colour.kind === 'by' && (
          <ul className="dz-ps-colours" aria-label={`Colours by ${colour.col}`}>
            {colourValues.slice(0, MAX_VALUES).map(v => (
              <li key={v}>
                <label><span className="dz-ps-cv">{v}</span>
                  <select className="dz-ps-sel" value={colour.map[v] ?? colour.rest} disabled={readOnly} onChange={e => setValueColour(v, e.target.value)}>
                    {COLOURS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              </li>
            ))}
            <li>
              <label><span className="dz-ps-cv">{colourValues.length > MAX_VALUES ? 'others' : 'else'}</span>
                <select className="dz-ps-sel" value={colour.rest} disabled={readOnly} onChange={e => setRest(e.target.value)}>
                  {COLOURS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </li>
          </ul>
        )}
        {Object.keys(set.product ?? {}).length === 0 && (
          <div className="dz-ps-ctl" role="group" aria-label="Shape">
            <label className="dz-ps-ctl-name" htmlFor="dz-ps-shape">Shape</label>
            <select id="dz-ps-shape" className="dz-ps-sel" value={readShape(def)} disabled={readOnly} onChange={e => update(d => writeShape(d, e.target.value === 'disc' ? 'disc' : 'card'))}>
              <option value="card">Card</option>
              <option value="disc">Disc</option>
            </select>
          </div>
        )}
        <div className="dz-ps-ctl" role="group" aria-label="Picture">
          <label className="dz-ps-ctl-name" htmlFor="dz-ps-pic">Picture</label>
          <select id="dz-ps-pic" className="dz-ps-sel" value={picture ?? ''} disabled={readOnly} onChange={e => update(d => writePictureColumn(d, set.id, e.target.value === '' ? null : e.target.value))}>
            <option value="">{'\u2014'}</option>
            {cols.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <IconBtn icon="look" label="Picture, size and back of the piece" onClick={() => ws.openArt({ kind: 'faces', pieceId: set.id })} />
        </div>
      </div>
    </div>
  )
}
