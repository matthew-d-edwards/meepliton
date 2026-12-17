import { useMemo } from 'react'
import type { CardView, ImageRef, PieceFace, PieceSize } from '../../../../engine/types'
import { Dialog } from '../../ui'
import { CardBack, CardFace } from '../../../../games/custom/components/Cards'
import { useWorkshop } from '../ctx'
import { pieceTypeOfCard } from '../model'
import type { Cmd } from '../commands'
import { ArtStage } from './ArtStage'
import { PicturePicker } from './PicturePicker'
import { describeImageExpr, getSlot, literalOf, resolveImage, writeSlot } from './artModel'
import type { Slot } from './artModel'
import './art.css'

const LOOKS: { id: PieceFace; label: string; hint: string }[] = [
  { id: 'plain', label: 'Plain', hint: 'Colour and words, like a simple card.' },
  { id: 'framed', label: 'Picture with name', hint: 'The picture with the name underneath.' },
  { id: 'art', label: 'Full picture', hint: 'The picture is the whole face. The name is still read aloud.' },
]
const SIZES: { id: PieceSize; label: string }[] = [{ id: 's', label: 'Small' }, { id: 'm', label: 'Medium' }, { id: 'l', label: 'Large' }, { id: 'xl', label: 'Extra large' }]

/** What a piece type looks like: plain, picture with name, or a full picture; its size; its back. Shown with a real piece. */
export function FacesDialog({ pieceId, onClose }: { pieceId?: string; onClose: () => void }) {
  const ws = useWorkshop()
  const def = ws.def
  const id = pieceId && def.components.some(c => c.id === pieceId) ? pieceId : def.components[0]?.id
  const slot = (s: Slot): string | undefined => (id ? getSlot(def, s, id) : undefined)
  const face = literalOf(slot('face')) ?? (slot('face') ? 'rule' : 'plain')
  const size = literalOf(slot('size')) ?? (slot('size') ? 'rule' : 'm')
  const imageExpr = slot('image')
  const backExpr = slot('back')
  const imageLit = literalOf(imageExpr)
  const backLit = literalOf(backExpr)

  const setSlot = (s: Slot, expr: string | undefined, message: string): void => {
    if (!id) return
    const cmd: Cmd = d => ({ def: writeSlot(d, s, id, expr), select: { kind: 'piece', id }, message })
    ws.commit(message, cmd)
  }

  // A real piece of this type from the live table, when one can be seen.
  const real: CardView | null = useMemo(() => {
    const v = ws.view
    if (!v || !id) return null
    let found: CardView | null = null
    const look = (list: readonly CardView[] | null): void => {
      for (const c of list ?? []) { if (!found && pieceTypeOfCard(def, c.id, v.players.length) === id) found = c }
    }
    for (const z of v.zones) look(z.cards)
    for (const b of v.boards) for (const sp of b.spaces) look(sp.cards)
    return found
  }, [ws.view, id, def])

  if (!id) {
    return <Dialog title="Give it a picture" onClose={onClose}><p>Add a kind of piece first.</p><div className="dz-actions"><button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Close</button></div></Dialog>
  }

  const backRef: ImageRef | null = resolveImage(def, backLit ?? undefined) ?? resolveImage(def, def.style?.cardBackImage)
  const sample: CardView = real ?? {
    id: 'preview', label: id, color: 'plain', image: resolveImage(def, imageLit ?? undefined), outline: 'rect', aspect: 70, rotation: 0, props: {},
    face: face === 'framed' || face === 'art' ? face : undefined,
  }

  return (
    <Dialog title={`How ${id} looks`} onClose={onClose} wide initialFocusSelector="input[type=radio]:checked">
      <div className="dz-faces">
        <div className="dz-faces-controls">
          {def.components.length > 1 && (
            <div className="dz-field"><label className="dz-label" htmlFor="dz-faces-piece">Piece type</label>
              <select id="dz-faces-piece" value={id} onChange={e => { onClose(); ws.openArt({ kind: 'faces', pieceId: e.target.value }) }}>{def.components.map(c => <option key={c.id} value={c.id}>{c.id}</option>)}</select></div>
          )}
          <fieldset className="dz-su-modes">
            <legend className="dz-label">The face</legend>
            {LOOKS.map(l => (
              <label key={l.id} className="dz-check"><input type="radio" name="dz-face" checked={face === l.id} disabled={ws.readOnly}
                onChange={() => setSlot('face', `"${l.id}"`, `${id}: ${l.label.toLowerCase()} face.`)} /> <span><strong>{l.label}</strong> <span className="dz-hint">{l.hint}</span></span></label>
            ))}
            {face === 'rule' && <p className="dz-hint">The face is chosen by a rule you wrote. Pick one here to replace it.</p>}
          </fieldset>

          <PicturePicker def={def} id="dz-faces-pic" label="Picture on the face" value={imageLit ?? undefined} readOnly={ws.readOnly}
            onChange={t => setSlot('image', t ? `"${t}"` : undefined, t ? `${id} shows picture ${t}.` : `${id} has no picture.`)}
            hint={imageLit === null && imageExpr ? `Now: ${describeImageExpr(def, imageExpr)}. Choosing a picture here replaces that.` : undefined}
            onOpenLibrary={() => { onClose(); ws.openArt({ kind: 'library' }) }} />
          <button type="button" className="btn btn-secondary dz-tap dz-su-open" disabled={ws.readOnly || !(def.assets ?? []).some(a => a.sheet)} onClick={() => { onClose(); ws.openArt({ kind: 'sheetUse', pieceId: id }) }}>
            A different picture for each piece, from a sheet...
          </button>
          {!(def.assets ?? []).some(a => a.sheet) && <p className="dz-hint">To give each piece its own picture, first mark an image as a sheet in the Art library.</p>}

          <fieldset className="dz-su-modes">
            <legend className="dz-label">Size</legend>
            <div className="dz-sizes">
              {SIZES.map(s => (
                <label key={s.id} className="dz-check"><input type="radio" name="dz-size" checked={size === s.id} disabled={ws.readOnly} onChange={() => setSlot('size', s.id === 'm' ? undefined : `"${s.id}"`, `${id} is now ${s.label.toLowerCase()}.`)} /> {s.label}</label>
              ))}
            </div>
          </fieldset>

          <PicturePicker def={def} id="dz-faces-back" label="Back of the piece (when its face is hidden)" value={backLit ?? undefined} readOnly={ws.readOnly}
            noneLabel="The game's usual card back" onChange={t => setSlot('back', t ? `"${t}"` : undefined, t ? `${id} has back picture ${t}.` : `${id} uses the game's usual back.`)}
            hint={backLit === null && backExpr ? `Now: ${describeImageExpr(def, backExpr)}.` : undefined}
            onOpenLibrary={() => { onClose(); ws.openArt({ kind: 'library' }) }} />
        </div>

        <div className="dz-faces-preview" aria-label="How it looks now">
          <h3 className="dz-art-sub">How it looks</h3>
          <ArtStage def={def}>
            <div className="dz-faces-pair">
              <figure><div className="dz-faces-piece"><CardFace card={sample} zoneLabel="Preview" selectable={false} selected={false} dimmed={false} onPick={() => undefined} /></div><figcaption>{real ? 'A real piece from your table' : 'A sample piece'}</figcaption></figure>
              <figure><div className="dz-faces-piece"><CardBack count={1} label="Preview" back={backRef} /></div><figcaption>The back</figcaption></figure>
            </div>
          </ArtStage>
          {!real && <p className="dz-hint">Your table does not show a piece of this type yet, so this is a sample.</p>}
        </div>
      </div>
      <div className="dz-actions"><button type="button" className="btn btn-primary dz-tap" onClick={onClose}>Done</button></div>
    </Dialog>
  )
}
