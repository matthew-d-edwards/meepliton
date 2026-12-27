import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DefinitionRole, DefinitionVisibility, Diagnostic, ExpansionInfo, GameDefinition } from '../../engine/types'
import { ApiError, designerApi } from './api'
import { latestWins } from './latestWins'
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
  /**
   * Runs a change the server makes to the game itself (a replaced picture) in the saves' queue, and takes on the revision it
   * answers with, so the next save builds on it.
   */
  moveOn: <T extends { revision?: number }>(change: () => Promise<T>) => Promise<T>
  /** After a 409: discard local edits and load the server copy. */
  reloadLatest: () => Promise<void>
}

const VALIDATE_DEBOUNCE_MS = 800
/** A browser carries 64 KB of such requests at once: the save on its way and the two a closing page sends. */
const KEPT_ALIVE = 20_000
/** How long to wait before each new try of a save the server was too busy for. */
const BUSY_WAITS_MS = [1000, 2000, 4000, 8000, 16000, 30000]

/** A busy server (429) is waited out, quietly: the same save is sent again, a little later each time. */
export async function whenNotBusy<T>(send: () => Promise<T>, waits: readonly number[] = BUSY_WAITS_MS): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await send()
    } catch (e) {
      const wait = waits[i]
      if (!(e instanceof ApiError && e.status === 429) || wait === undefined) throw e
      await new Promise(done => setTimeout(done, wait))
    }
  }
}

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
  const [validations] = useState(() => latestWins())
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
      validations.put(async () => {
        if (seq !== validateSeq.current) return false
        try {
          const r = await designerApi.validate(stripAbsent(definition, absentRef.current))
          if (seq === validateSeq.current) setDiagnostics(r.diagnostics)
        } catch (e) {
          // A busy server is asked again; anything else leaves the previous diagnostics in place.
          return e instanceof ApiError && e.status === 429 && seq === validateSeq.current
        }
        return false
      })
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
    if (!defRef.current) return false
    let def = stripAbsent(defRef.current, absentRef.current)
    setSaveState('saving')
    validateSeq.current++ // drop in-flight validations; the save response carries fresh diagnostics
    try {
      // What is sent after a wait is the game as it is by then.
      // Sent so that the browser finishes it even if the page goes away at once (it does so only for a small game).
      const res = await whenNotBusy(() => { def = stripAbsent(defRef.current!, absentRef.current); return designerApi.save(id, def, rev, JSON.stringify(def).length < KEPT_ALIVE) })
      revRef.current = res.revision // a save that is waiting builds on this one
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

  // One save at a time, in the order asked for, so a save never meets its own earlier one as someone else's.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  // At most one save waits behind the one on its way: it sends the game as it is when its turn comes.
  const waiting = useRef<Promise<boolean> | null>(null)
  const save = useCallback(() => {
    if (waiting.current) return waiting.current
    const run: Promise<boolean> = queue.current.then(() => { waiting.current = null; return doSave(revRef.current) })
    waiting.current = run
    queue.current = run
    return run
  }, [doSave])

  // A page that is closing sends what is unsaved at once. With a save still on its way the server may or may not have it
  // yet, so the last words are sent for both revisions; one of the two is refused.
  const unsaved = useRef(false)
  unsaved.current = dirty && myRole !== 'viewer' && !isExample
  const sending = saveState === 'saving'
  useEffect(() => {
    const flush = () => {
      if (!unsaved.current || !defRef.current) return
      const def = stripAbsent(defRef.current, absentRef.current)
      for (const rev of sending ? [revRef.current, revRef.current + 1] : [revRef.current]) void designerApi.save(id, def, rev, true).catch(() => { /* nobody is left to tell */ })
    }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [id, sending])

  const moveOn = useCallback(<T extends { revision?: number }>(change: () => Promise<T>) => {
    waiting.current = null // a save asked for from here on goes after the change
    const run = queue.current.then(async () => {
      const made = await change()
      // Any other number means someone else changed the game too: the next save then says so.
      if (made.revision === revRef.current + 1) {
        revRef.current = made.revision
        setRevision(made.revision)
      }
      return made
    })
    queue.current = run.catch(() => { /* the caller is told */ })
    return run
  }, [])

  const reloadLatest = useCallback(async () => {
    const detail = await designerApi.get(id)
    apply(detail.content, detail.revision)
    setSaveState('idle')
    setSaveMessage('')
  }, [id, apply])

  const setSharingLocal = useCallback((v: DefinitionVisibility, a: boolean) => { setVisibility(v); setAllowCopy(a) }, [])

  return {
    loadState, loadError, isExample, isMine, myRole, visibility, allowCopy, ownerName, expansions, setSharingLocal,
    readOnly: isExample || !(myRole === 'owner' || myRole === 'editor'), definition, revision, dirty, diagnostics,
    saveState, saveMessage, setDefinition, replaceDefinition, save, moveOn, reloadLatest,
  }
}
