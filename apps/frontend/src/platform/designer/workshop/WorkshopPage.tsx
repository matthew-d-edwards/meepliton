import { trapTab } from './trapFocus'
import { useNoWheelNumbers } from './noWheelNumbers'
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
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
import { TableSetupDialog, needsSetup } from '../TableSetup'
import { useMediaQuery, Dialog, InfoButton } from '../ui'
import { useDefinitionEditor } from '../useDefinitionEditor'
import { JsonTab, downloadJson } from '../tabs/JsonTab'
import '../designer.css'
import './workshop.css'
import * as C from './commands'
import { addEventRule } from './rules/addWhen'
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
import { gridPreview, materialise, resetPhone as resetPhoneLayout, tidy as tidyTable } from './grid/gridModel'
import { addBoardShape } from './boardEdit/tools'
import { PALETTE_ITEMS } from './palette/items'
import { Inspector } from './Inspector'
import { UseList } from './UseList'
import type { MenuEntry } from './menus'
import { moveStage, removeStage } from './flow/flowModel'
import { GAME, Thing, indexOfThing, itemsOfKind, nameOf, pathOfThing, problemsByThing, sectionOf, thingForPath, thingKey, usesOf, isBlankTemplate } from './model'
import { FirstProblem, runFix } from './FirstProblem'
import { AddMovePicker, openAddMove } from './rules/addMove'
import { AddEndPicker } from './rules/addEnd'
import { AfterAll } from './AfterAll'
import { OfferHost } from './OfferPrompt'
import { MakeHost, makeThing } from './MakePrompt'
import { openAfterAll, openButtonAsk, openOffer } from './ask'
import { handOf } from './blocks/mech/move'
import { ButtonAsk } from './ButtonAsk'
import { capChoices } from './capChoices'
import { editKey, useHistory } from './useHistory'
import { usePreview } from './usePreview'
import { findRename, isIdentifier, renameRefs } from './rename'
import { settle, winnerUnset } from './blocks/blockModel'
import { hashText, useTry } from './useTry'
import { WorkshopBar } from './WorkshopBar'
import type { MoreEntryDef } from './WorkshopBar'
import { setRuleText, useRuleText } from './advanced'
import { CheckList, ProblemList, flashLine } from './CheckPanel'
import { moveToBoard, otherBoards } from './boardEdit/boardMove'
import { explain, ownProblems, problemsOf } from './problemWords'
import { useSetupFault } from './setupFault'
import { checkEntries, findStuckGame, playItOut, useStuckCheck } from './stuckCheck'
import { SectionRail } from './SectionRail'
import { SECTION_IDS, SECTION_META, SectionId, StoredUi, loadUi, opensDrawer, parseSection, saveUi, sectionForPath, sectionForThing, thingFromKey } from './sectionMap'
import { SectionView } from './sections'
import { Broke } from './Broke'
import type { SectionProps } from './sections'
import type { Variant } from './previewApi'

interface Toast { id: number; text: string; show?: SectionId; back?: boolean; /** Nothing changed, so there is nothing to undo. */ plain?: boolean }

const isEditable = (el: EventTarget | null): boolean => {
  const n = el as HTMLElement | null
  return !!n && (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT' || n.isContentEditable)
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

/** Which sections differ between two definitions (for the "Show" link after undo). */
function changedSections(a: GameDefinition, b: GameDefinition): SectionId[] {
  const out: SectionId[] = []
  const A = a as unknown as Record<string, unknown>
  const B = b as unknown as Record<string, unknown>
  const add = (path: string): void => { const s = sectionForPath(path); if (!out.includes(s)) out.push(s) }
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    if (A[k] === B[k]) continue
    if (k === 'meta') {
      const ma = (A[k] ?? {}) as Record<string, unknown>
      const mb = (B[k] ?? {}) as Record<string, unknown>
      for (const m of new Set([...Object.keys(ma), ...Object.keys(mb)])) if (JSON.stringify(ma[m]) !== JSON.stringify(mb[m])) add(`meta.${m}`)
    } else if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) add(k)
  }
  return out
}

const sectionRoot = (k: Thing['kind']): keyof GameDefinition => (sectionOf(k)?.root ?? 'components')

