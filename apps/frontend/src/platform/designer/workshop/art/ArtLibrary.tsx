import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import type { AssetInfo, AssetRef } from '../../../../engine/types'
import { ASSET_LIMITS, ApiError, assetUrl, designerApi } from '../../api'
import { useDesigner } from '../../context'
import { Dialog } from '../../ui'
import { refreshAsset } from '../../../../games/custom/images'
import { useWorkshop } from '../ctx'
import type { AssetUse } from './artModel'
import { assetUses, kb, NAME_OK, removeAsset, renameAsset } from './artModel'
import { fileProblem, uploadFiles } from './artApi'
import { SheetDialog } from './SheetDialog'
import './art.css'

type Busy = null | string

/** The art library: every picture of the game, with its size, where it is used, and what you can do with it. */
export function ArtLibrary({ onClose, focusAsset }: { onClose: () => void; focusAsset?: string }) {
  const ws = useWorkshop()
  const { definitionId } = useDesigner()
  const def = ws.def
  const manifest = def.assets ?? []
  const [infos, setInfos] = useState<AssetInfo[]>([])
  const [busy, setBusy] = useState<Busy>(null)
  const [status, setStatus] = useState('')
  const [problems, setProblems] = useState<string[]>([])
  const [over, setOver] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameText, setRenameText] = useState('')
  const [toDelete, setToDelete] = useState<AssetRef | null>(null)
  const [usesOf, setUsesOf] = useState<AssetRef | null>(null)
  const [slicing, setSlicing] = useState<AssetRef | null>(null)
  const [bump, setBump] = useState(0)
  const addInput = useRef<HTMLInputElement>(null)
  const replaceInput = useRef<HTMLInputElement>(null)
  const replaceTarget = useRef<AssetRef | null>(null)

  const reload = useCallback(() => { designerApi.listAssets(definitionId).then(setInfos).catch(() => undefined) }, [definitionId])
  useEffect(reload, [reload])

  const infoOf = (a: AssetRef): AssetInfo | undefined => infos.find(i => i.id === a.id)
  const total = infos.filter(i => manifest.some(a => a.id === i.id)).reduce((n, i) => n + i.size, 0)
  const say = (m: string): void => { setStatus(m); ws.announce(m) }

  async function add(files: File[]): Promise<void> {
    if (ws.readOnly || files.length === 0) return
    setBusy(`Adding ${files.length} ${files.length === 1 ? 'picture' : 'pictures'}\u2026`)
    setProblems([])
    const res = await uploadFiles(definitionId, def, files, total)
    setBusy(null)
    setProblems(res.problems)
    if (res.added.length > 0) {
      const names = res.added.map(a => a.name)
      ws.commit(`Add ${names.length === 1 ? `picture ${names[0]}` : `${names.length} pictures`}`, d => ({ def: { ...d, assets: [...(d.assets ?? []), ...res.added] }, message: `Added ${names.length === 1 ? `picture ${names[0]}` : `${names.length} pictures: ${names.join(', ')}`}.` }))
      say(`Added ${names.join(', ')}.`)
      reload()
    }
    if (res.problems.length > 0) ws.announce(res.problems[0])
  }

  function onDrop(e: DragEvent<HTMLElement>): void {
    e.preventDefault(); setOver(false)
    void add(Array.from(e.dataTransfer.files))
  }
  // Pasting works anywhere in the dialog, as long as the focus is not in a text box.
  useEffect(() => {
    const h = (e: ClipboardEvent): void => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      const files = Array.from(e.clipboardData?.files ?? []).filter(f => f.type.startsWith('image/'))
      if (files.length === 0) return
      e.preventDefault(); e.stopPropagation()
      void add(files)
    }
    document.addEventListener('paste', h, true)
    return () => document.removeEventListener('paste', h, true)
  })

  async function replace(a: AssetRef, f: File): Promise<void> {
    const why = fileProblem(f, { ...def, assets: [] })
    if (why) { setProblems([why]); return }
    setBusy(`Replacing ${a.name}\u2026`)
    setProblems([])
    try {
      const info = await designerApi.replaceAsset(definitionId, a.id, f)
      refreshAsset(a.id)
      setBump(n => n + 1)
      if (info.width && info.height) ws.commit(`Replace picture ${a.name}`, d => ({ def: { ...d, assets: (d.assets ?? []).map(x => (x.id === a.id ? { ...x, width: info.width, height: info.height } : x)) }, message: `Replaced ${a.name}. Everything that uses it now shows the new picture.` }))
      say(`Replaced ${a.name}. Everything that uses it now shows the new picture.`)
      reload()
    } catch (e) {
      setProblems([e instanceof ApiError || e instanceof Error ? e.message : 'The picture could not be replaced. Check the file and try again.'])
    } finally { setBusy(null) }
  }

  function startRename(a: AssetRef): void { setRenaming(a.name); setRenameText(a.name) }
  const renameProblem = renaming === null ? null
    : !NAME_OK.test(renameText) ? 'Use 1 to 40 characters: a to z, 0 to 9, - and _.'
    : renameText !== renaming && manifest.some(m => m.name === renameText) ? 'Another picture already has that name.' : null
  /** The rename box goes away: put focus back on the button that opened it, so it is not lost. */
  function endRename(name: string): void {
    setRenaming(null)
    window.setTimeout(() => document.getElementById(`dz-art-rnbtn-${name}`)?.focus(), 0)
  }
  function finishRename(): void {
    if (renaming === null || renameProblem) return
    const from = renaming, to = renameText
    endRename(to === from ? from : to)
    if (from === to) return
    const n = assetUses(def, from).length
    ws.commit(`Rename picture ${from}`, d => ({ def: renameAsset(d, from, to), message: `Renamed ${from} to ${to}${n > 0 ? `, and ${n} place${n === 1 ? '' : 's'} that use it` : ''}.` }))
    say(`Renamed ${from} to ${to}.`)
  }

  async function doDelete(a: AssetRef): Promise<void> {
    setToDelete(null)
    try {
      await designerApi.deleteAsset(definitionId, a.id)
      ws.commit(`Delete picture ${a.name}`, d => ({ def: removeAsset(d, a.name), message: `Deleted picture ${a.name}.` }))
      say(`Deleted ${a.name}.`)
      reload()
    } catch (e) { setProblems([e instanceof Error ? e.message : 'The picture could not be deleted. Try again.']) }
  }

  const deleteUses = useMemo(() => (toDelete ? assetUses(def, toDelete.name) : []), [toDelete, def])
  const used = useMemo(() => new Map(manifest.map(a => [a.name, assetUses(def, a.name).length])), [def, manifest])

  useEffect(() => { if (focusAsset) document.getElementById(`dz-art-card-${focusAsset}`)?.scrollIntoView({ block: 'center' }) }, [focusAsset])

  return (
    <>
      <Dialog title="Art library" onClose={onClose} wide>
        <p className="dz-hint">PNG, JPEG, WebP or GIF, up to 3 MB each. You can drag pictures in, paste them, or choose files. Add several at once.</p>
        <div className="dz-art-meter">
          <meter min={0} max={ASSET_LIMITS.maxTotalBytes} value={total} aria-label="Space used" />
          <span><strong>{manifest.length}</strong> of {ASSET_LIMITS.maxFiles} pictures, <strong>{kb(total)}</strong> of 40 MB used</span>
        </div>
        {!ws.readOnly && (
          <div className={`dz-art-drop${over ? ' dz-art-over' : ''}`} onDragOver={e => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
            <button type="button" className="btn btn-primary dz-tap" disabled={busy !== null} onClick={() => addInput.current?.click()}>Add pictures...</button>
            <span>or drop pictures here, or paste them</span>
            <input ref={addInput} type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" tabIndex={-1} aria-label="Choose pictures to add" data-testid="art-add-input"
              onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void add(f) }} />
            <input ref={replaceInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" tabIndex={-1} aria-label="Choose the new picture" data-testid="art-replace-input"
              onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; const a = replaceTarget.current; if (f && a) void replace(a, f) }} />
          </div>
        )}
        <p className="sr-only" role="status" aria-live="polite">{status}</p>
        {busy && <p className="dz-art-busy" role="status" aria-busy="true">{busy}</p>}
        {problems.length > 0 && (
          <ul className="dz-art-problems" role="alert">{problems.map((p, i) => <li key={i} className="dz-diag dz-diag-error"><span aria-hidden="true">{'\u2716'} </span>Error: {p}</li>)}</ul>
        )}

        {manifest.length === 0 ? <p className="dz-hint">No pictures yet. Add some to give your pieces, boards and table a look.</p> : (
          <ul className="dz-art-list" aria-label="Pictures in this game">
            {manifest.map(a => {
              const info = infoOf(a)
              const w = a.width ?? info?.width
              const h = a.height ?? info?.height
              const n = used.get(a.name) ?? 0
              return (
                <li key={a.id} id={`dz-art-card-${a.name}`} className="dz-art-card">
                  <div className="dz-art-thumbbox"><img className="dz-art-thumb" src={`${assetUrl(a.id)}${bump ? `${assetUrl(a.id).includes('?') ? '&' : '?'}b=${bump}` : ''}`} alt={`Picture ${a.name}`} /></div>
                  <div className="dz-art-info">
                    {renaming === a.name ? (
                      <div className="dz-field">
                        <label className="dz-label" htmlFor={`dz-art-rn-${a.name}`}>New name for {a.name}</label>
                        <input id={`dz-art-rn-${a.name}`} value={renameText} autoComplete="off" spellCheck={false} aria-invalid={renameProblem ? true : undefined} aria-describedby={renameProblem ? `dz-art-rn-${a.name}-err` : undefined} autoFocus
                          onChange={e => setRenameText(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 40))}
                          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); finishRename() } else if (e.key === 'Escape') { e.stopPropagation(); endRename(a.name) } }} />
                        {renameProblem && <p id={`dz-art-rn-${a.name}-err`} className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {renameProblem}</p>}
                        <div className="dz-actions">
                          <button type="button" className="btn btn-primary btn-sm dz-tap" disabled={!!renameProblem} onClick={finishRename}>Rename</button>
                          <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => endRename(a.name)}>Cancel</button>
                        </div>
                      </div>
                    ) : <h3 className="dz-art-name">{a.name}</h3>}
                    <p className="dz-art-facts">
                      {w && h ? `${w} \u00D7 ${h} px` : 'size unknown'}{info ? `, ${kb(info.size)}` : ''}
                      {a.sheet ? `, a sheet of ${a.sheet.cols} \u00D7 ${a.sheet.rows} pictures` : ''}
                    </p>
                    <p className="dz-art-facts">{n === 0 ? 'Not used yet.' : `Used in ${n} place${n === 1 ? '' : 's'}.`}</p>
                    {!ws.readOnly && renaming !== a.name && (
                      <div className="dz-art-btns">
                        <button type="button" id={`dz-art-rnbtn-${a.name}`} className="btn btn-secondary btn-sm dz-tap" onClick={() => startRename(a)}>Rename<span className="sr-only"> {a.name}</span></button>
                        <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={busy !== null} onClick={() => { replaceTarget.current = a; replaceInput.current?.click() }}>Replace<span className="sr-only"> {a.name}</span></button>
                        <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setSlicing(a)}>{a.sheet ? 'Change the sheet' : 'This image holds many pictures'}<span className="sr-only">: {a.name}</span></button>
                        <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setUsesOf(a)}>Where is this used?<span className="sr-only"> {a.name}</span></button>
                        <button type="button" className="btn btn-danger btn-sm dz-tap" onClick={() => setToDelete(a)}>Delete<span className="sr-only"> {a.name}</span></button>
                      </div>
                    )}
                    {ws.readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setUsesOf(a)}>Where is this used?<span className="sr-only"> {a.name}</span></button>}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <div className="dz-actions"><button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Done</button></div>
      </Dialog>

      {toDelete && (
        <Dialog title={`Delete ${toDelete.name}?`} onClose={() => setToDelete(null)} initialFocusSelector="[data-initial]">
          {deleteUses.length > 0
            ? <>
                <p className="dz-diag dz-diag-warning"><span aria-hidden="true">{'\u25B2'} </span>Warning: {toDelete.name} is used in {deleteUses.length} place{deleteUses.length === 1 ? '' : 's'}. If you delete it, settings that use it are cleared and rules that name it show no picture.</p>
                <UseList uses={deleteUses.slice(0, 8)} onGo={u => { setToDelete(null); onClose(); ws.select(u.thing, u.path) }} />
              </>
            : <p>Nothing uses this picture. Deleting it removes the file for good.</p>}
          <div className="dz-actions">
            <button type="button" data-initial className="btn btn-secondary dz-tap" onClick={() => setToDelete(null)}>Keep it</button>
            <button type="button" className="btn btn-danger dz-tap" onClick={() => void doDelete(toDelete)}>{deleteUses.length > 0 ? 'Delete anyway' : 'Delete picture'}</button>
          </div>
        </Dialog>
      )}
      {usesOf && (
        <Dialog title={`Where is ${usesOf.name} used?`} onClose={() => setUsesOf(null)}>
          {(() => {
            const uses = assetUses(def, usesOf.name)
            return uses.length === 0 ? <p>Nothing uses it yet.</p> : <UseList uses={uses} onGo={u => { setUsesOf(null); onClose(); ws.select(u.thing, u.path) }} />
          })()}
          <div className="dz-actions"><button type="button" className="btn btn-secondary dz-tap" onClick={() => setUsesOf(null)}>Close</button></div>
        </Dialog>
      )}
      {slicing && <SheetDialog asset={manifest.find(a => a.id === slicing.id) ?? slicing} onClose={() => setSlicing(null)} />}
    </>
  )
}

export function UseList({ uses, onGo }: { uses: AssetUse[]; onGo: (u: AssetUse) => void }) {
  return (
    <ul className="dz-uselist">
      {uses.map((u, i) => (
        <li key={`${u.path}${i}`}><button type="button" className="dz-use" onClick={() => onGo(u)}><span className="dz-use-name">{u.where}</span><code className="dz-use-snippet">{u.path}</code></button></li>
      ))}
    </ul>
  )
}
