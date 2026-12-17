import { useState } from 'react'
import type { PictureFit } from '../../../../engine/types'
import { Dialog } from '../../ui'
import { useWorkshop } from '../ctx'
import { PicturePicker } from './PicturePicker'
import { patchStyle } from './artModel'
import './art.css'

/** A picture behind a place: a player mat, a market board. Pieces are laid out over it. */
export function MatDialog({ placeId, onClose }: { placeId?: string; onClose: () => void }) {
  const ws = useWorkshop()
  const def = ws.def
  const [pid, setPid] = useState(placeId && def.zones.some(z => z.id === placeId) ? placeId : def.zones[0]?.id ?? '')
  const mat = def.style?.zones?.[pid]
  const set = (patch: { image?: string; fit?: PictureFit }, message: string): void => {
    ws.commit(message, d => ({
      def: patchStyle(d, s => {
        const zones = { ...(s.zones ?? {}) }
        const next = { ...(zones[pid] ?? {}), ...patch }
        if (!next.image) delete zones[pid]; else zones[pid] = next
        return { ...s, zones }
      }),
      message,
    }))
  }
  if (!pid) return <Dialog title="Give a place a picture" onClose={onClose}><p>Add a place first.</p><div className="dz-actions"><button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Close</button></div></Dialog>
  const z = def.zones.find(x => x.id === pid)
  return (
    <Dialog title="Give a place a picture" onClose={onClose} initialFocusSelector="#dz-mat-pic">
      <p className="dz-hint">A picture behind a place, such as a player mat. The pieces in the place are laid out over it.</p>
      {def.zones.length > 1 && (
        <div className="dz-field"><label className="dz-label" htmlFor="dz-mat-place">Place</label>
          <select id="dz-mat-place" value={pid} onChange={e => setPid(e.target.value)}>{def.zones.map(x => <option key={x.id} value={x.id}>{x.label || x.id}</option>)}</select></div>
      )}
      <PicturePicker def={def} id="dz-mat-pic" label={`Picture behind ${z?.label || pid}`} value={mat?.image} readOnly={ws.readOnly}
        onChange={t => set({ image: t }, t ? `${pid} now sits on the picture ${t}.` : `${pid} has no picture behind it.`)} noneLabel="No picture" />
      {mat?.image && (
        <fieldset className="dz-su-modes"><legend className="dz-label">How the picture fits</legend>
          {(['contain', 'cover'] as PictureFit[]).map(f => (
            <label key={f} className="dz-check"><input type="radio" name="dz-mat-fit" checked={(mat.fit ?? 'contain') === f} disabled={ws.readOnly} onChange={() => set({ fit: f === 'contain' ? undefined : f }, `${pid}: the picture ${f === 'contain' ? 'is shown whole' : 'fills the place'}.`)} /> {f === 'contain' ? 'Show all of it' : 'Fill the place (edges may be cut)'}</label>
          ))}
        </fieldset>
      )}
      <div className="dz-actions"><button type="button" className="btn btn-primary dz-tap" onClick={onClose}>Done</button></div>
    </Dialog>
  )
}
