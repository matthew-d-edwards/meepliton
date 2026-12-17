import { useEffect, useRef, useState } from 'react'
import type { AssetInfo, AssetRef, GameDefinition } from '../../../engine/types'
import { ASSET_LIMITS, ApiError, assetUrl, designerApi } from '../api'
import { useDesigner } from '../context'
import { Dialog } from '../ui'

const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const NAME_OK = /^[a-z0-9_-]{1,40}$/

export function suggestName(file: string, taken: string[]): string {
  const base = file.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36) || 'image'
  if (!taken.includes(base)) return base
  let n = 2
  while (taken.includes(`${base}-${n}`)) n++
  return `${base}-${n}`
}

function kb(n: number): string {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
}

/** Names referenced from the style section. */
export function styleUsesOf(def: GameDefinition, name: string): string[] {
  const used: string[] = []
  const st = def.style
  if (st?.backgroundImage === name) used.push('table background')
  if (st?.cardBackImage === name) used.push('card back')
  for (const [b, v] of Object.entries(st?.boards ?? {})) if (v.image === name) used.push(`board ${b}`)
  return used
}

interface Props {
  def: GameDefinition
  update: (fn: (d: GameDefinition) => GameDefinition) => void
}

export function ArtManager({ def, update }: Props) {
  const { definitionId, readOnly } = useDesigner()
  const manifest = def.assets ?? []
  const [infos, setInfos] = useState<AssetInfo[]>([])
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [toDelete, setToDelete] = useState<AssetRef | null>(null)
  const [message, setMessage] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    designerApi.listAssets(definitionId).then(setInfos).catch(() => setInfos([]))
  }, [definitionId])

  const totalBytes = infos.reduce((n, a) => n + a.size, 0)
  const sizeOf = (id: string): number => infos.find(i => i.id === id)?.size ?? 0

  function pick(f: File | null): void {
    setError(null)
    setFile(f)
    if (!f) return
    if (!TYPES.includes(f.type)) { setError('That file type is not allowed. Use PNG, JPEG, WebP or GIF.'); setFile(null); return }
    if (f.size > ASSET_LIMITS.maxFileBytes) { setError(`That file is ${kb(f.size)}. Each image can be at most 3 MB.`); setFile(null); return }
    if (manifest.length >= ASSET_LIMITS.maxFiles) { setError('This game already has 120 images. Delete one to add another.'); setFile(null); return }
    if (totalBytes + f.size > ASSET_LIMITS.maxTotalBytes) { setError('Adding this would go over the 40 MB limit for this game.'); setFile(null); return }
    setName(suggestName(f.name, manifest.map(m => m.name)))
  }

  const nameTaken = manifest.some(m => m.name === name)
  const nameError = file && (!NAME_OK.test(name) ? 'Use 1 to 40 characters: a to z, 0 to 9, - and _.' : nameTaken ? 'That name is already used. Pick another.' : null)

  async function upload(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    if (!file || nameError) return
    setBusy(true)
    setError(null)
    try {
      const info = await designerApi.uploadAsset(definitionId, file, name)
      setInfos(l => [...l, info])
      update(d => ({ ...d, assets: [...(d.assets ?? []), { name: info.name, id: info.id, ...(info.width && info.height ? { width: info.width, height: info.height } : {}) }] }))
      setMessage(`Uploaded ${info.name}`)
      setFile(null)
      setName('')
      if (inputRef.current) inputRef.current.value = ''
    } catch (ex) {
      setError(ex instanceof ApiError ? ex.message : 'The upload failed. Try again.')
    } finally { setBusy(false) }
  }

  async function remove(a: AssetRef): Promise<void> {
    try {
      await designerApi.deleteAsset(definitionId, a.id)
      setInfos(l => l.filter(i => i.id !== a.id))
      update(d => {
        const st = d.style
        const boards = st?.boards ? Object.fromEntries(Object.entries(st.boards).map(([k, v]) => [k, v.image === a.name ? { ...v, image: undefined } : v])) : undefined
        return {
          ...d,
          assets: (d.assets ?? []).filter(x => x.id !== a.id),
          style: st ? {
            ...st,
            backgroundImage: st.backgroundImage === a.name ? undefined : st.backgroundImage,
            cardBackImage: st.cardBackImage === a.name ? undefined : st.cardBackImage,
            boards,
          } : st,
        }
      })
      setMessage(`Deleted ${a.name}`)
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : 'Could not delete the image.')
    }
    setToDelete(null)
  }

  const uses = toDelete ? styleUsesOf(def, toDelete.name) : []

  return (
    <div className="dz-art">
      <p className="sr-only" role="status" aria-live="polite">{message}</p>
      <p className="dz-hint">
        PNG, JPEG, WebP or GIF. Up to 3 MB each, 120 images and 40 MB per game.
        {' '}Using {manifest.length} of 120 images, {kb(totalBytes)} of 40 MB.
      </p>
      {!readOnly && (
        <form className="dz-upload" onSubmit={e => void upload(e)}>
          <div className="dz-field">
            <label className="dz-label" htmlFor="dz-art-file">Image file</label>
            <input id="dz-art-file" ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e => pick(e.target.files?.[0] ?? null)} />
          </div>
          {file && (
            <div className="dz-field">
              <label className="dz-label" htmlFor="dz-art-name">Name</label>
              <input id="dz-art-name" type="text" value={name} autoComplete="off" spellCheck={false}
                aria-invalid={nameError ? true : undefined} aria-describedby="dz-art-name-hint"
                onChange={e => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 40))} />
              <p id="dz-art-name-hint" className="dz-hint">Rules and settings refer to the image by this name.</p>
              {nameError && <p className="dz-diag dz-diag-error"><span aria-hidden="true">{'\u2716'} </span>Error: {nameError}</p>}
            </div>
          )}
          {file && <button type="submit" className="btn btn-primary dz-tap" disabled={busy || !!nameError} aria-busy={busy}>{busy ? 'Uploading\u2026' : 'Upload image'}</button>}
        </form>
      )}
      {error && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {error}</p>}

      {manifest.length === 0 ? (
        <p className="dz-hint">No images yet.</p>
      ) : (
        <ul className="dz-thumbs" aria-label="Uploaded images">
          {manifest.map(a => (
            <li key={a.id} className="dz-thumb">
              <img src={assetUrl(a.id)} alt="" className="dz-thumb-img" />
              <span className="dz-thumb-name">{a.name}</span>
              <span className="dz-thumb-size">{kb(sizeOf(a.id))}</span>
              {!readOnly && <button type="button" className="btn btn-danger btn-sm dz-tap" aria-label={`Delete image ${a.name}`} onClick={() => setToDelete(a)}>Delete</button>}
            </li>
          ))}
        </ul>
      )}

      {toDelete && (
        <Dialog title={`Delete ${toDelete.name}?`} onClose={() => setToDelete(null)} initialFocusSelector="[data-initial]">
          <p>This cannot be undone.</p>
          {uses.length > 0 && <p className="dz-diag dz-diag-warning"><span aria-hidden="true">{'\u25B2'} </span>Warning: This image is still used for {uses.join(', ')}. Those settings will be cleared.</p>}
          <div className="dz-actions">
            <button type="button" data-initial className="btn btn-secondary dz-tap" onClick={() => setToDelete(null)}>Cancel</button>
            <button type="button" className="btn btn-danger dz-tap" onClick={() => void remove(toDelete)}>Delete image</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

/** Dropdown of asset names with a thumbnail of the current choice. */
export function AssetPicker({ id, label, value, assets, onChange, readOnly, describedBy }: {
  id: string
  label: string
  value: string | undefined
  assets: AssetRef[]
  onChange: (name: string | undefined) => void
  readOnly: boolean
  describedBy?: string
}) {
  const current = assets.find(a => a.name === value)
  return (
    <div className="dz-picker">
      <select id={id} aria-label={label} value={value ?? ''} disabled={readOnly} aria-describedby={describedBy} onChange={e => onChange(e.target.value || undefined)}>
        <option value="">None</option>
        {value && !current && <option value={value}>{value} (missing)</option>}
        {assets.map(a => <option key={a.id} value={a.name}>{a.name}</option>)}
      </select>
      {current && <img className="dz-picker-img" src={assetUrl(current.id)} alt="" />}
    </div>
  )
}
