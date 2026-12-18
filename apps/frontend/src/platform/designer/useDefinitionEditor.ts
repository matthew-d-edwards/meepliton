import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DefinitionRole, DefinitionVisibility, Diagnostic, ExpansionInfo, GameDefinition } from '../../engine/types'
import { ApiError, designerApi } from './api'
import { SectionKey, absentSections, stripAbsent, withSections } from './withSections'

export type LoadState = 'loading' | 'ready' | 'forbidden' | 'error'
export type SaveState = 'idle' | 'saving' | 'saved' | 'failed' | 'conflict'

export interface DefinitionEditor {
  loadState: LoadState
  loadError: string | null
  isExample: boolean
  isMine: boolean
  myRole: DefinitionRole
  visibility: DefinitionVisibility
  allowCopy: boolean
  ownerName: string | null
  /** Expansions of this game the caller may use (section 16.4). */
  expansions: ExpansionInfo[]
  setSharingLocal: (visibility: DefinitionVisibility, allowCopy: boolean) => void
  readOnly: boolean
  definition: GameDefinition | null
  revision: number
  dirty: boolean
  diagnostics: Diagnostic[]
  saveState: SaveState
  saveMessage: string
  setDefinition: (update: (d: GameDefinition) => GameDefinition) => void
  replaceDefinition: (d: GameDefinition) => void
  /** Resolves true when the content is stored. */
  save: () => Promise<boolean>
  validateNow: () => Promise<Diagnostic[]>
  /** After a 409: discard local edits and load the server copy. */
  reloadLatest: () => Promise<void>
  /** After a 409: re-save my version on top of the newest revision. */
  keepMine: () => Promise<boolean>
  dismissConflict: () => void
}

const VALIDATE_DEBOUNCE_MS = 800

export function useDefinitionEditor(id: string): DefinitionEditor {
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isExample, setIsExample] = useState(false)
  const [isMine, setIsMine] = useState(false)
  const [myRole, setMyRole] = useState<DefinitionRole>('viewer')
  const [visibility, setVisibility] = useState<DefinitionVisibility>('private')
  const [allowCopy, setAllowCopy] = useState(false)
  const [ownerName, setOwnerName] = useState<string | null>(null)
  const [expansions, setExpansions] = useState<ExpansionInfo[]>([])
  const [definition, setDef] = useState<GameDefinition | null>(null)
  const [revision, setRevision] = useState(0)
  const [savedJson, setSavedJson] = useState('')
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([])
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [saveMessage, setSaveMessage] = useState('')

  const defRef = useRef<GameDefinition | null>(null)
  const revRef = useRef(0)
  defRef.current = definition
  revRef.current = revision
  const validateSeq = useRef(0)
  /** Lists the stored definition leaves out (an add-on): given empty lists while editing, dropped again when still empty. */
  const absentRef = useRef<SectionKey[]>([])

  const apply = useCallback((d: GameDefinition, rev: number) => {
    absentRef.current = absentSections(d)
    setDef(withSections(d))
    setRevision(rev)
    setSavedJson(JSON.stringify(d))
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoadState('loading')
    designerApi.get(id)
      .then(detail => {
        if (cancelled) return
        setIsExample(detail.isExample)
        setIsMine(detail.isMine)
        setMyRole(detail.myRole)
        setVisibility(detail.visibility)
        setAllowCopy(detail.allowCopy)
        setOwnerName(detail.ownerName)
        setExpansions(detail.expansions ?? [])
        apply(detail.content, detail.revision)
        setLoadState('ready')
      })
      .catch((e: unknown) => {
        if (cancelled) return
        if (e instanceof ApiError && (e.status === 403 || e.status === 404)) setLoadState('forbidden')
        else setLoadState('error')
        setLoadError(e instanceof Error ? e.message : 'Could not load this game.')
      })
    return () => { cancelled = true }
  }, [id, apply])

  const json = useMemo(() => (definition ? JSON.stringify(stripAbsent(definition, absentRef.current)) : ''), [definition])
  const dirty = definition !== null && json !== savedJson

  // Debounced validation; the latest response wins.
  useEffect(() => {
    if (!definition || loadState !== 'ready') return
    const seq = ++validateSeq.current
    const handle = window.setTimeout(() => {
      designerApi.validate(stripAbsent(definition, absentRef.current))
        .then(r => { if (seq === validateSeq.current) setDiagnostics(r.diagnostics) })
        .catch(() => { /* leave the previous diagnostics in place */ })
    }, VALIDATE_DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [json, loadState])

  const setDefinition = useCallback((update: (d: GameDefinition) => GameDefinition) => {
    setDef(prev => (prev ? update(prev) : prev))
    setSaveState(s => (s === 'saved' || s === 'failed' ? 'idle' : s))
  }, [])

  const replaceDefinition = useCallback((d: GameDefinition) => setDef(d), [])

  const doSave = useCallback(async (rev: number): Promise<boolean> => {
    const current = defRef.current
    if (!current) return false
    const def = stripAbsent(current, absentRef.current)
    setSaveState('saving')
    validateSeq.current++ // drop in-flight validations; the save response carries fresh diagnostics
    try {
      const res = await designerApi.save(id, def, rev)
      setRevision(res.revision)
      setSavedJson(JSON.stringify(def))
      setDiagnostics(res.diagnostics)
      setSaveState('saved')
      setSaveMessage(`Saved, revision ${res.revision}`)
      return true
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setSaveState('conflict')
        setSaveMessage('This game changed elsewhere')
      } else {
        setSaveState('failed')
        setSaveMessage(e instanceof Error ? `Save failed: ${e.message}` : 'Save failed')
      }
      return false
    }
  }, [id])

  const save = useCallback(() => doSave(revRef.current), [doSave])

  const validateNow = useCallback(async (): Promise<Diagnostic[]> => {
    const current = defRef.current
    if (!current) return []
    const seq = ++validateSeq.current
    const r = await designerApi.validate(stripAbsent(current, absentRef.current))
    if (seq === validateSeq.current) setDiagnostics(r.diagnostics)
    return r.diagnostics
  }, [])

  const reloadLatest = useCallback(async () => {
    const detail = await designerApi.get(id)
    apply(detail.content, detail.revision)
    setSaveState('idle')
    setSaveMessage('')
  }, [id, apply])

  const keepMine = useCallback(async () => {
    const detail = await designerApi.get(id)
    setRevision(detail.revision)
    revRef.current = detail.revision
    return doSave(detail.revision)
  }, [id, doSave])

  const setSharingLocal = useCallback((v: DefinitionVisibility, a: boolean) => { setVisibility(v); setAllowCopy(a) }, [])

  const dismissConflict = useCallback(() => setSaveState('idle'), [])

  return {
    loadState, loadError, isExample, isMine, myRole, visibility, allowCopy, ownerName, expansions, setSharingLocal,
    readOnly: isExample || !(myRole === 'owner' || myRole === 'editor'), definition, revision, dirty, diagnostics,
    saveState, saveMessage, setDefinition, replaceDefinition, save, validateNow, reloadLatest, keepMine, dismissConflict,
  }
}
