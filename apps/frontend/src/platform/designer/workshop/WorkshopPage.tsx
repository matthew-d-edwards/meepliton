import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTheme } from '@meepliton/ui'
import {
  DndContext, DragEndEvent, DragOverEvent, DragOverlay, DragStartEvent, KeyboardSensor, MeasuringStrategy, PointerSensor, TouchSensor, useSensor, useSensors,
} from '@dnd-kit/core'
import type { Catalog, DefinitionDetail, GameDefinition, OptionValue, TableSetupRequest } from '../../../engine/types'
import { ApiError, designerApi } from '../api'
import { DesignerContext, fieldId } from '../context'
import type { FocusRequest } from '../context'
import { mergeForNames } from '../expansion'
import { allOptions, defaultValues } from '../options'
import { ComfortFold, ComfortSettings } from './ComfortCard'
import { ProblemsList } from '../ProblemsPanel'
import { TableSetupDialog, needsSetup } from '../TableSetup'
import { useMediaQuery, Dialog } from '../ui'
import { useDefinitionEditor } from '../useDefinitionEditor'
import { BasicsTab } from '../tabs/BasicsTab'
import { JsonTab } from '../tabs/JsonTab'
import { LookTab } from '../tabs/LookTab'
import { OptionsTab } from '../tabs/OptionsTab'
import { SharingTab } from '../tabs/SharingTab'
import { TestTab } from '../tabs/TestTab'
import { ExprSlot } from '../slots/RuleSlot'
import { ScriptCard } from './sentence/Cards'
import { baseEnv } from './sentence/env'
import '../designer.css'
import './workshop.css'
import { ActionMenu } from './ActionMenu'
import * as C from './commands'
import * as K from './comfort'
import * as P from './promptModel'
import * as I from './inputCmds'
import { CommandPalette, PaletteCommand } from './CommandPalette'
import { WorkshopContext, WorkshopCtx } from './ctx'
import type { ArtRequest } from './ctx'
import { ArtHost } from './art/ArtHost'
import { uploadFiles } from './art/artApi'
import { DragData, DropData, overText, planDrop } from './dnd'
import { collision, makeKeyboardGetter } from './dndKit'
import { FlowStrip } from './FlowStrip'
import { Fold, Inspector } from './Inspector'
import { AddPalette, Outline } from './LeftRail'
import { RecipeDialog } from './RecipeDialog'
import { STARTERS, applyStarter, isBlankTemplate } from './recipes'
import { MenuEntry, buildMenu } from './menus'
import { GAME, Thing, indexOfThing, itemsOfKind, nameOf, pathOfThing, problemsByThing, sectionOf, thingForPath, thingKey, usesOf } from './model'
import { TableCanvas } from './TableCanvas'
import { useHistory } from './useHistory'
import { usePreview } from './usePreview'
import { TryTable } from './TryTable'
import { findRename, isIdentifier, renameRefs } from './rename'
import { useTry } from './useTry'
import { VariantBar } from './VariantBar'
import { ArrangePanel } from './ArrangePanel'
import { WorkshopBar } from './WorkshopBar'
import type { MoreEntryDef } from './WorkshopBar'
import { CheckList } from './CheckPanel'
import { checkEntries, findStuckGame, useStuckCheck } from './stuckCheck'
import type { Variant } from './previewApi'

interface MenuState { thing: Thing; at: { x: number; y: number }; opener: HTMLElement | null }
interface Toast { id: number; text: string }

