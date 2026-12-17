import { KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import type { Catalog, DefinitionDetail, GameDefinition, OptionValue, TableSetupRequest } from '../../engine/types'
import { ApiError, designerApi } from './api'
import { DesignerContext, TabId, fieldId, tabForPath } from './context'
import type { FocusRequest } from './context'
import { PreviewBar } from './PreviewBar'
import { ProblemsPanel } from './ProblemsPanel'
import { TableSetupDialog, needsSetup } from './TableSetup'
import { mergeForNames } from './expansion'
import { allOptions, defaultValues } from './options'
import type { OptionValues } from './options'
import { OptionsTab } from './tabs/OptionsTab'
import { BasicsTab } from './tabs/BasicsTab'
import { JsonTab } from './tabs/JsonTab'
import { LookTab } from './tabs/LookTab'
import { PiecesTab } from './tabs/PiecesTab'
import { RulesTab } from './tabs/RulesTab'
import { SharingTab } from './tabs/SharingTab'
import { TestTab } from './tabs/TestTab'
import { Dialog } from './ui'
import { useDefinitionEditor } from './useDefinitionEditor'
import './designer.css'

const ALL_TABS: { id: TabId; label: string }[] = [
  { id: 'basics', label: 'Basics' },
  { id: 'options', label: 'Options & variants' },
  { id: 'pieces', label: 'Pieces & places' },
  { id: 'rules', label: 'Rules' },
  { id: 'look', label: 'Look & art' },
  { id: 'test', label: 'Test' },
  { id: 'sharing', label: 'Sharing' },
  { id: 'json', label: 'JSON' },
]

function tabFromHash(hash: string, tabs: { id: TabId }[]): TabId {
  const id = hash.replace('#', '')
  return tabs.some(t => t.id === id) ? (id as TabId) : 'basics'
}

function downloadJson(name: string, value: unknown): void {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${(name || 'game').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}.json`
  a.click()
  URL.revokeObjectURL(url)
}

export default function ClassicEditorPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const editor = useDefinitionEditor(id)
  const { definition, readOnly, dirty, diagnostics, saveState } = editor

  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null)
  const [problemsOpen, setProblemsOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [playing, setPlaying] = useState(false)
  const [playError, setPlayError] = useState<string | null>(null)
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [conflictBusy, setConflictBusy] = useState(false)
  const [confirmReload, setConfirmReload] = useState(false)
  const [base, setBase] = useState<GameDefinition | null>(null)
  const [baseDetail, setBaseDetail] = useState<DefinitionDetail | null>(null)
  const [baseProblem, setBaseProblem] = useState<string | null>(null)
  const [previewOverrides, setPreviewOverrides] = useState<OptionValues>({})
  const [setupOpen, setSetupOpen] = useState(false)
  const [makingExpansion, setMakingExpansion] = useState(false)
  const [expansionError, setExpansionError] = useState<string | null>(null)
  const extendsId = definition?.extends ?? null
  const canShare = editor.myRole === 'owner' || editor.myRole === 'editor'
  const TABS = useMemo(() => ALL_TABS.filter(t => t.id !== 'sharing' || canShare), [canShare])
  const tab = tabFromHash(location.hash, TABS)
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const lastProblemCount = useRef<number | null>(null)

  const announce = useCallback((msg: string) => {
    setAnnouncement('')
    window.setTimeout(() => setAnnouncement(msg), 30)
  }, [])

  useEffect(() => {
    designerApi.catalog().then(setCatalog).catch(() => setCatalog(null))
  }, [])

  // An expansion shows its base game's elements (section 16.3).
  useEffect(() => {
    setBase(null); setBaseDetail(null); setBaseProblem(null)
    if (!extendsId) return
    let cancelled = false
    designerApi.get(extendsId)
      .then(d => { if (!cancelled) { setBase(d.content); setBaseDetail(d) } })
      .catch(() => { if (!cancelled) setBaseProblem('The base game could not be opened, so its parts are not shown. It may have been deleted or made private.') })
    return () => { cancelled = true }
  }, [extendsId])

  useEffect(() => {
    if (editor.loadState === 'forbidden') navigate('/designer', { replace: true })
  }, [editor.loadState, navigate])

  useEffect(() => {
    const n = diagnostics.length
    if (lastProblemCount.current !== null && lastProblemCount.current !== n) {
      announce(n === 0 ? 'No problems found' : `Validation found ${n} problem${n === 1 ? '' : 's'}`)
    }
    lastProblemCount.current = n
  }, [diagnostics.length, announce])

  useEffect(() => {
    if (saveState === 'saved' || saveState === 'failed') announce(editor.saveMessage)
  }, [saveState, editor.saveMessage, announce])

  useEffect(() => {
    if (!dirty || readOnly) return
    const h = (e: BeforeUnloadEvent): void => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty, readOnly])

  useEffect(() => {
    const h = (e: globalThis.KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!readOnly) void editor.save()
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [readOnly, editor])

  const setTab = useCallback((t: TabId) => {
    setExpanded(null)
    navigate({ search: location.search, hash: `#${t}` }, { replace: true })
  }, [navigate])

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, index: number): void {
    let next = index
    if (e.key === 'ArrowRight') next = (index + 1) % TABS.length
    else if (e.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = TABS.length - 1
    else return
    e.preventDefault()
    setTab(TABS[next].id)
    tabRefs.current[TABS[next].id]?.focus()
  }

  function jumpTo(path: string): void {
    const target = tabForPath(path)
    setProblemsOpen(false)
    setExpanded(null)
    navigate({ search: location.search, hash: `#${target}` }, { replace: true })
    setFocusRequest(r => ({ path, nonce: (r?.nonce ?? 0) + 1 }))
  }

  useEffect(() => {
    if (!focusRequest) return
    const handle = window.setTimeout(() => {
      let p = focusRequest.path
      while (p) {
        const el = document.getElementById(fieldId(p))
        if (el) { el.focus(); el.scrollIntoView({ block: 'center' }); return }
        const cut = Math.max(p.lastIndexOf('.'), p.lastIndexOf('['))
        if (cut <= 0) break
        p = p.slice(0, cut)
      }
      document.getElementById('dz-tabpanel')?.focus()
    }, 80)
    return () => window.clearTimeout(handle)
  }, [focusRequest])

  const options = useMemo(() => (definition ? allOptions(definition, base) : []), [definition, base])
  const previewValues = useMemo(() => {
    const out = defaultValues(options)
    for (const o of options) if (o.id in previewOverrides) out[o.id] = previewOverrides[o.id]
    return out
  }, [options, previewOverrides])

  // An expansion is played together with its base game, so the table is created from the base.
  const playTarget = definition?.extends ?? id
  const setupExpansions = useMemo(() => {
    if (!definition) return []
    if (!definition.extends) return editor.expansions
    const list = baseDetail?.expansions ?? []
    return list.some(e => e.id === id) ? list : [...list, { id, name: definition.meta.name, ownerName: null, isValid: true }]
  }, [definition, editor.expansions, baseDetail, id])

  function requestPlay(): void {
    if (!definition) return
    setPlayError(null)
    if (definition.extends || needsSetup(options, setupExpansions)) setSetupOpen(true)
    else void play()
  }

  async function play(setup?: TableSetupRequest): Promise<void> {
    setPlayError(null)
    setPlaying(true)
    try {
      if (dirty && !readOnly) {
        const ok = await editor.save()
        if (!ok) { setPlayError('The game could not be saved, so it was not started.'); return }
      }
      const room = await designerApi.play(playTarget, setup)
      setSetupOpen(false)
      navigate(`/room/${room.roomId}`)
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) {
        setPlayError(e.diagnostics[0]?.message ?? e.message)
        try { await editor.validateNow() } catch { /* keep going */ }
        if (!setupOpen) setProblemsOpen(true)
      } else {
        setPlayError(e instanceof Error ? e.message : 'Could not start a room.')
      }
    } finally { setPlaying(false) }
  }

  async function makeExpansion(): Promise<void> {
    if (!definition) return
    setMakingExpansion(true)
    setExpansionError(null)
    try {
      if (dirty && !readOnly && !(await editor.save())) { setExpansionError('The game could not be saved, so no expansion was made.'); return }
      const { id: newId } = await designerApi.makeExpansion({ id, name: definition.meta.name, minPlayers: definition.meta.minPlayers, maxPlayers: definition.meta.maxPlayers })
      navigate(`/designer/${newId}#options`)
    } catch (e) {
      setExpansionError(e instanceof Error ? e.message : 'Could not make an expansion.')
    } finally { setMakingExpansion(false) }
  }

  async function makeCopy(): Promise<void> {
    try {
      const { id: copyId } = await designerApi.create({ templateId: id })
      navigate(`/designer/${copyId}`)
    } catch (e) {
      setPlayError(e instanceof Error ? e.message : 'Could not make a copy.')
    }
  }

  const badgeCounts = useMemo(() => {
    const c: Record<TabId, number> = { basics: 0, options: 0, pieces: 0, rules: 0, look: 0, test: 0, sharing: 0, json: 0 }
    for (const d of diagnostics) c[tabForPath(d.path)]++
    return c
  }, [diagnostics])

  const names = useMemo(() => (definition ? mergeForNames(definition, base) : null), [definition, base])
  const ctx = useMemo(() => (definition && names ? {
    definitionId: id, catalog, definition: names, readOnly, diagnostics, expanded, setExpanded, focusRequest,
    base, baseProblem, options, previewValues,
  } : null), [id, catalog, definition, names, readOnly, diagnostics, expanded, focusRequest, base, baseProblem, options, previewValues])

  if (editor.loadState === 'loading') return <div className="dz-page"><p className="dz-loading" aria-busy="true">Loading game{'\u2026'}</p></div>
  if (editor.loadState === 'error' || !definition || !ctx) {
    return (
      <div className="dz-page">
        <div className="info-box info-error" role="alert">
          <b>Could not open this game.</b> {editor.loadError}
          <p><Link to="/designer" className="btn btn-secondary btn-sm">Back to all games</Link></p>
        </div>
      </div>
    )
  }

  const errorCount = diagnostics.filter(d => d.severity === 'error').length
  const playLabel = dirty && !readOnly ? 'Save and play now' : 'Play now'
  const canMakeExpansion = !definition.extends && (editor.myRole === 'owner' || editor.isExample || editor.allowCopy)

  return (
    <DesignerContext.Provider value={ctx}>
      <div className={`dz-page dz-editor${problemsOpen ? ' dz-problems-open' : ''}`}>
        <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

        <header className="dz-editor-header">
          <Link to="/designer" className="dz-back" onClick={e => { if (dirty && !readOnly) { e.preventDefault(); setLeaveTarget('/designer') } }}>{'\u2190'} All games</Link>
          <h1 className="dz-editor-title">{definition.meta.name || 'Untitled game'}</h1>
          <Link to={`/designer/${id}?view=workshop`} className="btn btn-secondary btn-sm dz-tap">Open in the Workshop</Link>
          {definition.extends && <span className="dz-tag dz-expansion-tag">Expansion{base ? ` of ${base.meta.name}` : ''}</span>}
          <div className="dz-header-actions">
            {!readOnly && (
              <span className={dirty ? 'dz-dirty dz-dirty-on' : 'dz-dirty'} role="status">
                {dirty ? <><span className="dz-dirty-dot" aria-hidden="true" />Unsaved changes</> : 'Saved'}
              </span>
            )}
            {!readOnly && (
              <button type="button" className="btn btn-primary dz-tap" disabled={saveState === 'saving' || !dirty} onClick={() => void editor.save()}>
                {saveState === 'saving' ? 'Saving\u2026' : 'Save'}
              </button>
            )}
            <button type="button" className="btn btn-secondary dz-tap dz-wide-only" disabled={playing} onClick={requestPlay}>{playLabel}</button>
            <div className="dz-more dz-narrow-only">
              <button type="button" className="btn btn-secondary dz-tap" aria-expanded={moreOpen} aria-haspopup="true" onClick={() => setMoreOpen(o => !o)}>More</button>
              {moreOpen && (
                <div className="dz-menu" role="group" aria-label="More actions">
                  <button type="button" className="btn btn-secondary dz-tap" disabled={playing} onClick={() => { setMoreOpen(false); requestPlay() }}>{playLabel}</button>
                </div>
              )}
            </div>
          </div>
        </header>

        {readOnly && (
          <div className="info-box info-cyan dz-banner" role="note">
            {editor.isExample
              ? <><b>This is an example.</b> Make a copy to edit it.</>
              : editor.myRole === 'tester'
                ? <><b>You are a tester.</b> You can play this game, but only its owner and editors can change it.</>
                : <><b>You can play this game but not change it.</b>{editor.ownerName ? ` It belongs to ${editor.ownerName}.` : ''}</>}
            {' '}
            {(editor.isExample || editor.allowCopy)
              ? <button type="button" className="btn btn-primary btn-sm dz-tap" onClick={() => void makeCopy()}>Make a copy</button>
              : <span>The owner has not allowed copies.</span>}
          </div>
        )}

        <PreviewBar def={definition} options={options} values={previewValues}
          onChange={(oid: string, v: OptionValue) => setPreviewOverrides(o => ({ ...o, [oid]: v }))} onReset={() => setPreviewOverrides({})} />

        {diagnostics.length > 0 && (
          <div className="dz-problems-bar">
            <button type="button" className="dz-problems-toggle" aria-expanded={problemsOpen} onClick={() => setProblemsOpen(o => !o)}>
              <span aria-hidden="true">{errorCount > 0 ? '\u2716 ' : '\u25B2 '}</span>
              {diagnostics.length} problem{diagnostics.length === 1 ? '' : 's'}
            </button>
          </div>
        )}

        <div className="dz-editor-main">
          <div className="dz-editor-col">
            <div className="dz-tabs" role="tablist" aria-label="Game sections">
              {TABS.map((t, i) => (
                <button
                  key={t.id}
                  ref={el => { tabRefs.current[t.id] = el }}
                  type="button"
                  role="tab"
                  id={`dz-tab-${t.id}`}
                  className={`dz-tab${tab === t.id ? ' on' : ''}`}
                  aria-selected={tab === t.id}
                  aria-controls="dz-tabpanel"
                  tabIndex={tab === t.id ? 0 : -1}
                  onClick={() => setTab(t.id)}
                  onKeyDown={e => onTabKey(e, i)}
                >
                  {t.label}
                  {badgeCounts[t.id] > 0 && (
                    <span className="dz-badge" aria-label={`${badgeCounts[t.id]} problem${badgeCounts[t.id] === 1 ? '' : 's'}`}>{badgeCounts[t.id]}</span>
                  )}
                </button>
              ))}
            </div>
            <div id="dz-tabpanel" className="dz-tabpanel" role="tabpanel" aria-labelledby={`dz-tab-${tab}`} tabIndex={-1}>
              {tab === 'basics' && <BasicsTab def={definition} update={editor.setDefinition} />}
              {tab === 'options' && (
                <OptionsTab def={definition} update={editor.setDefinition} expansions={editor.expansions} canMakeExpansion={canMakeExpansion}
                  makingExpansion={makingExpansion} onMakeExpansion={() => void makeExpansion()} expansionError={expansionError} />
              )}
              {tab === 'pieces' && <PiecesTab def={definition} update={editor.setDefinition} />}
              {tab === 'rules' && <RulesTab def={definition} update={editor.setDefinition} />}
              {tab === 'look' && <LookTab def={definition} update={editor.setDefinition} />}
              {tab === 'test' && (
                <TestTab def={definition} options={options} dirty={dirty} readOnly={readOnly} validateNow={editor.validateNow}
                  onPlay={requestPlay} playing={playing} playError={playError} onJump={jumpTo} announce={announce} />
              )}
              {tab === 'sharing' && canShare && (
                <SharingTab definitionId={id} role={editor.myRole === 'owner' ? 'owner' : 'editor'}
                  visibility={editor.visibility} allowCopy={editor.allowCopy} onChanged={editor.setSharingLocal}
                  dirty={dirty} errorCount={errorCount} announce={announce} />
              )}
              {tab === 'json' && <JsonTab def={definition} readOnly={readOnly} onApply={editor.replaceDefinition} announce={announce} />}
            </div>
          </div>
          {problemsOpen && diagnostics.length > 0 && (
            <ProblemsPanel items={diagnostics} onJump={jumpTo} onClose={() => setProblemsOpen(false)} />
          )}
        </div>

        {saveState === 'conflict' && (
          <Dialog title="This game changed elsewhere" role="alertdialog" onClose={editor.dismissConflict} initialFocusSelector="[data-initial]">
            <p>A newer version was saved (maybe by you, in another tab). Choose what to do with your changes.</p>
            <div className="dz-actions dz-actions-col">
              <button type="button" data-initial className="btn btn-primary dz-tap" onClick={() => downloadJson(definition.meta.name, definition)}>Download my JSON</button>
              <button type="button" className="btn btn-secondary dz-tap" disabled={conflictBusy}
                onClick={async () => { setConflictBusy(true); try { await editor.keepMine() } finally { setConflictBusy(false) } }}>
                Keep my version (replaces the other change)
              </button>
              {confirmReload ? (
                <p className="dz-confirm-line">
                  This throws away your edits.{' '}
                  <button type="button" className="btn btn-danger btn-sm dz-tap" onClick={async () => { setConfirmReload(false); await editor.reloadLatest() }}>Yes, reload</button>{' '}
                  <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setConfirmReload(false)}>No</button>
                </p>
              ) : (
                <button type="button" className="btn btn-secondary dz-tap" onClick={() => setConfirmReload(true)}>Reload latest (discard my edits)</button>
              )}
            </div>
          </Dialog>
        )}

        {setupOpen && (
          <TableSetupDialog
            gameName={definition.extends ? (base?.meta.name ?? definition.meta.name) : definition.meta.name}
            options={options}
            expansions={setupExpansions}
            lockedExpansions={definition.extends ? [id] : []}
            intro={definition.extends ? `${definition.meta.name} is an expansion, so it is played together with ${base?.meta.name ?? 'its base game'}.` : undefined}
            busy={playing}
            error={playError}
            onStart={s => void play(s)}
            onCancel={() => setSetupOpen(false)}
          />
        )}

        {leaveTarget && (
          <Dialog title="Leave without saving?" onClose={() => setLeaveTarget(null)} initialFocusSelector="[data-initial]">
            <p>You have changes that are not saved.</p>
            <div className="dz-actions">
              <button type="button" data-initial className="btn btn-secondary dz-tap" onClick={() => setLeaveTarget(null)}>Keep editing</button>
              <button type="button" className="btn btn-danger dz-tap" onClick={() => navigate(leaveTarget)}>Leave</button>
              <button type="button" className="btn btn-primary dz-tap" onClick={async () => { if (await editor.save()) navigate(leaveTarget) }}>Save and leave</button>
            </div>
          </Dialog>
        )}
      </div>
    </DesignerContext.Provider>
  )
}