export default function WorkshopPage() {
  useNoWheelNumbers()
  const ruleText = useRuleText()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const editor = useDefinitionEditor(id)
  const { definition, readOnly, dirty, diagnostics, saveState } = editor
  const history = useHistory(definition, id)
  const wide = useMediaQuery('(min-width: 1101px)')
  const phone = useMediaQuery('(max-width: 699px)')

  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null)
  const [selected, setSelected] = useState<Thing>(GAME)
  const [params, setParams] = useSearchParams()
  const [ui, setUi] = useState<StoredUi>(() => loadUi(id))
  const urlSection = parseSection(params.get('section'))
  // A blank game opens on Game; any other game opens on the table.
  const section: SectionId = urlSection ?? ui.section ?? (definition && !isBlankTemplate(definition) ? 'board' : 'start')
  const sectionRef = useRef<SectionId>(section)
  sectionRef.current = section
  const tryIt = section === 'try'
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [problemsOpen, setProblemsOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [moveTo, setMoveTo] = useState<Thing | null>(null)
  const [usesFor, setUsesFor] = useState<Thing | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [toast, setToast] = useState<Toast | null>(null)
  const [seat, setSeat] = useState(0)
  const keepTry = useRef(false)
  /** The definition the try session was last running against, and whether a session exists: both decide if opening Try it restarts. */
  const tryDefKey = useRef<string | null>(null)
  /** How focus should land after the next section change: on the heading (rail, shortcuts, palette), on a row, or not at all (a field request handles it). */
  const focusOnSwitch = useRef<{ how: 'heading' | 'row' | 'none'; thing?: Thing }>({ how: 'heading' })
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
  const [recover, setRecover] = useState<GameDefinition | null>(null)
  const [artReq, setArtReq] = useState<ArtRequest | null>(null)
  const pictureInput = useRef<HTMLInputElement>(null)
  const pictureTarget = useRef<Thing | null>(null)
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

  // The details drawer: shown while the person has it open and the selected thing has details.
  const drawerVisible = ui.drawerOpen && opensDrawer(selected, section)
  const drawerVisibleRef = useRef(false)
  drawerVisibleRef.current = drawerVisible
  const selectedRef = useRef(selected)
  selectedRef.current = selected
  const draggingRef = useRef(dragging)
  draggingRef.current = dragging
  /** Close the drawer and hand focus back: to the selected thing's row, or its place on the table, or where focus was when it opened. */
  const closeDrawer = useCallback((): void => {
    setUi(u => (u.drawerOpen ? { ...u, drawerOpen: false } : u))
    window.setTimeout(() => {
      const t = selectedRef.current
      const opener = drawerOpener.current
      drawerOpener.current = null
      const target = document.querySelector<HTMLElement>(`[data-dz-focus="${thingKey(t)}"]`)
        ?? document.querySelector<HTMLElement>(`.dz-table-box [data-dz-tk="${t.kind}"][data-dz-ti="${CSS.escape(t.id)}"][tabindex]`)
        ?? (opener && opener.isConnected && !opener.closest('.dz-drawer') ? opener : null)
        ?? document.getElementById('dz-section-h')
      target?.focus()
    }, 0)
  }, [])
  const setDrawerOpen = useCallback((open: boolean): void => { if (open) setUi(u => (u.drawerOpen ? u : { ...u, drawerOpen: true })); else closeDrawer() }, [closeDrawer])

  const announce = useCallback((msg: string) => {
    setAnnouncement('')
    window.setTimeout(() => setAnnouncement(msg), 30)
  }, [])
  const showToast = useCallback((text: string, plain?: boolean) => { setToast({ id: ++toastId.current, text, ...(plain ? { plain } : {}) }) }, [])
  // A toast stays while the pointer or the keyboard is on it, so its Undo can be reached; a long one stays longer.
  const [heldToast, setHeldToast] = useState(0)
  useEffect(() => {
    if (!toast || heldToast === toast.id) return
    const h = window.setTimeout(() => setToast(t => (t && t.id === toast.id ? null : t)), Math.max(7000, toast.text.length * 80))
    return () => window.clearTimeout(h)
  }, [toast, heldToast])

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
    next = capChoices(defRef.current ? settle(defRef.current, next) : next)
    defRef.current = next
    editor.replaceDefinition(next)
    history.push(label, next, coalesce)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor.replaceDefinition, history.push])

  const requestFocus = useCallback((path: string): void => setFocusRequest(r => ({ path, nonce: (r?.nonce ?? 0) + 1 })), [])

  const goSection = useCallback((target: SectionId, thing?: Thing | null): void => {
    setParams(prev => {
      const n = new URLSearchParams(prev)
      n.set('section', target)
      if (thing && thing.kind !== 'game') n.set('thing', thingKey(thing)); else n.delete('thing')
      return n
    }, { replace: true })
  }, [setParams])

  const select = useCallback((t: Thing, focus?: string): void => {
    const d = defRef.current
    const target = sectionForThing(t, focus, sectionRef.current)
    setSelected(t)
    if (target && t.kind !== 'game') setUi(u => ({ ...u, last: { ...u.last, [target]: thingKey(t) } }))
    if (opensDrawer(t, sectionRef.current)) {
      if (!drawerVisibleRef.current) drawerOpener.current = document.activeElement as HTMLElement | null
      setUi(u => (u.drawerOpen ? u : { ...u, drawerOpen: true }))
    }
    if (target && target !== sectionRef.current) {
      focusOnSwitch.current = focus ? { how: 'none' } : { how: 'row', thing: t }
      goSection(target, t)
      announce(`Opened ${SECTION_META[target].label}.`)
    }
    const p = focus ?? (d ? pathOfThing(d, t) : null)
    if (focus && p) requestFocus(p)
  }, [requestFocus, goSection, announce])

  const commit = useCallback((label: string, cmd: C.Cmd, coalesce?: string): boolean => {
    const cur = defRef.current
    if (!cur || readOnly) return false
    const res = cmd(cur)
    if (!res) return false
    if (res.def !== cur) applyDef(res.def, res.message || label, coalesce)
    if (res.select) select(res.select, res.focus)
    else if (res.focus) requestFocus(res.focus)
    if (res.flash) flashLine(res.flash)
    // "Who wins?" is asked only while nobody does.
    if (res.ask && (res.ask.mode !== 'wins' || winnerUnset(res.def))) openAfterAll(res.ask.mode, res.ask.place)
    if (res.ask && res.def === cur) return false
    // The screen-reader announcement carries the text (the toast is not a live region, so it is not read twice);
    // the undo hint is said the first time only, so it does not repeat after every change.
    if (coalesce !== undefined) return true
    announce(toldUndo.current ? res.message : `${res.message} Undo with Control Z.`)
    toldUndo.current = true
    // What the Workshop wrote on its own ("Also: ...") is said in the toast itself, never only in the history.
    showToast(res.def === cur ? res.message : res.message.includes('Also:') ? res.message : label, res.def === cur)
    return true
  }, [readOnly, applyDef, select, requestFocus, announce, showToast])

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
          showToast(`Renamed in ${res.count} place${res.count === 1 ? '' : 's'}`)
          announce(said)
        }
        tr.applied = rn.to
      }
    } else renameTrack.current = null
    applyDef(next, `Edited ${nameOf(next, selected)}`, editKey(`${selected.kind}:${indexOfThing(cur, selected)}`, cur, next))
    // Renaming the thing being edited: keep it selected under its new name (otherwise the details jump back to the game).
    const sec = sectionOf(selected.kind)
    if (sec) {
      const i = indexOfThing(cur, selected)
      const after = ((next[sec.root] as unknown as { id: string }[] | undefined) ?? [])[i]
      if (i >= 0 && after && after.id !== selected.id) setSelected({ kind: selected.kind, id: after.id })
    }
  }, [applyDef, selected, showToast, announce])

  // Deleting something that rules still mention asks first.
  // Changing something that rules still lean on asks the same way: one list of what uses it, then the change.
  const [deleteGuard, setDeleteGuard] = useState<{ thing: Thing; uses: ReturnType<typeof usesOf>; title: string; ok: string; run: () => void; moveable: boolean } | null>(null)
  /** `fromTable`: the delete was pressed on the canvas. The table is written out by hand first (one undo step) and nothing is selected afterwards. */
  const doDelete = useCallback((t: Thing, fromTable: boolean): void => {
    // A stage is taken out the way the turn strip does it: what led to it now leads on, so no stage is left unreachable.
    if (t.kind === 'stage') {
      const cur = defRef.current
      if (!cur) return
      const first = removeStage(cur, t.id)
      if (!first.ok) { announce(first.reason); showToast(first.reason); return }
      commit('Remove a stage', d => { const r = removeStage(d, t.id); return r.ok ? { def: r.def, select: r.stageId ? { kind: 'stage', id: r.stageId } : GAME, message: r.message } : null })
      return
    }
    commit(`Delete ${nameOf(defRef.current ?? ({ meta: {} } as GameDefinition), t)}`, d => {
      const base = fromTable && !Array.isArray(d.table?.widgets) ? (() => { const m = materialise(d); return m.ok ? m.def : d })() : d
      const r = C.deleteThing(base, t)
      return r && fromTable ? { def: r.def, message: r.message } : r
    })
  }, [commit, announce, showToast])
  const requestDelete = useCallback((t: Thing, opts?: { fromTable?: boolean }): void => {
    const cur = defRef.current
    if (!cur) return
    const fromTable = opts?.fromTable === true
    const uses = usesOf(cur, t)
    const run = (): void => doDelete(t, fromTable)
    if (uses.length > 0) { setDeleteGuard({ thing: t, uses, title: `Delete ${nameOf(cur, t)}?`, ok: 'Delete', run, moveable: true }); return }
    run()
  }, [doDelete])
  const confirmUses = useCallback((t: Thing, title: string, ok: string, run: () => void): void => {
    const cur = defRef.current
    const uses = cur ? usesOf(cur, t) : []
    if (uses.length > 0) setDeleteGuard({ thing: t, uses, title, ok, run, moveable: false }); else run()
  }, [])

  /** After undo or redo: if the change is in another section, the toast offers to show it (the view never jumps by itself). */
  function toastChange(text: string, before: GameDefinition | null, after: GameDefinition): void {
    const where = before ? changedSections(before, after) : []
    const away = where.length > 0 && !where.includes(sectionRef.current) ? where[0] : undefined
    setToast({ id: ++toastId.current, text, show: away })
    announce(away ? `${text}. Also changed in ${SECTION_META[away].label}.` : text)
  }
  function undo(): void {
    const label = history.entries[history.index]?.label
    const before = defRef.current
    const e = history.undo()
    if (!e) return
    defRef.current = e.def
    editor.replaceDefinition(e.def)
    toastChange(`Undid: ${label}`, before, e.def)
  }
  function redo(): void {
    const before = defRef.current
    const e = history.redo()
    if (!e) return
    defRef.current = e.def
    editor.replaceDefinition(e.def)
    toastChange(`Redid: ${e.label}`, before, e.def)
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

  /** There is no pop-up menu. Old callers that ask for one get the thing opened (its details open beside it). */
  const openMenu = useCallback((thing: Thing): void => { select(thing) }, [select])

  const handleFiles = useCallback(async (files: File[], target: Thing | null): Promise<void> => {
    const cur = defRef.current
    if (!cur || readOnly || files.length === 0) return
    const images = files.filter(f => ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(f.type))
    if (images.length === 0) { announce('That file is not a picture. Use PNG, JPEG, WebP or GIF.'); showToast('Not a picture'); return }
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
    if (entry.disabled && !entry.children) { announce(entry.disabled); showToast(entry.disabled); return }
    if (entry.ui === 'rename') { select(thing, `${pathOfThing(cur, thing)}.${thing.kind === 'action' ? 'label' : 'id'}`); return }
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
    if (entry.ui === 'addon') { setAddOnAsk(true); return }
    // "Put things here" comes from their hand (made with the move when there is none); "take from here" goes from the place.
    if (entry.ui === 'offer') { openOffer(entry.id === 'put' ? { from: handOf(cur) ?? 'hand', to: thing.id } : { from: thing.id }); return }
    if (entry.run) {
      if (!commit(entry.label, entry.run)) { announce(`${entry.label}: nothing to change.`) }
    }
  }, [commit, select, announce, showToast, requestDelete])

  const reorder = useCallback((t: Thing, delta: -1 | 1): void => {
    const cur = defRef.current
    if (!cur) return
    const i = indexOfThing(cur, t)
    if (i < 0) return
    if (t.kind === 'stage') {
      const r = moveStage(cur, t.id, delta)
      if (!r.ok) { announce(r.reason); return }
      commit('Move', () => ({ def: r.def, select: t, message: r.message }))
      window.setTimeout(() => (document.querySelector(`[data-dz-focus="${thingKey(t)}"]`) as HTMLElement | null)?.focus(), 30)
      return
    }
    const res = C.moveThing(cur, t, i + delta)
    if (!res) { announce(`${nameOf(cur, t)} is already ${delta < 0 ? 'first' : 'last'}.`); return }
    commit('Move', () => res)
    window.setTimeout(() => (document.querySelector(`[data-dz-focus="${thingKey(t)}"]`) as HTMLElement | null)?.focus(), 30)
  }, [commit, announce])

  // ── Problems ──────────────────────────────────────────────────────────────
  // A to-do (no moves yet) is listed behind the badge but is not an error: it never blocks the table or the checks.
  const todoDiags = useMemo(() => (definition ? diagnostics.filter(d => explain(definition, d).severity === 'todo') : []), [definition, diagnostics])
  const hardDiags = useMemo(() => diagnostics.filter(d => !todoDiags.includes(d)), [diagnostics, todoDiags])
  const problems = useMemo(() => (definition ? problemsByThing(definition, hardDiags) : new Map()), [definition, hardDiags])
  const errorCount = hardDiags.filter(d => d.severity === 'error').length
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
    // In Try it a thing opens beside the table; only a start line or other game-wide setting leaves it.
    const fromTry = sectionRef.current === 'try' && !!path && thingForPath(d, path).kind === 'game'
    if (path) jumpToProblem(path)
    else if (!ruleId) return
    else if ((d.rules ?? []).some(r => r.id === ruleId)) select({ kind: 'rule', id: ruleId })
    else if ((d.actions ?? []).some(a => a.id === ruleId)) select({ kind: 'action', id: ruleId })
    else return
    // The try session is kept in the shell, so the way back is one press.
    if (fromTry) { setToast({ id: ++toastId.current, text: 'Your test game is kept.', back: true }); announce('Your test game is kept.') }
  }, [jumpToProblem, select, announce])
  const problemCursor = useRef(0)
  const nextProblem = useCallback((): void => {
    if (diagnostics.length === 0) { announce('No problems.'); return }
    const d = diagnostics[problemCursor.current % diagnostics.length]
    problemCursor.current++
    jumpToProblem(d.path)
    announce(`Problem ${((problemCursor.current - 1) % diagnostics.length) + 1} of ${diagnostics.length}: ${defRef.current ? explain(defRef.current, d).sentence : d.message}`)
  }, [diagnostics, jumpToProblem, announce])

  // ── Autosave and recovery ─────────────────────────────────────────────────
  useEffect(() => {
    if (!dirty || readOnly || saveState === 'saving' || saveState === 'conflict') return
    const h = window.setTimeout(() => { void editor.save() }, 700)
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
    void (async () => {
      try {
        const raw = localStorage.getItem(`meepliton.workshop.recover.${id}`)
        if (!raw) return
        const saved = JSON.parse(raw) as { revision: number; def: GameDefinition }
        if (saved.revision !== editor.revision) return
        const recovered = saved.def
        if (JSON.stringify(recovered) !== JSON.stringify(definition)) setRecover(recovered)
      } catch { /* ignore */ }
    })()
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
          el.focus(); el.scrollIntoView({ block: 'center' })
          // A new rule that does nothing yet asks what it does, straight away.
          if (/\.do$/.test(focusRequest.path) && !el.querySelector('.dz-steplist')) el.querySelector<HTMLButtonElement>('.dz-addstep')?.click()
          return
        }
        const cut = Math.max(p.lastIndexOf('.'), p.lastIndexOf('['))
        if (cut <= 0) break
        p = p.slice(0, cut)
      }
      (document.getElementById('dz-inspector-name') ?? document.getElementById('dz-section-h'))?.focus()
    }, 120)
    return () => window.clearTimeout(handle)
  }, [focusRequest])

  // ── Sections: the URL, what is remembered, and where focus lands ──────────────
  const loaded = editor.loadState === 'ready' && !!definition
  const startedThing = useRef(false)
  // First load: a `thing` in the address selects that thing (a deep link). No `section` in the address: write the one in use.
  useEffect(() => {
    if (!loaded || startedThing.current) return
    startedThing.current = true
    const d = defRef.current
    const t = thingFromKey(params.get('thing'))
    if (t && d && (indexOfThing(d, t) >= 0 || t.kind === 'space')) {
      setSelected(t)
      if (!urlSection) goSection(sectionForThing(t) ?? section, t)
    } else if (!urlSection) goSection(section, null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])
  // Keep `thing` in the address in step with the selection (replace, so Back leaves the Workshop).
  useEffect(() => {
    if (!loaded || !startedThing.current) return
    const want = selected.kind !== 'game' && sectionForThing(selected) === section ? thingKey(selected) : null
    if ((params.get('thing') ?? null) === want) return
    setParams(prev => { const n = new URLSearchParams(prev); if (want) n.set('thing', want); else n.delete('thing'); return n }, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, selected, section])
  useEffect(() => { saveUi(id, { ...ui, section }) }, [id, ui, section])
  const prevSection = useRef<SectionId | null>(null)
  const problemsIn = useMemo(() => {
    const out: Record<SectionId, number> = { start: 0, board: 0, rules: 0, look: 0, try: 0, share: 0 }
    for (const d of hardDiags) out[sectionForPath(d.path)]++
    return out
  }, [hardDiags])
  useEffect(() => {
    if (!loaded) return undefined
    const first = prevSection.current === null
    const changed = prevSection.current !== section
    prevSection.current = section
    if (!changed) return undefined
    // Opening Try it starts trying (unless a found game was just loaded into it).
    // The session stays alive across section switches; it restarts on the first open only. A changed game replays the same moves.
    if (tryIt) {
      const key = defRef.current ? JSON.stringify(defRef.current) : ''
      if (keepTry.current) keepTry.current = false
      else if (tryDefKey.current === null && trying.saved()) {
        // A reload: carry on with the game that was left, same shuffle and moves.
        const kept = trying.saved()
        if (kept) trying.load(kept.seed, kept.moves)
      } else if (tryDefKey.current === null) trying.startAgain()
      // A changed game keeps the shuffle and the moves: the table replays them (see useTry).
      tryDefKey.current = key
    }
    if (first) return undefined
    const how = focusOnSwitch.current
    focusOnSwitch.current = { how: 'heading' }
    if (how.how === 'none') return undefined
    const h = window.setTimeout(() => {
      if (how.how === 'row' && how.thing) {
        const row = document.querySelector<HTMLElement>(`[data-dz-focus="${thingKey(how.thing)}"]`)
        if (row) { row.focus(); return }
      }
      document.getElementById('dz-section-h')?.focus()
    }, 100)
    return () => window.clearTimeout(h)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, loaded])
  useEffect(() => {
    if (!definition) return undefined
    const old = document.title
    document.title = `${SECTION_META[section].label} \u00B7 ${definition.meta.name || 'Untitled game'} \u00B7 Workshop`
    return () => { document.title = old }
  }, [section, definition?.meta.name]) // eslint-disable-line react-hooks/exhaustive-deps
  /** A person chose a section (rail, shortcut, palette): restore what they had selected there, say where they are, focus its heading. */
  const pickSection = useCallback((target: SectionId): void => {
    focusOnSwitch.current = { how: 'heading' }
    const d = defRef.current
    const last = thingFromKey(ui.last[target])
    const keep = last && d && (indexOfThing(d, last) >= 0 || last.kind === 'space') ? last : null
    if (target !== sectionRef.current) setSelected(keep ?? GAME)
    goSection(target, keep)
    const n = problemsIn[target]
    announce(`${SECTION_META[target].label}.${n > 0 ? ` ${n} problem${n === 1 ? '' : 's'} here.` : ''}`)
    if (target === sectionRef.current) document.getElementById('dz-section-h')?.focus()
  }, [ui.last, goSection, problemsIn, announce])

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
  const previewDef = useMemo(() => (definition && section === 'board' ? gridPreview(definition) : definition), [definition, section])
  const preview = usePreview(previewDef, seed, seatsWanted, editor.loadState === 'ready', variant)
  const seats = preview.good?.players ?? seatsWanted
  const [tryPlayers, setTryPlayers] = useState<number | null>(null)
  const tryCount = Math.max(1, Math.min(definition?.meta.maxPlayers ?? 2, tryPlayers ?? seatsWanted))
  const tryKey = useMemo(() => (definition ? `${id}:${hashText(JSON.stringify(definition) + JSON.stringify(variant) + tryCount)}` : null), [definition, variant, tryCount, id])
  const trying = useTry(definition, tryIt, tryCount, variant, tryKey)
  const [playingOut, setPlayingOut] = useState(false)
  const playCtl = useRef<AbortController | null>(null)
  async function playOut(): Promise<void> {
    const d = defRef.current
    if (!d) return
    playCtl.current?.abort()
    const c = new AbortController()
    playCtl.current = c
    setPlayingOut(true)
    try {
      const out = await playItOut(d, trying.seed, tryCount, trying.moves, variant, c.signal)
      trying.load(trying.seed, out.moves)
      if (!out.over) announce('Stopped before the end.')
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) announce('Could not play it out just now.')
    } finally { setPlayingOut(false) }
  }
  useEffect(() => () => playCtl.current?.abort(), [])
  // A Game start line that cannot run: found by playing the start with fewer steps, and listed like any other problem (with Show).
  const fault = useSetupFault(definition, preview.message ?? trying.error, seatsWanted, variant)

  // Can this game get stuck? Checked once edits settle; shown with the other problems.
  const check = useStuckCheck(definition, variant, editor.loadState === 'ready' && !readOnly && errorCount === 0)
  const entries = useMemo(() => checkEntries(check, definition).filter(e => !(fault && e.text.startsWith('Game start does not run'))), [check, definition, fault])
  const own = useMemo(() => (definition ? ownProblems(definition) : []), [definition])
  const [finding, setFinding] = useState(false)
  const [findMessage, setFindMessage] = useState<string | null>(null)
  const findCtl = useRef<AbortController | null>(null)
  // The bar counts exactly the rows the list shows (the same problems, merged the same way), never more.
  const listed = useMemo(() => (definition ? problemsOf(definition, fault ? [...diagnostics, fault] : diagnostics) : []), [definition, diagnostics, fault])
  const problemTotal = listed.filter(p => p.severity !== 'todo').length + entries.length
  const todoTotal = listed.filter(p => p.severity === 'todo').length
  const stuckSeen = useRef(false)
  useEffect(() => {
    const stuck = entries.some(e => e.kind === 'stuck')
    if (stuck && !stuckSeen.current) announce('The check found that this game can get stuck. It is counted at the top.')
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
      keepTry.current = true
      goSection('try')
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
    onDragStart: ({ active }: { active: { data: { current?: unknown } } }): string => {
      const d = active.data.current as DragData | undefined
      const fromStage = d?.type === 'thing' && d.fromStage
      return `Picked up ${d?.label ?? 'item'}. Use the arrow keys to choose where it goes, Space to drop, Escape to cancel.${fromStage ? ' It moves to the stage you choose. Hold Shift when you drop to add it there as well and keep it where it is.' : ''}`
    },
    onDragOver: ({ active, over }: { active: { data: { current?: unknown } }; over: { data: { current?: unknown } } | null }): string => {
      const cur = defRef.current
      return cur ? overText(cur, (active.data.current as DragData | undefined) ?? null, (over?.data.current as DropData | undefined) ?? null, shiftRef.current) : ''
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
      // Ctrl Shift 1 to 6: the sections. Never Cmd (macOS screenshots) and never Alt (browser tabs).
      if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && /^Digit[1-6]$/.test(e.code)) { e.preventDefault(); pickSection(SECTION_IDS[Number(e.code.slice(5)) - 1]); return }
      if (e.key === 'F6') { e.preventDefault(); cycleRegion(e.shiftKey ? -1 : 1); return }
      if (isEditable(e.target)) return
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return }
      if (mod && k === 'y') { e.preventDefault(); redo(); return }
      if (e.key === 'F8') { e.preventDefault(); nextProblem(); return }
      const inRegion = (e.target as HTMLElement | null)?.closest('.dz-rail, .dz-table-box, .dz-inspector, .dz-things, .dz-ov, .dz-drawer')
      if (!inRegion || readOnly) return
      if (e.key === 'F2' && selected.kind !== 'game') { e.preventDefault(); runEntry({ id: 'rename', label: 'Rename', group: 'change', ui: 'rename' }, selected) }
      else if (mod && k === 'd' && selected.kind !== 'game') { e.preventDefault(); commit('Duplicate', d => C.duplicateThing(d, selected)) }
      else if (e.key === 'Delete' && selected.kind !== 'game' && !(e.target as HTMLElement).closest('.dz-inspector-form')) { e.preventDefault(); requestDelete(selected) }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })
  /** F6 / Shift F6: bar, rail, section, details. */
  function cycleRegion(dir: 1 | -1): void {
    const regions: [string, () => HTMLElement | null][] = [
      ['.dz-bar', () => document.querySelector<HTMLElement>('.dz-bar-back')],
      ['.dz-sections', () => document.querySelector<HTMLElement>('.dz-sections [aria-current="page"]')],
      ['.dz-section-main', () => document.getElementById('dz-section-h')],
      ['.dz-drawer', () => document.querySelector<HTMLElement>('.dz-drawer .dz-dr-namefield, #dz-inspector-name')],
    ]
    const live = regions.filter(([sel]) => document.querySelector(sel))
    const at = live.findIndex(([sel]) => document.activeElement?.closest(sel))
    const next = live[(at < 0 ? (dir > 0 ? 0 : live.length - 1) : (at + dir + live.length) % live.length)]
    next?.[1]()?.focus()
  }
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

  // ── The drawer: Esc closes it, and it says (or, as an overlay, takes focus) when it opens ──
  useEffect(() => {
    const h = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented || draggingRef.current) return
      // An open header list closes first, wherever the focus is: not the panel behind it.
      if (document.getElementById('dz-problems-pop')) { e.preventDefault(); setProblemsOpen(false); problemsBtn.current?.focus(); return }
      if (!drawerVisibleRef.current) return
      const t = e.target as HTMLElement | null
      if (t && t !== document.body && (!t.closest('.dz-workshop') || t.closest('.dz-overlay, .dz-menu-layer, .dz-pop') || t.tagName === 'SELECT')) return
      e.preventDefault()
      closeDrawer()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [closeDrawer])
  const drawerWas = useRef(false)
  useEffect(() => {
    if (drawerVisible && !drawerWas.current) {
      const d = defRef.current
      if (wide) { if (d) announce(`Details for ${nameOf(d, selectedRef.current)}. Press F6 to go there.`) }
      else { const h = window.setTimeout(() => document.querySelector<HTMLElement>('.dz-drawer .dz-drawer-close')?.focus(), 0); drawerWas.current = true; return () => window.clearTimeout(h) }
    }
    drawerWas.current = drawerVisible
    return undefined
  }, [drawerVisible, wide, announce])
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
    def: definition, readOnly, selected, select, commit, requestDelete, confirmUses, said: d => { const p = explain(definition, d); return { sentence: p.sentence, fix: p.fix ? { label: p.fix.label, run: el => runFix(commit, definition, p, el) } : null } }, runEntry, openMenu, problems, announce, reorder, stageHint, dragging, dropFiles: (f, t) => void handleFiles(f, t),
    openArt: (r: ArtRequest) => setArtReq(r), view: preview.good?.views[String(Math.min(seat, Math.max(0, (preview.good?.players ?? 1) - 1)))] ?? preview.good?.views['0'] ?? null,
    section, goSection: pickSection, drawer: { open: ui.drawerOpen, setOpen: setDrawerOpen }, line: { open: ui.rulesExpanded, setOpen: a => setUi(u => ({ ...u, rulesExpanded: a })) }, preview, seat,
  } : null), [definition, readOnly, selected, select, commit, requestDelete, confirmUses, runEntry, openMenu, problems, announce, reorder, stageHint, dragging, handleFiles, preview.good, seat, section, pickSection, ui.drawerOpen, setDrawerOpen, ui.rulesExpanded, preview, seat])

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
    : saveState === 'failed' ? 'Not saved'
    : saveState === 'conflict' ? 'Changed elsewhere'
    : dirty ? 'Unsaved' : 'Saved'
  const saveIcon = saveState === 'saving' ? '\u21BB' : dirty || saveState === 'failed' || saveState === 'conflict' ? '\u25CF' : '\u2713'

  /** Art tools live in Look: go there quietly (the dialog takes focus) and open the tool. */
  const openArtIn = (r: ArtRequest): void => { if (sectionRef.current !== 'look') { focusOnSwitch.current = { how: 'none' }; goSection('look') } setArtReq(r) }

  const commands: PaletteCommand[] = [
    ...PALETTE_ITEMS.map(it => ({ id: `add-${it.id}`, label: it.group === 'Table' ? `Add ${it.label} to the table` : `Add ${it.label}`, run: () => (it.id === 'button' ? openButtonAsk({ layout: 'wide' }) : makeThing({ commit, readOnly }, it.id)) })),
    { id: 'value-choice', label: 'Add a value with choices', run: () => commit('Add a value with choices', d => C.addValue(d, 'shared', 'choice')) },
    { id: 'board-hex', label: 'Add a hex board', run: () => commit('Add hex board', d => { const r = addBoardShape(d, 'hex'); return r }) },
    { id: 'board-track', label: 'Add a track', run: () => commit('Add track', d => addBoardShape(d, 'track')) },
    { id: 'board-ring', label: 'Add a ring board', run: () => commit('Add ring board', d => addBoardShape(d, 'ring')) },
    { id: 'board-map', label: 'Add a map', run: () => commit('Add map', d => C.addPlace(d, 'map')) },
    { id: 'stage', label: 'Add a stage', run: () => commit('Add stage', d => C.addStage(d)) },
    { id: 'action', label: 'Add something players can do', run: () => openAddMove(stageHint, { x: 360, y: 120 }) },
    { id: 'q-choices', label: 'Add a question (pick from choices)', run: () => commit('Add question', d => P.addPrompt(d, 'choices')) },
    { id: 'q-yesno', label: 'Add a question (yes or no)', run: () => commit('Add question', d => P.addPrompt(d, 'yesno')) },
    { id: 'q-pick', label: 'Add a question (pick a piece)', run: () => commit('Add question', d => P.addPrompt(d, 'pick')) },
    { id: 'q-number', label: 'Add a question (a number)', run: () => commit('Add question', d => P.addPrompt(d, 'number')) },
    { id: 'q-text', label: 'Add a question (text)', run: () => commit('Add question', d => P.addPrompt(d, 'text')) },
    { id: 'routine', label: 'Add a routine', run: () => commit('Add routine', d => C.addRoutine(d)) },
    { id: 'calc', label: 'Add a calculation', run: () => commit('Add calculation', d => C.addCalc(d)) },
    { id: 'watch', label: 'Add a rule for when a count or calculation changes', run: () => commit('Add a change rule', d => addEventRule(d, { id: 'changes', of: d.zones.some(z => z.scope === 'shared') ? `count(${d.zones.find(z => z.scope === 'shared')?.id})` : 'count(players)' })) },
    { id: 'always', label: 'Add an always-checked rule', run: () => commit('Add always-checked rule', d => C.asSoonAs(d)) },
    { id: 'art-library', label: 'Art library: add, rename, replace pictures', run: () => openArtIn({ kind: 'library' }) },
    { id: 'art-faces', label: 'Give a piece a picture', run: () => openArtIn({ kind: 'faces', pieceId: selected.kind === 'piece' ? selected.id : undefined }) },
    { id: 'art-sheet', label: 'Use a sheet for a piece', run: () => openArtIn({ kind: 'sheetUse', pieceId: selected.kind === 'piece' ? selected.id : undefined }) },
    { id: 'art-board', label: 'Put a board on a picture board', run: () => openArtIn({ kind: 'board', boardId: selected.kind === 'board' ? selected.id : undefined }) },
    { id: 'art-mat', label: 'Give a place a picture (a mat)', run: () => openArtIn({ kind: 'mat', placeId: selected.kind === 'place' ? selected.id : undefined }) },
    { id: 'art-icons', label: 'Icons for values and words', run: () => openArtIn({ kind: 'icons', valueId: selected.kind === 'value' ? selected.id : undefined }) },
    { id: 'art-look', label: 'Table background and colours', run: () => openArtIn({ kind: 'look' }) },
    { id: 'comfort', label: 'Take-backs and end turn: taking moves back, ending a turn, are you sure?', run: () => select(GAME, 'meta.undo') },
    { id: 'comfort-undo', label: 'Let players take moves back (the whole turn)', run: () => commit('Players can take moves back', d => K.setUndo(d, 'turn')) },
    { id: 'comfort-end', label: 'Players press End turn to finish their turn', run: () => commit('Players press End turn', d => K.setEndModeAll(d, 'manual')) },
    { id: 'how-key', label: 'Give the selected move a key', run: () => { if (selected.kind === 'action') commit('Add a key', d => I.addKeyInput(d, selected.id)); else announce('Select a move first.') } },
    { id: 'how-drag', label: 'Let players drag a piece to do the selected move', run: () => { if (selected.kind === 'action') commit('Add a drag', d => I.addDragInput(d, selected.id)); else announce('Select a move first.') } },
    { id: 'arrange', label: 'Lay out the table', run: () => { focusOnSwitch.current = { how: 'none' }; goSection('board'); window.setTimeout(() => document.querySelector<HTMLElement>('.dz-gr-frame')?.focus(), 250) } },
    { id: 'tidy', label: 'Tidy the table (desktop layout)', run: () => commit('Tidy the table', d => { const r = tidyTable(d, 'wide'); return r.ok ? { def: r.def, message: r.message } : null }) },
    { id: 'reset-phone', label: 'Reset the phone layout', run: () => commit('Reset the phone layout', d => { const r = resetPhoneLayout(d); return r.ok ? { def: r.def, message: r.message } : null }) },
    { id: 'undo', label: 'Undo', hint: 'Ctrl+Z', run: undo },
    { id: 'redo', label: 'Redo', hint: 'Ctrl+Shift+Z', run: redo },
    { id: 'problems', label: 'Show problems', hint: `${diagnostics.length}`, run: () => setProblemsOpen(true) },
    { id: 'next', label: 'Go to the next problem', hint: 'F8', run: nextProblem },
    { id: 'game', label: 'Open the game settings', run: () => pickSection('start') },
    { id: 'share', label: 'Share this game', run: () => pickSection('share') },
    { id: 'json', label: 'View or edit the JSON', run: () => setJsonOpen(true) },
    { id: 'play', label: 'Play now', run: requestPlay },
    ...SECTION_IDS.map(sid => ({ id: `go-${sid}`, label: `Go to ${SECTION_META[sid].label}`, hint: `Ctrl+Shift+${SECTION_META[sid].shortcut}`, run: () => pickSection(sid) })),
  ]

  const sectionProps: SectionProps = {
    section, gameId: id, def: definition, base, baseProblem, readOnly, dirty, role: editor.myRole, isExample: editor.isExample, canShare, canMakeAddOn: canMakeExpansion && !readOnly,
    diagnostics, errorCount, showProblems: () => setProblemsOpen(true), jumpToProblem, validateNow: editor.validateNow,
    selected, select, goSection: pickSection, drawer: ws.drawer,
    commit, update, applyDef, announce, toast: showToast,
    addFiles: (f, t) => void handleFiles(f, t), openArt: (r: ArtRequest) => setArtReq(r),
    ui: {
      rulesExpanded: ui.rulesExpanded, setRulesExpanded: a => setUi(u => ({ ...u, rulesExpanded: a })),
    },
    settings: { options, values: previewValues, setValue: (oid, v) => setVariantValues(x => ({ ...x, [oid]: v })), addOns: switchable, ticked: tickedAddOns, toggleAddOn: a => setAddOns(l => (l.includes(a) ? l.filter(x => x !== a) : [...l, a])) },
    table: { preview, seat, seats, setSeat, reshuffle: () => setSeed(x => x + 1) },
    trying: { state: trying, players: tryCount, playerRange: [definition.meta.minPlayers, definition.meta.maxPlayers], setPlayers: n => { setTryPlayers(n); trying.startAgain() }, jumpToSource, fault, playOut: () => void playOut(), playingOut, stopPlayOut: () => playCtl.current?.abort() },
    check: { check, entries, finding, message: findMessage, showMeOne: n => void showMeOne(n), stop: () => findCtl.current?.abort() },
    play: { request: requestPlay, playing, error: playError },
    sharing: { visibility: editor.visibility, allowCopy: editor.allowCopy, setLocal: editor.setSharingLocal },
    addOn: { expansions: editor.expansions, ask: () => setAddOnAsk(true), make: makeExpansion, making: makingExpansion, error: expansionError },
  }

  const moreEntries: MoreEntryDef[] = [
    { id: 'history', label: 'History\u2026', run: () => setHistoryOpen(true) },
    { id: 'find', label: 'Find or do anything', shortcut: 'Ctrl K', run: () => setPaletteOpen(true) },
    ...(canMakeExpansion && !readOnly ? [{ id: 'addon', label: 'Make an add-on\u2026', run: () => setAddOnAsk(true) }] : []),
    { id: 'ruletext', label: ruleText ? 'Hide rule text' : 'Show rule text', run: () => setRuleText(!ruleText) },
    { id: 'json', label: 'View or edit the JSON\u2026', run: () => setJsonOpen(true) },
    { id: 'theme', label: theme === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme', run: toggleTheme },
    { id: 'shortcuts', label: 'Keyboard shortcuts', run: () => setShortcutsOpen(true) },
    { id: 'account', label: 'Account settings', run: () => { if (dirty && !readOnly) setLeaveTarget('/account'); else navigate('/account') } },
  ]

  const trap = trapTab
  const drawerName = nameOf(definition, selected)
  const drawerBody = <Inspector update={update} onClose={closeDrawer} />
  const broken = (body: ReactNode): ReactNode => <Broke undo={{ can: history.canUndo && !readOnly, run: undo }} resetKey={`${selected.kind}:${selected.id}:${history.index}`}>{body}</Broke>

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
              <a href="#dz-section-h" onClick={e => { e.preventDefault(); document.getElementById('dz-section-h')?.focus() }}>Skip to the section</a>
              <a href="#dz-inspector" onClick={e => { e.preventDefault(); document.getElementById('dz-inspector-name')?.focus() }}>Skip to details</a>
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
              save={{ text: saveText, icon: saveIcon, state: saveState, dirty, run: () => void editor.save() }}
              undo={{ can: history.canUndo && !readOnly, label: history.entries[history.index]?.label ?? '', run: undo }}
              redo={{ can: history.canRedo && !readOnly, label: history.entries[history.index + 1]?.label ?? '', run: redo }}
              problems={{
                first: definition ? <FirstProblem def={definition} diags={diagnostics} commit={commit} readOnly={readOnly} onOpen={() => setProblemsOpen(true)} className="dz-bar-first" /> : null,
                total: problemTotal, todo: todoTotal, hasError: errorCount > 0 || !!fault || entries.some(e => e.kind !== 'limit'), checking: check.state === 'waiting' || check.state === 'running',
                open: problemsOpen, toggle: () => setProblemsOpen(o => !o), buttonRef: problemsBtn,
                popover: problemsOpen ? (
                  <div className="dz-pop dz-pop-wide" id="dz-problems-pop" role="dialog" aria-label="Problems" onKeyDown={e => { if (e.key === 'Escape') setProblemsOpen(false) }}>
                    {definition && (diagnostics.length > 0 || own.length > 0 || fault) && <ProblemList def={definition} items={fault ? [...diagnostics, fault] : diagnostics} jump={jumpToProblem} commit={commit} readOnly={readOnly} />}
                    <CheckList check={check} entries={entries} finding={finding} findMessage={findMessage} def={definition} onShowOne={n => void showMeOne(n)} onStop={() => findCtl.current?.abort()} onOpen={id => { setProblemsOpen(false); jumpToSource(null, id) }} />
                    {diagnostics.length === 0 && own.length === 0 && !fault && entries.length === 0 && check.state === 'idle' && <p className="dz-hint">No problems.</p>}
                  </div>
                ) : null,
              }}
              play={{ label: dirty && !readOnly ? 'Save and play' : 'Play now', busy: playing, run: requestPlay, tryFirst: () => goSection('try') }}
              onBack={e => { if (dirty && !readOnly) { e.preventDefault(); setLeaveTarget('/designer') } }}
              more={{
                entries: moreEntries, buttonRef: moreBtn,
                historyPopover: historyOpen ? (
                  <div className="dz-pop" id="dz-history" role="dialog" aria-label="History of changes" onKeyDown={e => { if (e.key === 'Escape') setHistoryOpen(false) }}>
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
                <b>Unsaved changes found.</b>{' '}
                <button type="button" className="btn btn-primary btn-sm dz-tap" onClick={() => { applyDef(recover, 'Restored unsaved changes'); setRecover(null) }}>Restore them</button>{' '}
                <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => { setRecover(null); try { localStorage.removeItem(`meepliton.workshop.recover.${id}`) } catch { /* ignore */ } }}>Discard them</button>
              </div>
            )}

            <div className="dz-shell" data-drawer={drawerVisible && wide ? 'docked' : 'none'}>
              <SectionRail current={section} problemsIn={problemsIn} onPick={pickSection}
                hrefFor={sid => `/designer/${id}?section=${sid}${ui.last[sid] ? `&thing=${encodeURIComponent(ui.last[sid] as string)}` : ''}`} />
              <main className="dz-section-main" id="dz-main" aria-labelledby="dz-section-h" data-section={section}>
                <Broke undo={{ can: history.canUndo && !readOnly, run: undo }} resetKey={`${section}:${history.index}`}><SectionView {...sectionProps} /></Broke>
              </main>
              {drawerVisible && wide && (
                <aside className="dz-drawer dz-drawer-docked" id="dz-inspector" aria-label={`Details: ${drawerName}`}>{broken(drawerBody)}</aside>
              )}
            </div>
            {drawerVisible && !wide && (
              <>
                <div className="dz-drawer-scrim" aria-hidden="true" onClick={closeDrawer} />
                <div className="dz-drawer dz-drawer-overlay" id="dz-inspector" role="dialog" aria-modal="true" aria-label={`Details: ${drawerName}`} onKeyDown={trap}>{broken(drawerBody)}</div>
              </>
            )}

            {toast && (
              <div className="dz-toast" role="group" aria-label="Message"
                onMouseEnter={() => setHeldToast(toast.id)} onMouseLeave={() => setHeldToast(0)}
                onFocus={() => setHeldToast(toast.id)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeldToast(0) }}>
                <span>{toast.text}</span>
                {history.canUndo && !readOnly && !toast.plain && !toast.text.startsWith('Undid') && !toast.text.startsWith('Redid') && <button type="button" className="dz-link-btn" onClick={() => { undo(); setToast(null) }}>Undo</button>}
                {toast.back && <button type="button" className="dz-link-btn" onClick={() => { setToast(null); pickSection('try') }}>Back to Try it</button>}
                {toast.show && <button type="button" className="dz-link-btn" onClick={() => { const to = toast.show as SectionId; setToast(null); pickSection(to) }}>Show in {SECTION_META[toast.show].label}</button>}
                <button type="button" className="dz-icon-btn" aria-label="Dismiss" onClick={() => setToast(null)}>{'\u2715'}</button>
              </div>
            )}

            <input ref={pictureInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" tabIndex={-1} aria-label="Choose a picture"
              onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (f.length) void handleFiles(f, pictureTarget.current) }} />

            <ArtHost req={artReq} onClose={() => setArtReq(null)} />
            <AddMovePicker />
            <AddEndPicker />
            <AfterAll />
            <OfferHost />
            <MakeHost />
            <ButtonAsk />
            {paletteOpen && <CommandPalette commands={commands} onClose={() => setPaletteOpen(false)} />}

            {moveTo && (
              <Dialog title={`Move ${nameOf(definition, moveTo)} to...`} onClose={() => setMoveTo(null)}>
                <ol className="dz-moveto">
                  {(() => {
                    const rows = itemsOfKind(definition, moveTo.kind)
                    return rows.map((r, i) => (
                      <li key={r.id}>
                        <button type="button" className="btn btn-secondary dz-tap" disabled={r.id === moveTo.id}
                          onClick={() => { const t = moveTo; setMoveTo(null); commit('Move', d => C.moveThing(d, t, i)) }}>
                          {r.id === moveTo.id ? `${i + 1}. ${r.id} (now)` : `${i + 1}. ${r.id}`}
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
                  return uses.length === 0 ? <p>Not used.</p> : (
                    <UseList def={definition} uses={uses} limit={99} onPick={u => { setUsesFor(null); select(u.thing, u.path) }} />
                  )
                })()}
                <div className="dz-actions"><button type="button" className="btn btn-secondary dz-tap" onClick={() => setUsesFor(null)}>Close</button></div>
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
            {deleteGuard && (() => {
              const g = deleteGuard
              const others = g.moveable && g.thing.kind === 'board' ? otherBoards(definition, g.thing.id) : []
              const close = (): void => setDeleteGuard(null)
              return (
                <Dialog title={g.title} onClose={close} initialFocusSelector="[data-initial]">
                  <p>Used by:</p>
                  <UseList def={definition} uses={g.uses} onPick={u => { close(); select(u.thing, u.path) }} />
                  <div className="dz-actions">
                    <button type="button" data-initial className="btn btn-secondary dz-tap" onClick={close}>Cancel</button>
                    {others.length > 0 && <button type="button" className="btn btn-secondary dz-tap" onClick={() => { close(); commit(`Move to ${others[0].label}`, d => moveToBoard(d, g.thing.id, others[0].id)) }}>Move pieces and rules to {others[0].label}</button>}
                    <button type="button" className={`btn ${g.moveable ? 'btn-danger' : 'btn-primary'} dz-tap`} onClick={() => { close(); g.run() }}>{g.ok}</button>
                  </div>
                </Dialog>
              )
            })()}
            {saveState === 'conflict' && (
              <Dialog title="This game changed elsewhere" role="alertdialog" onClose={editor.dismissConflict} initialFocusSelector="[data-initial]">
                <p>A newer version was saved.</p>
                <div className="dz-actions dz-actions-col">
                  <button type="button" data-initial className="btn btn-primary dz-tap" onClick={() => downloadJson(definition.meta.name, JSON.stringify(definition, null, 2))}>Download my JSON</button>
                  <button type="button" className="btn btn-secondary dz-tap" disabled={conflictBusy} onClick={async () => { setConflictBusy(true); try { await editor.keepMine() } finally { setConflictBusy(false) } }}>Keep mine</button>
                  {confirmReload ? (
                    <p className="dz-confirm-line">Discard your edits?{' '}
                      <button type="button" className="btn btn-danger btn-sm dz-tap" onClick={async () => { setConfirmReload(false); await editor.reloadLatest(); history.reset(defRef.current as GameDefinition) }}>Yes, reload</button>{' '}
                      <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setConfirmReload(false)}>No</button></p>
                  ) : <button type="button" className="btn btn-secondary dz-tap" onClick={() => setConfirmReload(true)}>Reload latest</button>}
                </div>
              </Dialog>
            )}
            {setupOpen && (
              <TableSetupDialog gameName={definition.extends ? (base?.meta.name ?? definition.meta.name) : definition.meta.name} options={options} expansions={setupExpansions}
                lockedExpansions={definition.extends ? [id] : []}
                                busy={playing} error={playError} onStart={s => void play(s)} onCancel={() => setSetupOpen(false)} />
            )}
            {addOnAsk && (
              <Dialog title={`Make an add-on for ${definition.meta.name || 'this game'}`} onClose={() => setAddOnAsk(false)} initialFocusSelector="[data-initial]">
                {expansionError && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {expansionError}</p>}
                <div className="dz-actions">
                  <InfoButton label="About add-ons" text="A new game played together with this one. It can add to this game, replace parts of it or take parts out. This game is not changed." />
                  <button type="button" className="btn btn-secondary dz-tap" onClick={() => setAddOnAsk(false)}>Cancel</button>
                  <button type="button" data-initial className="btn btn-primary dz-tap" disabled={makingExpansion} aria-busy={makingExpansion} onClick={() => void makeExpansion().then(() => setAddOnAsk(false))}>
                    {makingExpansion ? 'Making the add-on\u2026' : 'Make the add-on'}
                  </button>
                </div>
              </Dialog>
            )}
            {leaveTarget && (
              <Dialog title="Leave without saving?" onClose={() => setLeaveTarget(null)} initialFocusSelector="[data-initial]">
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