const isEditable = (el: EventTarget | null): boolean => {
  const n = el as HTMLElement | null
  return !!n && (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT' || n.isContentEditable)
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

const SHORTCUTS: [string, string][] = [
  ['Ctrl K', 'Find or do anything'],
  ['Ctrl Z', 'Undo'], ['Ctrl Shift Z or Ctrl Y', 'Redo'], ['Ctrl S', 'Save now'],
  ['F8', 'Go to the next problem'],
  ['F2', 'Rename the selected thing'], ['Ctrl D', 'Duplicate the selected thing'], ['Delete', 'Delete the selected thing'],
  ['Menu key or Shift F10', 'Open the actions for the selected thing'],
  ['Alt and the arrow keys', 'Move the selected thing in its list'],
  ['Space', 'Pick up and drop a thing you are dragging'],
]

const sectionRoot = (k: Thing['kind']): keyof GameDefinition => (sectionOf(k)?.root ?? 'components')

export default function WorkshopPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const editor = useDefinitionEditor(id)
  const { definition, readOnly, dirty, diagnostics, saveState } = editor
  const history = useHistory(definition)
  const wide = useMediaQuery('(min-width: 1101px)')
  const phone = useMediaQuery('(max-width: 699px)')

  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null)
  const [selected, setSelected] = useState<Thing>(GAME)
  const [railTab, setRailTab] = useState<'add' | 'outline'>('outline')
  const [drawer, setDrawer] = useState<'left' | 'right' | null>(null)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [problemsOpen, setProblemsOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [moveTo, setMoveTo] = useState<Thing | null>(null)
  const [usesFor, setUsesFor] = useState<Thing | null>(null)
  const [recipes, setRecipes] = useState<{ initial: string | null } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [toast, setToast] = useState<Toast | null>(null)
  const [seat, setSeat] = useState(0)
  const [seed, setSeed] = useState(1)
  const [dragging, setDragging] = useState<WorkshopCtx['dragging']>(null)
  const [overCaption, setOverCaption] = useState('')
  const [playing, setPlaying] = useState(false)
  const [playError, setPlayError] = useState<string | null>(null)
  const [setupOpen, setSetupOpen] = useState(false)
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null)
  const [conflictBusy, setConflictBusy] = useState(false)
  const [confirmReload, setConfirmReload] = useState(false)
  const [base, setBase] = useState<GameDefinition | null>(null)
  const [baseDetail, setBaseDetail] = useState<DefinitionDetail | null>(null)
  const [baseProblem, setBaseProblem] = useState<string | null>(null)
  const [addOnAsk, setAddOnAsk] = useState(false)
  const [jsonOpen, setJsonOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const { theme, toggleTheme } = useTheme()
  const [makingExpansion, setMakingExpansion] = useState(false)
  const [expansionError, setExpansionError] = useState<string | null>(null)
  const [openFold, setOpenFold] = useState<string>('basics')
  const [recover, setRecover] = useState<GameDefinition | null>(null)
  const [artReq, setArtReq] = useState<ArtRequest | null>(null)
  const pictureInput = useRef<HTMLInputElement>(null)
  const pictureTarget = useRef<Thing | null>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const shiftRef = useRef(false)
  const toastId = useRef(0)
  const toldUndo = useRef(false)
  const drawerOpener = useRef<HTMLElement | null>(null)
  const moreBtn = useRef<HTMLButtonElement>(null)
  const historyWasOpen = useRef(false)
  const problemsBtn = useRef<HTMLButtonElement>(null)
  const problemsWasOpen = useRef(false)

  const defRef = useRef<GameDefinition | null>(null)
  defRef.current = definition
  const extendsId = definition?.extends ?? null
  const canShare = editor.myRole === 'owner' || editor.myRole === 'editor'

  const announce = useCallback((msg: string) => {
    setAnnouncement('')
    window.setTimeout(() => setAnnouncement(msg), 30)
  }, [])
  const showToast = useCallback((text: string) => { setToast({ id: ++toastId.current, text }) }, [])
  useEffect(() => {
    if (!toast) return
    const h = window.setTimeout(() => setToast(t => (t && t.id === toast.id ? null : t)), 7000)
    return () => window.clearTimeout(h)
  }, [toast])

  useEffect(() => { designerApi.catalog().then(setCatalog).catch(() => setCatalog(null)) }, [])
  useEffect(() => {
    setBase(null); setBaseDetail(null); setBaseProblem(null)
    if (!extendsId) return
    let cancelled = false
    designerApi.get(extendsId)
      .then(d => { if (!cancelled) { setBase(d.content); setBaseDetail(d) } })
      .catch(() => { if (!cancelled) setBaseProblem('The base game could not be opened, so its parts are not shown. It may have been deleted or made private.') })
    return () => { cancelled = true }
  }, [extendsId])
  useEffect(() => { if (editor.loadState === 'forbidden') navigate('/designer', { replace: true }) }, [editor.loadState, navigate])

  // ── Edits: one door for everything, so everything undoes ──────────────────
  const applyDef = useCallback((next: GameDefinition, label: string, coalesce?: string): void => {
    defRef.current = next
    editor.replaceDefinition(next)
    history.push(label, next, coalesce)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor.replaceDefinition, history.push])

  const requestFocus = useCallback((path: string): void => setFocusRequest(r => ({ path, nonce: (r?.nonce ?? 0) + 1 })), [])

  const select = useCallback((t: Thing, focus?: string): void => {
    setSelected(t)
    if (!wide) setDrawer('right')
    const d = defRef.current
    const p = focus ?? (d ? pathOfThing(d, t) : null)
    if (focus && p) requestFocus(p)
  }, [wide, requestFocus])

  const commit = useCallback((label: string, cmd: C.Cmd): boolean => {
    const cur = defRef.current
    if (!cur || readOnly) return false
    const res = cmd(cur)
    if (!res) return false
    if (res.def !== cur) applyDef(res.def, res.message || label)
    if (res.select) { setSelected(res.select); if (!wide) setDrawer('right') }
    if (res.focus) requestFocus(res.focus)
    // The screen-reader announcement carries the text (the toast is not a live region, so it is not read twice);
    // the undo hint is said the first time only, so it does not repeat after every change.
    announce(toldUndo.current ? res.message : `${res.message} Undo with Control Z.`)
    toldUndo.current = true
    showToast(res.message)
    return true
  }, [readOnly, applyDef, wide, requestFocus, announce, showToast])

  // A rename follows through every rule that names the thing. While someone types a new name the in-between names
  // (empty, or not a valid name yet) change nothing; `applied` is the name the rules currently use.
  const renameTrack = useRef<{ key: string; applied: string } | null>(null)
  const update = useCallback((fn: (d: GameDefinition) => GameDefinition): void => {
    const cur = defRef.current
    if (!cur) return
    let next = fn(cur)
    if (next === cur) return
    const rn = findRename(cur, next)
    if (rn) {
      const key = `${rn.kind}:${rn.index}`
      if (renameTrack.current?.key !== key || isIdentifier(rn.from)) renameTrack.current = { key, applied: rn.from }
      const tr = renameTrack.current
      const clash = ((next[sectionRoot(rn.kind)] as unknown as { id: string }[]) ?? []).some((x, j) => j !== rn.index && x.id === rn.to)
      if (isIdentifier(rn.to) && isIdentifier(tr.applied) && !clash) {
        const res = renameRefs(next, rn.kind, tr.applied, rn.to)
        if (res.count > 0) {
          next = res.def
          const said = `Renamed ${tr.applied} to ${rn.to} in ${res.count} place${res.count === 1 ? '' : 's'} in your rules.`
          showToast(said)
          announce(said)
        }
        tr.applied = rn.to
      }
    } else renameTrack.current = null
    applyDef(next, `Edited ${nameOf(next, selected)}`, `edit:${selected.kind}:${indexOfThing(cur, selected)}`)
    // Renaming the thing being edited: keep it selected under its new name (otherwise the details jump back to the game).
    const sec = sectionOf(selected.kind)
    if (sec) {
      const i = indexOfThing(cur, selected)
      const after = ((next[sec.root] as unknown as { id: string }[] | undefined) ?? [])[i]
      if (i >= 0 && after && after.id !== selected.id) setSelected({ kind: selected.kind, id: after.id })
    }
  }, [applyDef, selected, showToast, announce])

  // Deleting something that rules still mention asks first.
  // First run: a brand-new blank game asks how to start.
  const [starterGone, setStarterGone] = useState<boolean>(() => { try { return localStorage.getItem(`meepliton.workshop.starter.${id}`) === '1' } catch { return false } })
  const dismissStarter = useCallback((): void => { setStarterGone(true); try { localStorage.setItem(`meepliton.workshop.starter.${id}`, '1') } catch { /* ignore */ } }, [id])
  const [starterError, setStarterError] = useState<string | null>(null)
  const [deleteGuard, setDeleteGuard] = useState<{ thing: Thing; uses: ReturnType<typeof usesOf> } | null>(null)
  const requestDelete = useCallback((t: Thing): void => {
    const cur = defRef.current
    if (!cur) return
    const uses = usesOf(cur, t)
    if (uses.length > 0) { setDeleteGuard({ thing: t, uses }); return }
    commit('Delete', d => C.deleteThing(d, t))
  }, [commit])

  function undo(): void {
    const label = history.entries[history.index]?.label
    const e = history.undo()
    if (!e) return
    defRef.current = e.def
    editor.replaceDefinition(e.def)
    announce(`Undid: ${label}`)
    showToast(`Undid: ${label}`)
  }
  function redo(): void {
    const e = history.redo()
    if (!e) return
    defRef.current = e.def
    editor.replaceDefinition(e.def)
    announce(`Redid: ${e.label}`)
    showToast(`Redid: ${e.label}`)
  }
  function jumpHistory(i: number): void {
    const e = history.jump(i)
    if (!e) return
    defRef.current = e.def
    editor.replaceDefinition(e.def)
    announce(`Went back to: ${e.label}`)
    setHistoryOpen(false)
  }

  // keep the selection valid after undo, delete, rename
  useEffect(() => {
    if (!definition) return
    if (selected.kind !== 'game' && selected.kind !== 'space' && indexOfThing(definition, selected) < 0) setSelected(GAME)
  }, [definition, selected])

  // ── Menus ─────────────────────────────────────────────────────────────────
  const stageHint = useMemo(() => {
    if (!definition) return undefined
    if (selected.kind === 'stage') return selected.id
    if (selected.kind === 'action') return definition.phases.find(p => p.actions?.includes(selected.id))?.id
    return undefined
  }, [definition, selected])

  const openMenu = useCallback((thing: Thing, at: { x: number; y: number }, opener: HTMLElement | null): void => {
    openerRef.current = opener
    setMenu({ thing, at, opener })
  }, [])
  const closeMenu = useCallback((): void => {
    setMenu(null)
    window.setTimeout(() => {
      // Something else already took focus (a dialog the menu item opened): leave it there.
      const a = document.activeElement
      if (a && a !== document.body && !a.closest('.dz-menu-layer')) return
      const o = openerRef.current; if (o && document.contains(o)) o.focus(); else document.getElementById('dz-inspector-name')?.focus() }, 0)
  }, [])

  const handleFiles = useCallback(async (files: File[], target: Thing | null): Promise<void> => {
    const cur = defRef.current
    if (!cur || readOnly || files.length === 0) return
    const images = files.filter(f => ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(f.type))
    if (images.length === 0) { announce('That file is not a picture. Use PNG, JPEG, WebP or GIF.'); showToast('That file is not a picture. Use PNG, JPEG, WebP or GIF.'); return }
    const res = await uploadFiles(id, cur, images.slice(0, 20))
    for (const p of res.problems) { announce(p); showToast(p) }
    const added = res.added
    if (added.length === 0) return
    const first = added[0].name
    commit(`Add picture ${first}`, d => {
      let next: GameDefinition = { ...d, assets: [...(d.assets ?? []), ...added] }
      const t = target ?? GAME
      let msg = `Added picture ${first}.`
      if (t.kind === 'piece') {
        const i = d.components.findIndex(c => c.id === t.id)
        if (i >= 0) {
          next = { ...next, components: next.components.map((c, j) => (j === i ? { ...c, props: { ...(c.props ?? {}), image: first } } : c)) }
          if (next.view?.card?.image === undefined) next = { ...next, view: { ...(next.view ?? {}), card: { ...(next.view?.card ?? {}), image: 'card.image' } } }
          msg = `Picture ${first} is now the picture for ${t.id}.`
        }
      } else if (t.kind === 'board') {
        next = { ...next, style: { ...(next.style ?? {}), boards: { ...(next.style?.boards ?? {}), [t.id]: { ...(next.style?.boards?.[t.id] ?? {}), image: first } } } }
        msg = `Picture ${first} is now behind ${t.id}.`
      } else if (t.kind === 'game' || !target) {
        next = { ...next, style: { ...(next.style ?? {}), backgroundImage: first } }
        msg = `Picture ${first} is now the table background.`
      } else msg = `Added picture ${first} to your art. Places cannot show a picture; drop it on a piece, a board or the table.`
      return { def: next, select: t.kind === 'place' || t.kind === 'space' ? undefined : t, message: msg }
    })
  }, [id, readOnly, commit, announce, showToast])

  const runEntry = useCallback((entry: MenuEntry, thing: Thing): void => {
    const cur = defRef.current
    if (!cur) return
    setMenu(null)
    if (entry.disabled && !entry.children) { announce(entry.disabled); showToast(entry.disabled); return }
    if (entry.ui === 'rename') { select(thing, `${pathOfThing(cur, thing)}.id`); return }
    if (entry.ui === 'picture') { pictureTarget.current = thing; pictureInput.current?.click(); return }
    if (entry.ui === 'faces') { setArtReq({ kind: 'faces', pieceId: thing.kind === 'piece' ? thing.id : undefined }); return }
    if (entry.ui === 'sheetUse') { setArtReq({ kind: 'sheetUse', pieceId: thing.kind === 'piece' ? thing.id : undefined }); return }
    if (entry.ui === 'boardPicture') { setArtReq({ kind: 'board', boardId: thing.kind === 'board' ? thing.id : thing.kind === 'space' ? thing.id.split('@')[0] : undefined }); return }
    if (entry.ui === 'matPicture') { setArtReq({ kind: 'mat', placeId: thing.kind === 'place' ? thing.id : undefined }); return }
    if (entry.ui === 'icons') { setArtReq({ kind: 'icons', valueId: thing.kind === 'value' ? thing.id : undefined }); return }
    if (entry.ui === 'library') { setArtReq({ kind: 'library' }); return }
    if (entry.ui === 'look') { setArtReq({ kind: 'look' }); return }
    if (entry.ui === 'moveTo') { setMoveTo(thing); return }
    if (entry.ui === 'uses') { setUsesFor(thing); return }
    if (entry.ui === 'delete') { requestDelete(thing); return }
    if (entry.ui === 'recipes') { setRecipes({ initial: null }); return }
    if (entry.ui === 'addon') { setAddOnAsk(true); return }
    if (entry.run) {
      if (!commit(entry.label, entry.run)) { announce(`${entry.label}: nothing to change.`) }
    }
  }, [commit, select, announce, showToast, requestDelete])

  const reorder = useCallback((t: Thing, delta: -1 | 1): void => {
    const cur = defRef.current
    if (!cur) return
    const i = indexOfThing(cur, t)
    if (i < 0) return
    const res = C.moveThing(cur, t, i + delta)
    if (!res) { announce(`${t.id} is already ${delta < 0 ? 'first' : 'last'}.`); return }
    commit('Move', () => res)
    window.setTimeout(() => (document.querySelector(`[data-dz-focus="${thingKey(t)}"]`) as HTMLElement | null)?.focus(), 30)
  }, [commit, announce])

  // ── Problems ──────────────────────────────────────────────────────────────
  const problems = useMemo(() => (definition ? problemsByThing(definition, diagnostics) : new Map()), [definition, diagnostics])
  const errorCount = diagnostics.filter(d => d.severity === 'error').length
  const lastCount = useRef<number | null>(null)
  useEffect(() => {
    const n = diagnostics.length
    if (lastCount.current !== null && lastCount.current !== n) {
      const h = window.setTimeout(() => announce(n === 0 ? 'No problems found' : `${n} problem${n === 1 ? '' : 's'} found`), 2000)
      lastCount.current = n
      return () => window.clearTimeout(h)
    }
    lastCount.current = n
    return undefined
  }, [diagnostics.length, announce])

  const jumpToProblem = useCallback((path: string): void => {
    const d = defRef.current
    if (!d) return
    setProblemsOpen(false)
    select(thingForPath(d, path), path)
  }, [select])
  /** From the Try-it notes: go to the rule or action a line came from. */
  const jumpToSource = useCallback((path: string | null, ruleId: string | null): void => {
    const d = defRef.current
    if (!d) return
    if (path) { jumpToProblem(path); return }
    if (!ruleId) return
    if ((d.rules ?? []).some(r => r.id === ruleId)) select({ kind: 'rule', id: ruleId })
    else if ((d.actions ?? []).some(a => a.id === ruleId)) select({ kind: 'action', id: ruleId })
  }, [jumpToProblem, select])
  const problemCursor = useRef(0)
  const nextProblem = useCallback((): void => {
    if (diagnostics.length === 0) { announce('No problems.'); return }
    const d = diagnostics[problemCursor.current % diagnostics.length]
    problemCursor.current++
    jumpToProblem(d.path)
    announce(`Problem ${((problemCursor.current - 1) % diagnostics.length) + 1} of ${diagnostics.length}: ${d.message}`)
  }, [diagnostics, jumpToProblem, announce])

  // ── Autosave and recovery ─────────────────────────────────────────────────
  useEffect(() => {
    if (!dirty || readOnly || saveState === 'saving' || saveState === 'conflict') return
    const h = window.setTimeout(() => { void editor.save() }, 2000)
    return () => window.clearTimeout(h)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, readOnly, saveState, definition])
  useEffect(() => {
    const flush = (): void => { if (document.visibilityState === 'hidden' && dirty && !readOnly && saveState !== 'saving' && saveState !== 'conflict') void editor.save() }
    document.addEventListener('visibilitychange', flush)
    return () => document.removeEventListener('visibilitychange', flush)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, readOnly, saveState])
  useEffect(() => {
    if (!dirty || readOnly || !definition) return
    const h = window.setTimeout(() => { try { localStorage.setItem(`meepliton.workshop.recover.${id}`, JSON.stringify({ revision: editor.revision, def: definition })) } catch { /* storage full or blocked */ } }, 500)
    return () => window.clearTimeout(h)
  }, [dirty, readOnly, definition, id, editor.revision])
  useEffect(() => { if (!dirty) { try { localStorage.removeItem(`meepliton.workshop.recover.${id}`) } catch { /* ignore */ } } }, [dirty, id])
  const checkedRecover = useRef(false)
  useEffect(() => {
    if (editor.loadState !== 'ready' || checkedRecover.current || !definition) return
    checkedRecover.current = true
    try {
      const raw = localStorage.getItem(`meepliton.workshop.recover.${id}`)
      if (!raw) return
      const saved = JSON.parse(raw) as { revision: number; def: GameDefinition }
      if (saved.revision === editor.revision && JSON.stringify(saved.def) !== JSON.stringify(definition)) setRecover(saved.def)
    } catch { /* ignore */ }
  }, [editor.loadState, editor.revision, definition, id])
  useEffect(() => {
    if (!dirty || readOnly) return
    const h = (e: BeforeUnloadEvent): void => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty, readOnly])
  useEffect(() => { if (saveState === 'failed') announce(editor.saveMessage) }, [saveState, editor.saveMessage, announce])

  // ── Field focus after a command or a jump ─────────────────────────────────
  useEffect(() => {
    if (!focusRequest) return
    const handle = window.setTimeout(() => {
      let p = focusRequest.path
      while (p) {
        const el = document.getElementById(fieldId(p))
        if (el) {
          // The field may sit in a closed "Advanced" section: open it so the focus lands somewhere visible.
          for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true
          el.focus(); el.scrollIntoView({ block: 'center' }); return
        }
        const cut = Math.max(p.lastIndexOf('.'), p.lastIndexOf('['))
        if (cut <= 0) break
        p = p.slice(0, cut)
      }
      document.getElementById('dz-inspector-name')?.focus()
    }, 120)
    return () => window.clearTimeout(handle)
  }, [focusRequest])

  // ── Options, play, expansions (ported from the tabbed editor) ─────────────
  const options = useMemo(() => (definition ? allOptions(definition, base) : []), [definition, base])
  const [variantValues, setVariantValues] = useState<Record<string, OptionValue>>({})
  const [addOns, setAddOns] = useState<string[]>([])
  const previewValues = useMemo(() => {
    const out = defaultValues(options)
    for (const o of options) if (o.id in variantValues) out[o.id] = variantValues[o.id]
    return out
  }, [options, variantValues])
  // Add-ons that can be switched on for a base game. An add-on being edited is always on, and the server merges it with its base.
  const switchable = useMemo(() => (definition?.extends ? [] : editor.expansions), [definition?.extends, editor.expansions])
  const tickedAddOns = useMemo(() => addOns.filter(a => switchable.some(e => e.id === a && e.isValid)), [addOns, switchable])
  const variant: Variant = useMemo(() => ({ options: options.length > 0 ? previewValues : {}, expansions: tickedAddOns }), [options, previewValues, tickedAddOns])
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
      } else setPlayError(e instanceof Error ? e.message : 'Could not start a room.')
    } finally { setPlaying(false) }
  }
  async function makeExpansion(): Promise<void> {
    if (!definition) return
    setMakingExpansion(true)
    setExpansionError(null)
    try {
      if (dirty && !readOnly && !(await editor.save())) { setExpansionError('The game could not be saved, so no expansion was made.'); return }
      const { id: newId } = await designerApi.makeExpansion({ id, name: definition.meta.name, minPlayers: definition.meta.minPlayers, maxPlayers: definition.meta.maxPlayers })
      navigate(`/designer/${newId}`)
    } catch (e) {
      setExpansionError(e instanceof Error ? e.message : 'Could not make an expansion.')
    } finally { setMakingExpansion(false) }
  }
  async function makeCopy(): Promise<void> {
    try {
      const { id: copyId } = await designerApi.create({ templateId: id })
      navigate(`/designer/${copyId}`)
    } catch (e) { setPlayError(e instanceof Error ? e.message : 'Could not make a copy.') }
  }

  // ── The live table ────────────────────────────────────────────────────────
  const seatsWanted = definition ? Math.max(1, Math.min(definition.meta.maxPlayers, Math.max(definition.meta.minPlayers, 2))) : 2
  const preview = usePreview(definition, seed, seatsWanted, editor.loadState === 'ready', variant)
  const seats = preview.good?.players ?? seatsWanted
  const [tryIt, setTryIt] = useState(false)
  const [arranging, setArranging] = useState(false)
  const arrangeUpdate = useCallback((fn: (d: GameDefinition) => GameDefinition, label = 'Arranged the table'): void => {
    const cur = defRef.current
    if (!cur) return
    const next = fn(cur)
    if (next !== cur) applyDef(next, label, `arrange:${label}`)
  }, [applyDef])
  const [tryPlayers, setTryPlayers] = useState<number | null>(null)
  const tryCount = Math.max(1, Math.min(definition?.meta.maxPlayers ?? 2, tryPlayers ?? seatsWanted))
  const trying = useTry(definition, tryIt, tryCount, variant)

  // Can this game get stuck? Checked once edits settle; shown with the other problems.
  const check = useStuckCheck(definition, variant, editor.loadState === 'ready' && !readOnly && errorCount === 0)
  const entries = useMemo(() => checkEntries(check), [check])
  const [finding, setFinding] = useState(false)
  const [findMessage, setFindMessage] = useState<string | null>(null)
  const findCtl = useRef<AbortController | null>(null)
  const problemTotal = diagnostics.length + entries.length
  const stuckSeen = useRef(false)
  useEffect(() => {
    const stuck = entries.some(e => e.kind === 'stuck')
    if (stuck && !stuckSeen.current) announce('The check found that this game can get stuck. See Problems.')
    stuckSeen.current = stuck
  }, [entries, announce])
  async function showMeOne(players: number): Promise<void> {
    const d = defRef.current
    if (!d) return
    findCtl.current?.abort()
    const c = new AbortController()
    findCtl.current = c
    setFinding(true); setFindMessage(null)
    try {
      const found = await findStuckGame(d, players, variant, c.signal)
      if (!found) { setFindMessage('No stuck game turned up this time. Try again: it can take a few goes.'); return }
      setTryPlayers(found.players)
      trying.load(found.seed, found.moves)
      setProblemsOpen(false)
      setTryIt(true)
      window.setTimeout(() => document.getElementById('dz-table-h')?.focus(), 150)
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setFindMessage('Could not look for a stuck game just now.')
    } finally { setFinding(false) }
  }
  useEffect(() => () => findCtl.current?.abort(), [])
  // Changing the settings while trying the game starts the try again: the moves made so far may not be possible any more.
  const variantKey = JSON.stringify(variant)
  const lastVariant = useRef(variantKey)
  useEffect(() => {
    if (lastVariant.current === variantKey) return
    lastVariant.current = variantKey
    if (tryIt) trying.startAgain()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variantKey])

  // ── Drag and drop ─────────────────────────────────────────────────────────
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: makeKeyboardGetter(() => defRef.current as GameDefinition), keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] } }),
  )
  useEffect(() => {
    const k = (e: KeyboardEvent): void => { shiftRef.current = e.shiftKey }
    window.addEventListener('keydown', k); window.addEventListener('keyup', k)
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('keyup', k) }
  }, [])
  const onDragStart = (e: DragStartEvent): void => {
    const d = e.active.data.current as DragData | undefined
    if (!d) return
    setDragging({ kind: d.type === 'preset' ? d.kind : d.thing.kind, label: d.label, data: d })
    setOverCaption('')
  }
  const onDragOver = (e: DragOverEvent): void => {
    const d = e.active.data.current as DragData | undefined
    const o = e.over?.data.current as DropData | undefined
    const cur = defRef.current
    if (!d || !cur) return
    const plan = o ? planDrop(cur, d, o, shiftRef.current) : null
    setOverCaption(plan ? plan.caption : o ? 'Cannot drop here' : '')
  }
  const onDragEnd = (e: DragEndEvent): void => {
    const d = e.active.data.current as DragData | undefined
    const o = e.over?.data.current as DropData | undefined
    const cur = defRef.current
    setDragging(null); setOverCaption('')
    if (!d || !cur) return
    if (!o) { announce('Move cancelled. Nothing changed.'); return }
    const plan = planDrop(cur, d, o, shiftRef.current)
    if (!plan) { announce('Cannot drop here. Nothing changed.'); return }
    commit(plan.label, plan.cmd)
  }
  const onDragCancel = (): void => { setDragging(null); setOverCaption(''); announce('Move cancelled.') }
  const announcements = {
    onDragStart: ({ active }: { active: { data: { current?: unknown } } }): string => `Picked up ${(active.data.current as DragData | undefined)?.label ?? 'item'}. Use the arrow keys to choose where it goes, Space to drop, Escape to cancel.`,
    onDragOver: ({ active, over }: { active: { data: { current?: unknown } }; over: { data: { current?: unknown } } | null }): string => {
      const cur = defRef.current
      return cur ? overText(cur, (active.data.current as DragData | undefined) ?? null, (over?.data.current as DropData | undefined) ?? null) : ''
    },
    onDragEnd: (): string => '',
    onDragCancel: (): string => 'Move cancelled. Nothing changed.',
  }

  // ── Keyboard ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const h = (e: KeyboardEvent): void => {
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 'k') { e.preventDefault(); setPaletteOpen(true); return }
      if (mod && k === 's') { e.preventDefault(); if (!readOnly) void editor.save(); return }
      if (isEditable(e.target)) return
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return }
      if (mod && k === 'y') { e.preventDefault(); redo(); return }
      if (e.key === 'F8') { e.preventDefault(); nextProblem(); return }
      const inRegion = (e.target as HTMLElement | null)?.closest('.dz-rail, .dz-flow, .dz-table-box, .dz-inspector')
      if (!inRegion || readOnly) return
      if (e.key === 'F2' && selected.kind !== 'game') { e.preventDefault(); runEntry({ id: 'rename', label: 'Rename', group: 'change', ui: 'rename' }, selected) }
      else if (mod && k === 'd' && selected.kind !== 'game') { e.preventDefault(); commit('Duplicate', d => C.duplicateThing(d, selected)) }
      else if (e.key === 'Delete' && selected.kind !== 'game' && !(e.target as HTMLElement).closest('.dz-inspector-form')) { e.preventDefault(); requestDelete(selected) }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })
  useEffect(() => {
    const paste = (e: ClipboardEvent): void => {
      if (isEditable(e.target) || readOnly) return
      const files = Array.from(e.clipboardData?.files ?? []).filter(f => f.type.startsWith('image/'))
      if (files.length === 0) return
      e.preventDefault()
      void handleFiles(files, selected)
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [handleFiles, readOnly, selected])

  // ── Focus for drawers and pop-overs: moves in when they open, comes back when they close ──
  useEffect(() => {
    if (drawer) {
      if (!drawerOpener.current) drawerOpener.current = document.activeElement as HTMLElement | null
      const h = window.setTimeout(() => document.querySelector<HTMLElement>(`.dz-drawer-${drawer} .dz-drawer-close`)?.focus(), 0)
      return () => window.clearTimeout(h)
    }
    const o = drawerOpener.current
    drawerOpener.current = null
    if (!o) return undefined
    const h = window.setTimeout(() => {
      const back = o.isConnected && !o.closest('[hidden]') ? o : document.querySelector<HTMLElement>('.dz-bottombar button')
      back?.focus()
    }, 0)
    return () => window.clearTimeout(h)
  }, [drawer])
  useEffect(() => {
    if (historyOpen) document.querySelector<HTMLElement>('#dz-history .dz-on, #dz-history button')?.focus()
    else if (historyWasOpen.current) moreBtn.current?.focus()
    historyWasOpen.current = historyOpen
  }, [historyOpen])
  useEffect(() => {
    if (problemsOpen) document.querySelector<HTMLElement>('#dz-problems-pop button, #dz-problems-pop a')?.focus()
    else if (problemsWasOpen.current) problemsBtn.current?.focus()
    problemsWasOpen.current = problemsOpen
  }, [problemsOpen])

  // ── Context handed to every region ────────────────────────────────────────
  const ws: WorkshopCtx | null = useMemo(() => (definition ? {
    def: definition, readOnly, selected, select, commit, runEntry, openMenu, problems, announce, reorder, stageHint, dragging, dropFiles: (f, t) => void handleFiles(f, t), openRecipes: (r?: string) => setRecipes({ initial: r ?? null }),
    openArt: (r: ArtRequest) => setArtReq(r), view: preview.good?.views[String(Math.min(seat, Math.max(0, (preview.good?.players ?? 1) - 1)))] ?? preview.good?.views['0'] ?? null,
  } : null), [definition, readOnly, selected, select, commit, runEntry, openMenu, problems, announce, reorder, stageHint, dragging, handleFiles, preview.good, seat])

  const names = useMemo(() => (definition ? mergeForNames(definition, base) : null), [definition, base])
  const designerCtx = useMemo(() => (definition && names ? {
    definitionId: id, catalog, definition: names, readOnly, diagnostics, expanded, setExpanded, focusRequest,
    base, baseProblem, options, previewValues,
  } : null), [id, catalog, definition, names, readOnly, diagnostics, expanded, focusRequest, base, baseProblem, options, previewValues])

  if (editor.loadState === 'loading') return <div className="dz-page"><p className="dz-loading" aria-busy="true">Loading game{'\u2026'}</p></div>
  if (editor.loadState === 'error' || !definition || !ws || !designerCtx) {
    return (
      <div className="dz-page">
        <div className="info-box info-error" role="alert">
          <b>Could not open this game.</b> {editor.loadError}
          <p><Link to="/designer" className="btn btn-secondary btn-sm">Back to all games</Link></p>
        </div>
      </div>
    )
  }

  const canMakeExpansion = !definition.extends && (editor.myRole === 'owner' || editor.isExample || editor.allowCopy)
  const saveText = readOnly ? 'View only'
    : saveState === 'saving' ? 'Saving\u2026'
    : saveState === 'failed' ? 'Could not save. Trying again when you edit.'
    : saveState === 'conflict' ? 'Changed elsewhere'
    : dirty ? 'Unsaved changes' : 'All changes saved'
  const saveIcon = saveState === 'saving' ? '\u21BB' : dirty || saveState === 'failed' || saveState === 'conflict' ? '\u25CF' : '\u2713'

  const commands: PaletteCommand[] = [
    { id: 'piece', label: 'Add a kind of piece', run: () => commit('Add piece', d => C.addPiece(d, 'blank')) },
    { id: 'cards', label: 'Add a deck of 52 playing cards', run: () => commit('Add cards', d => C.addPiece(d, 'cards')) },
    { id: 'hand', label: 'Add a hand for each player', run: () => commit('Add hand', d => C.addPlace(d, 'hand')) },
    { id: 'place', label: 'Add a place', run: () => commit('Add place', d => C.addPlace(d, 'pile')) },
    { id: 'board', label: 'Add a board', run: () => commit('Add board', d => C.addPlace(d, 'grid')) },
    { id: 'value', label: 'Add a value', run: () => commit('Add value', d => C.addValue(d)) },
    { id: 'value-choice', label: 'Add a value with choices', run: () => commit('Add a value with choices', d => C.addValue(d, 'global', 'choice')) },
    { id: 'stage', label: 'Add a stage', run: () => commit('Add stage', d => C.addStage(d)) },
    { id: 'action', label: 'Add something players can do', run: () => commit('Add action', d => C.addAction(d, stageHint)) },
    { id: 'q-choices', label: 'Add a question (pick from choices)', run: () => commit('Add question', d => P.addPrompt(d, 'choices')) },
    { id: 'q-yesno', label: 'Add a question (yes or no)', run: () => commit('Add question', d => P.addPrompt(d, 'yesno')) },
    { id: 'q-pick', label: 'Add a question (pick a piece)', run: () => commit('Add question', d => P.addPrompt(d, 'pick')) },
    { id: 'q-number', label: 'Add a question (a number)', run: () => commit('Add question', d => P.addPrompt(d, 'number')) },
    { id: 'q-text', label: 'Add a question (text)', run: () => commit('Add question', d => P.addPrompt(d, 'text')) },
    { id: 'routine', label: 'Add a routine', run: () => commit('Add routine', d => C.addRoutine(d)) },
    { id: 'calc', label: 'Add a calculation', run: () => commit('Add calculation', d => C.addCalc(d)) },
    { id: 'watch', label: 'Add a rule for when a count or calculation changes', run: () => commit('Add a change rule', d => C.whenWatched(d, d.zones.some(z => z.scope === 'shared') ? `count(${d.zones.find(z => z.scope === 'shared')?.id})` : 'count(players)', 'a count')) },
    { id: 'always', label: 'Add an always-checked rule', run: () => commit('Add always-checked rule', d => C.asSoonAs(d)) },
    { id: 'art-library', label: 'Art library: add, rename, replace pictures', run: () => setArtReq({ kind: 'library' }) },
    { id: 'art-faces', label: 'Give a piece a picture', run: () => setArtReq({ kind: 'faces', pieceId: selected.kind === 'piece' ? selected.id : undefined }) },
    { id: 'art-sheet', label: 'Use a sheet for a piece', run: () => setArtReq({ kind: 'sheetUse', pieceId: selected.kind === 'piece' ? selected.id : undefined }) },
    { id: 'art-board', label: 'Put a board on a picture board', run: () => setArtReq({ kind: 'board', boardId: selected.kind === 'board' ? selected.id : undefined }) },
    { id: 'art-mat', label: 'Give a place a picture (a mat)', run: () => setArtReq({ kind: 'mat', placeId: selected.kind === 'place' ? selected.id : undefined }) },
    { id: 'art-icons', label: 'Icons for values and words', run: () => setArtReq({ kind: 'icons', valueId: selected.kind === 'value' ? selected.id : undefined }) },
    { id: 'art-look', label: 'Table background and colours', run: () => setArtReq({ kind: 'look' }) },
    { id: 'comfort', label: 'Turn comfort: taking moves back, ending a turn, are you sure?', run: () => { setOpenFold('comfort'); select(GAME, 'meta.undo') } },
    { id: 'comfort-undo', label: 'Let players take moves back (the whole turn)', run: () => commit('Players can take moves back', d => K.setUndo(d, 'turn')) },
    { id: 'comfort-end', label: 'Players press End turn to finish their turn', run: () => commit('Players press End turn', d => K.setEndModeAll(d, 'manual')) },
    { id: 'how-key', label: 'Give the selected action a key', run: () => { if (selected.kind === 'action') commit('Add a key', d => I.addKeyInput(d, selected.id)); else announce('Select an action first.') } },
    { id: 'how-drag', label: 'Let players drag a piece to do the selected action', run: () => { if (selected.kind === 'action') commit('Add a drag', d => I.addDragInput(d, selected.id)); else announce('Select an action first.') } },
    { id: 'arrange', label: 'Arrange the table', run: () => { setTryIt(false); setArranging(true) } },
    { id: 'recipe', label: 'Add a ready-made pattern (recipe)', run: () => setRecipes({ initial: null }) },
    { id: 'undo', label: 'Undo', hint: 'Ctrl+Z', run: undo },
    { id: 'redo', label: 'Redo', hint: 'Ctrl+Shift+Z', run: redo },
    { id: 'problems', label: 'Show problems', hint: `${diagnostics.length}`, run: () => setProblemsOpen(true) },
    { id: 'next', label: 'Go to the next problem', hint: 'F8', run: nextProblem },
    { id: 'game', label: 'Open the game settings', run: () => select(GAME) },
    { id: 'share', label: 'Share this game', run: () => { setOpenFold('share'); select(GAME) } },
    { id: 'json', label: 'View or edit the JSON', run: () => { setOpenFold('json'); select(GAME) } },
    { id: 'play', label: 'Play now', run: requestPlay },
    { id: 'classic', label: 'Switch to the classic editor', run: () => navigate(`/designer/${id}?view=classic`) },
  ]

  const moreEntries: MoreEntryDef[] = [
    { id: 'history', label: 'History\u2026', description: 'Go back to how the game looked at an earlier step.', run: () => setHistoryOpen(true) },
    { id: 'find', label: 'Find or do anything', shortcut: 'Ctrl K', run: () => setPaletteOpen(true) },
    ...(canMakeExpansion && !readOnly ? [{ id: 'addon', label: 'Make an add-on\u2026', run: () => setAddOnAsk(true) }] : []),
    { id: 'json', label: 'View or edit the JSON\u2026', run: () => setJsonOpen(true) },
    { id: 'theme', label: theme === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme', run: toggleTheme },
    { id: 'classic', label: 'Classic view', description: 'The older tabbed editor.', run: () => navigate(`/designer/${id}?view=classic`) },
    { id: 'shortcuts', label: 'Keyboard shortcuts', run: () => setShortcutsOpen(true) },
    { id: 'account', label: 'Account settings', run: () => { if (dirty && !readOnly) setLeaveTarget('/account'); else navigate('/account') } },
  ]

  const gameSections = (
    <>
      <Fold key={`b${openFold}`} title="The basics" defaultOpen={openFold === 'basics'}><BasicsTab def={definition} update={update} /></Fold>
      <Fold key={`o${openFold}${selected.kind === 'option' ? selected.id : ''}`} title="Options, variants and add-ons" defaultOpen={openFold === 'options' || selected.kind === 'option'}>
        <OptionsTab def={definition} update={update} expansions={editor.expansions} canMakeExpansion={canMakeExpansion}
          makingExpansion={makingExpansion} onMakeExpansion={() => void makeExpansion()} expansionError={expansionError} />
      </Fold>
      <ComfortFold key={`c${openFold}`} defaultOpen={openFold === 'comfort'}><ComfortSettings def={definition} update={update} /></ComfortFold>
      <Fold key={`l${openFold}`} title="Look and art" defaultOpen={openFold === 'look'}><LookTab def={definition} update={update} /></Fold>
      <Fold key={`s${openFold}`} title="Setup and scoring" defaultOpen={openFold === 'setup'}>
        <ScriptCard path="setup" label="When the game starts" optional env={baseEnv(definition)} ro={readOnly} value={definition.setup} onChange={v => update(d => ({ ...d, setup: v }))} hint="Runs once at the start: shuffle, deal, set starting values." />
        <ExprSlot path="result.score" label="Final score for each player" optional value={definition.result?.score} params={['player']}
          hint="Optional. Used for rankings, for example player.points"
          onChange={v => update(d => { const n = { ...d }; if (v === undefined) delete n.result; else n.result = { ...(d.result ?? {}), score: v }; return n })} />
      </Fold>
      <Fold key={`t${openFold}`} title="Test and play" defaultOpen={openFold === 'test'}>
        <TestTab def={definition} options={options} dirty={dirty} readOnly={readOnly} validateNow={editor.validateNow}
          onPlay={requestPlay} playing={playing} playError={playError} onJump={jumpToProblem} announce={announce} />
      </Fold>
      {canShare && (
        <Fold key={`h${openFold}`} title="Sharing" defaultOpen={openFold === 'share'}>
          <SharingTab definitionId={id} role={editor.myRole === 'owner' ? 'owner' : 'editor'} visibility={editor.visibility} allowCopy={editor.allowCopy}
            onChanged={editor.setSharingLocal} dirty={dirty} errorCount={errorCount} announce={announce} />
        </Fold>
      )}
      <Fold key={`j${openFold}`} title="The JSON" defaultOpen={openFold === 'json'}>
        <JsonTab def={definition} readOnly={readOnly} onApply={d => applyDef(d, 'Edited the JSON')} announce={announce} />
      </Fold>
    </>
  )

  const leftRail = (
    <aside className="dz-rail" aria-label="Add and outline">
      <div className="dz-rail-tabs" role="tablist" aria-label="Left panel">
        {(['outline', 'add'] as const).map(t => (
          <button key={t} type="button" role="tab" id={`dz-rail-tab-${t}`} aria-selected={railTab === t} aria-controls="dz-rail-panel" tabIndex={railTab === t ? 0 : -1}
            className={`dz-rail-tab dz-tap${railTab === t ? ' dz-on' : ''}`} onClick={() => setRailTab(t)}
            onKeyDown={e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const n = t === 'add' ? 'outline' : 'add'; setRailTab(n); document.getElementById(`dz-rail-tab-${n}`)?.focus() } }}>
            {t === 'add' ? 'Add' : 'Outline'}
          </button>
        ))}
      </div>
      <div id="dz-rail-panel" role="tabpanel" aria-labelledby={`dz-rail-tab-${railTab}`} className="dz-rail-panel">
        {railTab === 'add' ? <AddPalette /> : <Outline />}
      </div>
    </aside>
  )

  const inspector = (
    <aside className="dz-inspector" aria-label="Details of the selected thing" id="dz-inspector">
      <Inspector update={update} gameSections={gameSections} />
    </aside>
  )

  const closeDrawer = (): void => setDrawer(null)

  return (
    <WorkshopContext.Provider value={ws}>
      <DesignerContext.Provider value={designerCtx}>
        <DndContext
          sensors={sensors} collisionDetection={collision} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={onDragCancel}
          accessibility={{ announcements, screenReaderInstructions: { draggable: 'Press Space to pick this up. Use the arrow keys to move between places it can go, Space to drop it, Escape to cancel.' } }}
        >
          <div className="dz-workshop" data-size={wide ? 'wide' : phone ? 'phone' : 'tablet'}>
            <nav className="dz-skip" aria-label="Skip to">
              <a href="#dz-table-h" onClick={e => { e.preventDefault(); document.querySelector<HTMLElement>('.dz-table-box')?.focus() ; document.getElementById('dz-table-h')?.scrollIntoView() }}>Skip to the table</a>
              <a href="#dz-inspector" onClick={e => { e.preventDefault(); document.getElementById('dz-inspector-name')?.focus() }}>Skip to details</a>
              <a href="#dz-flow-h" onClick={e => { e.preventDefault(); document.querySelector<HTMLElement>('.dz-stages')?.focus() }}>Skip to the flow of play</a>
            </nav>
            <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

            <WorkshopBar
              name={definition.meta.name}
              addOnOf={definition.extends ? (base?.meta.name ?? '') : undefined}
              chip={readOnly ? {
                label: editor.isExample ? 'Example' : editor.myRole === 'tester' ? 'Tester' : 'View only',
                extra: (editor.isExample || editor.allowCopy) ? 'Make a copy' : editor.isExample || editor.myRole === 'tester' ? 'view only' : undefined,
                copy: editor.isExample || editor.allowCopy,
                title: editor.isExample ? 'This is an example. Make a copy to edit it.' : editor.myRole === 'tester' ? 'You are a tester. You can play this game, but only its owner and editors can change it.' : (editor.allowCopy ? 'You can play this game but not change it. You can make a copy.' : 'You can play this game but not change it. The owner has not allowed copies.'),
              } : null}
              onMakeCopy={() => void makeCopy()}
              readOnly={readOnly}
              save={{ text: saveText, icon: saveIcon, state: saveState, dirty }}
              undo={{ can: history.canUndo && !readOnly, label: history.entries[history.index]?.label ?? '', run: undo }}
              redo={{ can: history.canRedo && !readOnly, label: history.entries[history.index + 1]?.label ?? '', run: redo }}
              problems={{
                total: problemTotal, hasError: errorCount > 0 || entries.some(e => e.kind !== 'limit'), checking: check.state === 'waiting' || check.state === 'running',
                open: problemsOpen, toggle: () => setProblemsOpen(o => !o), buttonRef: problemsBtn,
                popover: problemsOpen ? (
                  <div className="dz-pop dz-pop-wide" id="dz-problems-pop" role="dialog" aria-label="Problems" onKeyDown={e => { if (e.key === 'Escape') setProblemsOpen(false) }}>
                    {diagnostics.length > 0 && <ProblemsList items={diagnostics} onJump={jumpToProblem} />}
                    <CheckList check={check} entries={entries} finding={finding} findMessage={findMessage} onShowOne={n => void showMeOne(n)} onStop={() => findCtl.current?.abort()} />
                    {diagnostics.length === 0 && entries.length === 0 && check.state === 'idle' && <p className="dz-hint">Nothing to fix.</p>}
                  </div>
                ) : null,
              }}
              play={{ label: dirty && !readOnly ? 'Save and play' : 'Play now', busy: playing, run: requestPlay }}
              onBack={e => { if (dirty && !readOnly) { e.preventDefault(); setLeaveTarget('/designer') } }}
              more={{
                entries: moreEntries, buttonRef: moreBtn,
                historyPopover: historyOpen ? (
                  <div className="dz-pop" id="dz-history" role="dialog" aria-label="History of changes" onKeyDown={e => { if (e.key === 'Escape') setHistoryOpen(false) }}>
                    <p className="dz-hint">Choose a step to go back to how the game looked then. You can still redo.</p>
                    <ol className="dz-history-list" reversed>
                      {history.entries.map((e, i) => (
                        <li key={`${e.at}-${i}`}>
                          <button type="button" className={`dz-history-item${i === history.index ? ' dz-on' : ''}`} aria-current={i === history.index ? 'step' : undefined} onClick={() => jumpHistory(i)}>
                            {e.label}{i === history.index ? ' (now)' : ''}
                          </button>
                        </li>
                      )).reverse()}
                    </ol>
                  </div>
                ) : null,
              }}
            />

            {recover && !readOnly && (
              <div className="info-box info-cyan dz-banner" role="alert">
                <b>Unsaved changes were kept on this device.</b>{' '}
                <button type="button" className="btn btn-primary btn-sm dz-tap" onClick={() => { applyDef(recover, 'Restored unsaved changes'); setRecover(null) }}>Restore them</button>{' '}
                <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => { setRecover(null); try { localStorage.removeItem(`meepliton.workshop.recover.${id}`) } catch { /* ignore */ } }}>Discard them</button>
              </div>
            )}

            <div className="dz-workshop-grid">
              {wide ? leftRail : (
                <div className={`dz-drawer dz-drawer-left${drawer === 'left' ? ' dz-open' : ''}`} role="dialog" aria-label="Add and outline" hidden={drawer !== 'left'} onKeyDown={e => { if (e.key === 'Escape') closeDrawer() }}>
                  <button type="button" className="btn btn-secondary btn-sm dz-tap dz-drawer-close" onClick={closeDrawer}>Done</button>
                  {leftRail}
                </div>
              )}
              <main className="dz-centre" id="dz-main">
                <VariantBar options={options} values={previewValues} onChange={(oid, v) => setVariantValues(x => ({ ...x, [oid]: v }))}
                  expansions={switchable} ticked={tickedAddOns} onToggleExpansion={a => setAddOns(l => (l.includes(a) ? l.filter(x => x !== a) : [...l, a]))}
                  note={definition.extends ? `This add-on is always switched on. The table shows it together with ${base?.meta.name ?? 'its base game'}.` : undefined} />
                {entries.some(e => e.kind === 'stuck') && !tryIt && (
                  <div className="dz-stale dz-stuckbanner">
                    <span aria-hidden="true">{'\u2716'} </span><strong>This game can get stuck.</strong> {entries.filter(e => e.kind === 'stuck').map(e => e.text).join(' ')}{' '}
                    <button type="button" className="dz-link-btn" disabled={finding} onClick={() => void showMeOne(entries.find(e => e.kind === 'stuck')?.players ?? seatsWanted)}>{finding ? 'Looking\u2026' : 'Show me one'}</button>
                  </div>
                )}
                {arranging && !tryIt
                  ? <ArrangePanel def={definition} update={arrangeUpdate} readOnly={readOnly} onDone={() => { setArranging(false); window.setTimeout(() => document.getElementById('dz-arrange-btn')?.focus(), 80) }} />
                  : tryIt
                  ? <TryTable def={definition} t={trying} seats={trying.response?.players ?? tryCount} onLeave={() => setTryIt(false)}
                      players={tryCount} playerRange={[definition.meta.minPlayers, definition.meta.maxPlayers]} onPlayers={n => { setTryPlayers(n); trying.startAgain() }} onJump={jumpToSource} />
                  : <TableCanvas preview={preview} seat={seat} seats={seats} setSeat={setSeat} onReshuffle={() => setSeed(s => s + 1)}
                      onFiles={(files, t) => void handleFiles(files, t)} onShowProblems={() => setProblemsOpen(true)} problemCount={diagnostics.length} onTry={() => { trying.startAgain(); setTryIt(true) }} onArrange={() => { setArranging(true); window.setTimeout(() => document.getElementById('dz-table-h')?.focus(), 50) }} />}
                <FlowStrip />
              </main>
              {wide ? inspector : (
                <div className={`dz-drawer dz-drawer-right${drawer === 'right' ? ' dz-open' : ''}`} role="dialog" aria-label="Details" hidden={drawer !== 'right'} onKeyDown={e => { if (e.key === 'Escape') closeDrawer() }}>
                  <button type="button" className="btn btn-secondary btn-sm dz-tap dz-drawer-close" onClick={closeDrawer}>Done</button>
                  {inspector}
                </div>
              )}
            </div>

            {!wide && (
              <nav className="dz-bottombar" aria-label="Panels">
                <button type="button" className="btn btn-secondary dz-tap" onClick={e => { drawerOpener.current = e.currentTarget; setDrawer('left') }}>Add and outline</button>
                <button type="button" className="btn btn-secondary dz-tap" onClick={e => { drawerOpener.current = e.currentTarget; setDrawer('right') }}>Details</button>
              </nav>
            )}

            {toast && (
              <div className="dz-toast" role="group" aria-label="Message">
                <span>{toast.text}</span>
                {history.canUndo && !readOnly && !toast.text.startsWith('Undid') && <button type="button" className="dz-link-btn" onClick={() => { undo(); setToast(null) }}>Undo</button>}
                <button type="button" className="dz-icon-btn" aria-label="Dismiss" onClick={() => setToast(null)}>{'\u2715'}</button>
              </div>
            )}

            <input ref={pictureInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" tabIndex={-1} aria-label="Choose a picture"
              onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (f.length) void handleFiles(f, pictureTarget.current) }} />

            {menu && (
              <ActionMenu title={nameOf(definition, menu.thing)} subtitle={menu.thing.kind === 'game' ? 'The game' : menu.thing.kind} entries={buildMenu(definition, menu.thing, { stage: stageHint })}
                at={menu.at} onPick={e => { const th = menu.thing; closeMenu(); runEntry(e, th) }} onClose={closeMenu} />
            )}
            <ArtHost req={artReq} onClose={() => setArtReq(null)} />
            {recipes && <RecipeDialog initial={recipes.initial} onClose={() => setRecipes(null)} />}
            {paletteOpen && <CommandPalette commands={commands} onClose={() => setPaletteOpen(false)} />}

            {moveTo && (
              <Dialog title={`Move ${nameOf(definition, moveTo)} to...`} onClose={() => setMoveTo(null)}>
                <p className="dz-hint">Choose where it goes in the list.</p>
                <ol className="dz-moveto">
                  {(() => {
                    const rows = itemsOfKind(definition, moveTo.kind)
                    return rows.map((r, i) => (
                      <li key={r.id}>
                        <button type="button" className="btn btn-secondary dz-tap" disabled={r.id === moveTo.id}
                          onClick={() => { const t = moveTo; setMoveTo(null); commit('Move', d => C.moveThing(d, t, i)) }}>
                          {r.id === moveTo.id ? `${i + 1}. ${r.id} (where it is now)` : `Position ${i + 1}, where ${r.id} is`}
                        </button>
                      </li>
                    ))
                  })()}
                </ol>
                <div className="dz-actions"><button type="button" className="btn btn-secondary dz-tap" onClick={() => setMoveTo(null)}>Cancel</button></div>
              </Dialog>
            )}
            {usesFor && (
              <Dialog title={`Where is ${nameOf(definition, usesFor)} used?`} onClose={() => setUsesFor(null)}>
                {(() => {
                  const uses = usesOf(definition, usesFor)
                  return uses.length === 0 ? <p>Nothing else mentions it.</p> : (
                    <ul className="dz-uselist">{uses.map((u, i) => (
                      <li key={i}><button type="button" className="dz-use" onClick={() => { setUsesFor(null); select(u.thing, u.path) }}><span className="dz-use-name">{nameOf(definition, u.thing)}</span><code className="dz-use-snippet">{u.snippet}</code></button></li>
                    ))}</ul>
                  )
                })()}
                <div className="dz-actions"><button type="button" className="btn btn-secondary dz-tap" onClick={() => setUsesFor(null)}>Close</button></div>
              </Dialog>
            )}
            {!starterGone && !readOnly && isBlankTemplate(definition) && !recipes && (
              <Dialog title="How would you like to start?" onClose={dismissStarter}>
                <p className="dz-hint">Pick one and the table is set up for you. You can change everything afterwards, and undo it.</p>
                <ul className="dz-starters">
                  {STARTERS.map(s => (
                    <li key={s.id}>
                      <button type="button" className="dz-recipe dz-tap" data-starter={s.id}
                        onClick={() => {
                          const res = applyStarter(definition, s.id)
                          if ('error' in res) { setStarterError(res.error); return }
                          commit(`Start: ${s.title}`, () => res)
                          dismissStarter()
                        }}>
                        <span className="dz-recipe-title">{s.title}</span>
                        <span className="dz-recipe-sum">{s.summary}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {starterError && <p className="dz-diag dz-diag-error" role="alert">Error: {starterError}</p>}
                <div className="dz-actions"><button type="button" className="btn btn-secondary dz-tap" onClick={dismissStarter}>Not now, keep the example</button></div>
              </Dialog>
            )}
            {jsonOpen && (
              <Dialog title="The JSON" wide onClose={() => setJsonOpen(false)}>
                <JsonTab def={definition} readOnly={readOnly} onApply={d => { applyDef(d, 'Edited the JSON'); setJsonOpen(false) }} announce={announce} />
                <div className="dz-actions"><button type="button" className="btn btn-secondary dz-tap" onClick={() => setJsonOpen(false)}>Close</button></div>
              </Dialog>
            )}
            {shortcutsOpen && (
              <Dialog title="Keyboard shortcuts" onClose={() => setShortcutsOpen(false)}>
                <dl className="dz-shortcuts">
                  {SHORTCUTS.map(([k, d]) => (<div key={k}><dt><kbd>{k}</kbd></dt><dd>{d}</dd></div>))}
                </dl>
                <div className="dz-actions"><button type="button" className="btn btn-secondary dz-tap" onClick={() => setShortcutsOpen(false)}>Close</button></div>
              </Dialog>
            )}
            {deleteGuard && (
              <Dialog title={`${nameOf(definition, deleteGuard.thing)} is still used`} onClose={() => setDeleteGuard(null)} initialFocusSelector="[data-initial]">
                <p>{nameOf(definition, deleteGuard.thing)} is mentioned in {deleteGuard.uses.length} place{deleteGuard.uses.length === 1 ? '' : 's'}. If you delete it, those places will show problems until you fix them.</p>
                <ul className="dz-uselist">{deleteGuard.uses.slice(0, 12).map((u, i) => (
                  <li key={i}><button type="button" className="dz-use" onClick={() => { setDeleteGuard(null); select(u.thing, u.path) }}><span className="dz-use-name">{nameOf(definition, u.thing)}</span><code className="dz-use-snippet">{u.snippet}</code></button></li>
                ))}</ul>
                {deleteGuard.uses.length > 12 && <p className="dz-hint">and {deleteGuard.uses.length - 12} more.</p>}
                <div className="dz-actions">
                  <button type="button" data-initial className="btn btn-secondary dz-tap" onClick={() => setDeleteGuard(null)}>Keep it</button>
                  <button type="button" className="btn btn-danger dz-tap" onClick={() => { const t = deleteGuard.thing; setDeleteGuard(null); commit('Delete', d => C.deleteThing(d, t)) }}>Delete anyway</button>
                </div>
              </Dialog>
            )}
            {saveState === 'conflict' && (
              <Dialog title="This game changed elsewhere" role="alertdialog" onClose={editor.dismissConflict} initialFocusSelector="[data-initial]">
                <p>A newer version was saved (maybe by you, in another tab). Choose what to do with your changes.</p>
                <div className="dz-actions dz-actions-col">
                  <button type="button" data-initial className="btn btn-primary dz-tap" onClick={() => downloadJson(definition.meta.name, definition)}>Download my JSON</button>
                  <button type="button" className="btn btn-secondary dz-tap" disabled={conflictBusy} onClick={async () => { setConflictBusy(true); try { await editor.keepMine() } finally { setConflictBusy(false) } }}>Keep my version (replaces the other change)</button>
                  {confirmReload ? (
                    <p className="dz-confirm-line">This throws away your edits.{' '}
                      <button type="button" className="btn btn-danger btn-sm dz-tap" onClick={async () => { setConfirmReload(false); await editor.reloadLatest(); history.reset(defRef.current as GameDefinition) }}>Yes, reload</button>{' '}
                      <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setConfirmReload(false)}>No</button></p>
                  ) : <button type="button" className="btn btn-secondary dz-tap" onClick={() => setConfirmReload(true)}>Reload latest (discard my edits)</button>}
                </div>
              </Dialog>
            )}
            {setupOpen && (
              <TableSetupDialog gameName={definition.extends ? (base?.meta.name ?? definition.meta.name) : definition.meta.name} options={options} expansions={setupExpansions}
                lockedExpansions={definition.extends ? [id] : []}
                intro={definition.extends ? `${definition.meta.name} is an expansion, so it is played together with ${base?.meta.name ?? 'its base game'}.` : undefined}
                busy={playing} error={playError} onStart={s => void play(s)} onCancel={() => setSetupOpen(false)} />
            )}
            {addOnAsk && (
              <Dialog title={`Make an add-on for ${definition.meta.name || 'this game'}`} onClose={() => setAddOnAsk(false)} initialFocusSelector="[data-initial]">
                <p>An add-on is a new game that is played together with this one. It can add pieces, places, rules and options, replace parts of this game, or take parts out. This game is not changed.</p>
                <p className="dz-hint">You will be taken to the add-on. The things from this game show greyed out there, and you can only change what the add-on adds.</p>
                {expansionError && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {expansionError}</p>}
                <div className="dz-actions">
                  <button type="button" className="btn btn-secondary dz-tap" onClick={() => setAddOnAsk(false)}>Cancel</button>
                  <button type="button" data-initial className="btn btn-primary dz-tap" disabled={makingExpansion} aria-busy={makingExpansion} onClick={() => void makeExpansion().then(() => setAddOnAsk(false))}>
                    {makingExpansion ? 'Making the add-on\u2026' : 'Make the add-on'}
                  </button>
                </div>
              </Dialog>
            )}
            {leaveTarget && (
              <Dialog title="Leave without saving?" onClose={() => setLeaveTarget(null)} initialFocusSelector="[data-initial]">
                <p>You have changes that are not saved yet.</p>
                <div className="dz-actions">
                  <button type="button" data-initial className="btn btn-secondary dz-tap" onClick={() => setLeaveTarget(null)}>Keep editing</button>
                  <button type="button" className="btn btn-danger dz-tap" onClick={() => navigate(leaveTarget)}>Leave</button>
                  <button type="button" className="btn btn-primary dz-tap" onClick={async () => { if (await editor.save()) navigate(leaveTarget) }}>Save and leave</button>
                </div>
              </Dialog>
            )}
          </div>
          <DragOverlay dropAnimation={null}>
            {dragging && <div className="dz-dragchip" role="presentation"><strong>{dragging.label}</strong>{overCaption && <span className="dz-dragcaption">{overCaption}</span>}</div>}
          </DragOverlay>
        </DndContext>
      </DesignerContext.Provider>
    </WorkshopContext.Provider>
  )
}

