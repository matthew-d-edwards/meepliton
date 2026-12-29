// Studio: the objects of a game on the left, the selected one in the middle, Try it on the right (tabs on a narrow screen).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { GameDefinition } from '../../../engine/types'
import { useDefinitionEditor } from '../useDefinitionEditor'
import { editKey, useHistory } from '../useHistory'
import { places } from './model/boards'
import { unfinished, type Line } from './model/lines'
import { atFor, needs } from './model/reach'
import { same } from './model/ast'
import { opened } from './model/adopt'
import { allRefs, keyOf, objects, remove, ruleset, rulesetName, studioOf, withStudio, type Def, type ObjRef, type RulesetRef, type Target } from './model/objects'
import { Announce, FIELD, focusRemoved, focusSoon } from './focus'
import { ObjectList } from './ObjectList'
import { ObjectPanel, shownLines, withDrafts, type Drafts } from './ObjectPanel'
import { TryIt } from './TryIt'
import { MoveOn } from './Looks'
import { Namer } from './Pick'
import './studio.css'

type Tab = 'objects' | 'edit' | 'try'
const TABS: [Tab, string][] = [['objects', 'Objects'], ['edit', 'Edit'], ['try', 'Try it']]

export default function StudioPage() {
  const { id = '' } = useParams()
  return <Studio key={id} id={id} />
}

function Studio({ id }: { id: string }) {
  const editor = useDefinitionEditor(id)
  const history = useHistory(editor.definition, `studio:${id}`)
  // What is in view and which blocks have been closed come back after a reload. A block is open until its own header
  // closes it: nothing else does.
  const [at] = useState(() => JSON.parse(localStorage.getItem(`studio:${id}:at`) ?? '{}') as { selected?: ObjRef; shut?: RulesetRef[]; players?: number })
  const [selected, setSelected] = useState<ObjRef>(at.selected ?? { on: 'game' })
  const [shut, setShut] = useState(at.shut ?? [])
  const setOpen = useCallback((at: RulesetRef, open: boolean) => setShut(was => (open ? was.filter(x => x !== at) : [...was, at])), [])
  const [players, setPlayers] = useState(at.players)
  useEffect(() => localStorage.setItem(`studio:${id}:at`, JSON.stringify({ selected, shut, players })), [id, selected, shut, players])
  const [tab, setTab] = useState<Tab>('edit')
  // The thing just made, whose page opens with its name to be typed.
  const [naming, setNaming] = useState<{ key: string }>()
  // `undo`: the note says what was just deleted, and takes it back.
  const [note, setNote] = useState<{ words: string; undo?: boolean; line?: { at: RulesetRef; i: number } } | string | null>(null)
  const kept = `studio:${id}:deleted` // the last thing deleted: it can be taken back after a reload, until the next change
  // What is being written now. Lines still to finish are also saved in the game's notes, and come from there on opening.
  const [drafts, setDrafts] = useState<Drafts>({})
  const [tryShut, setTryShut] = useState(false)
  // The Table view: the table fills the page and is arranged, not played.
  const [arranging, setArranging] = useState(false)
  // The one live region. What is said together is said as one line.
  const [said, setSaid] = useState('')
  const waiting = useRef<string[]>([])
  const announce = useCallback((words: string) => {
    if (!waiting.current.length) setTimeout(() => {
      const line = waiting.current.splice(0).join('. ')
      // The same words again are still news: a no-break space makes the text differ.
      setSaid(was => (was === line ? `${line}\u00a0` : line))
    }, 50)
    waiting.current.push(words)
  }, [])
  // A warning mark that appears on the object in view is said once.
  const panel = useRef<HTMLElement>(null)
  const marked = useRef({ at: '', marks: [] as string[] })
  useEffect(() => {
    const at = keyOf(selected)
    const marks = [...(panel.current?.querySelectorAll('.st-mark') ?? [])].map(m => m.textContent!.trim())
    if (marked.current.at === at) {
      const old = [...marked.current.marks]
      const fresh = marks.filter(m => { const i = old.indexOf(m); if (i >= 0) old.splice(i, 1); return i < 0 })
      if (fresh.length) announce([...new Set(fresh)].join('. '))
    }
    marked.current = { at, marks }
  })
  // The studio model and the engine's type describe the same JSON; the model is stricter about `builder`.
  const stored = editor.definition as unknown as Def | null
  const read = useMemo(() => (stored ? opened(stored) : null), [stored])
  const def = read ?? stored
  const { setDefinition, replaceDefinition, save, readOnly, dirty } = editor
  const allDrafts = useMemo<Drafts>(() => ({ ...(def ? studioOf(def).drafts : {}), ...drafts }), [def, drafts])
  const { push, undo, redo } = history
  // The game as it is this moment, for a change that was waiting on something (an upload, a question to the server).
  const latest = useRef(def)
  latest.current = def
  const was = useRef(editor.definition)
  was.current = editor.definition
  const commit = useCallback((label: string, next: Def | ((latest: Def) => Def), coalesce?: boolean) => {
    if (readOnly || !was.current) return
    let changed = typeof next === 'function' ? next(latest.current!) : next
    // A ruleset that is gone takes its unfinished lines with it: a new one may get its id.
    const live = new Set<string>(allRefs(changed))
    const gone = Object.keys(studioOf(changed).drafts ?? {}).filter(at => !live.has(at))
    if (gone.length) changed = withStudio(changed, { drafts: Object.fromEntries(Object.entries(studioOf(changed).drafts!).filter(([at]) => live.has(at))) as Drafts })
    setDrafts(d => (Object.keys(d).every(at => live.has(at)) ? d : Object.fromEntries(Object.entries(d).filter(([at]) => live.has(at)))))
    // Stamped, so it opens again however little it holds.
    const after = withStudio(changed, {}) as unknown as GameDefinition
    push(label, after, coalesce ? editKey(label, was.current, after) : undefined)
    latest.current = changed
    was.current = after
    setDefinition(() => after)
    setNote(null)
    localStorage.removeItem(kept)
  }, [readOnly, push, setDefinition, kept])

  const step = useCallback((back: boolean) => {
    const entry = back ? undo() : redo()
    // Back to what was saved with that moment of the game, unfinished lines and all.
    if (entry) { replaceDefinition(entry.def); setDrafts({}); setNote(null); localStorage.removeItem(kept) }
  }, [undo, redo, replaceDefinition, kept])
  useEffect(() => {
    const was = JSON.parse(localStorage.getItem(kept) ?? 'null') as { words: string; after: Def } | null
    if (was && same(was.after, latest.current)) setNote({ words: was.words, undo: true })
  }, [!def, kept])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const key = e.key.toLowerCase()
      // Everything is saved as it is made: Ctrl+S only saves at once.
      if (key === 's') { e.preventDefault(); if (!readOnly) void save() }
      else if ((key === 'z' || key === 'y') && !(e.target as HTMLElement).matches('input:not([type=checkbox]):not([type=radio]), select, textarea')) { e.preventDefault(); step(key === 'z' && !e.shiftKey) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [readOnly, save, step])

  // What is on screen is saved at once (one save on its way, one waiting behind it). A save that failed or met another's waits for the next change or a press.
  const { saveState } = editor
  useEffect(() => {
    if (!dirty || readOnly || saveState === 'saving' || saveState === 'failed' || saveState === 'conflict') return
    void save()
  }, [dirty, readOnly, saveState, editor.definition, save])
  // Leaving for another page of the app saves what was still waiting.
  const leaving = useRef(() => {})
  leaving.current = () => { if (dirty && !readOnly && saveState !== 'conflict') void save() }
  useEffect(() => () => leaving.current(), [])

  useEffect(() => {
    if (!dirty) return undefined
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  if (editor.loadState !== 'ready' || !def)
    return <p className="dz-loading" role="status">{editor.loadState === 'loading' || editor.loadState === 'ready' ? 'Loading…' : (editor.loadError ?? 'Could not load this game.')}</p>

  if (!read)
    return <p className="dz-loading" role="status">This game was not made in Studio. <Link to="/designer" className="st-link">← Games</Link></p>

  const show = (object: ObjRef, at?: RulesetRef, move = true) => {
    setSelected(object); setTab('edit'); setNaming(undefined)
    // What was deleted can be taken back until the next change, wherever the designer goes.
    setNote(n => (typeof n !== 'string' && n?.undo ? n : null))
    if (at) setOpen(at, true)
    if (move) focusSoon(() => (at ? document.querySelector(`[data-ref="${at}"]`)?.querySelector(FIELD) : document.querySelector('.st-head .st-title')))
  }
  const exists = !('id' in selected) || (selected.on === 'piece' ? def.components : selected.on === 'stage' ? def.phases : places(def)).some(x => x.id === selected.id)
  const object: ObjRef = exists ? selected : { on: 'game' }
  // The lines still to finish: where each ruleset's first is, its number there and what it needs.
  const halves = allRefs(def).flatMap(at => {
    const lines = allDrafts[at] ? shownLines(def, at, allDrafts[at]) : []
    const i = lines.findIndex(unfinished)
    return i < 0 ? [] : [{ at, i, words: `${rulesetName(def, at)}, line ${i + 1}: needs ${needs(def, lines[i]!, atFor(def, at))}` }]
  }), half = halves[0]
  /** Opens the object and the ruleset, with focus on the line's first empty slot. A "to a space" line is inside its method. */
  const toLine = ({ at, i }: { at: RulesetRef; i: number }) => {
    const [kind, method, ask] = at.split('.')
    const where = kind === 'where'
    const block = where ? `actions.${method}` : at
    show(ruleset(def, at).owner, block, false)
    focusSoon(() => {
      const box = document.querySelector(`[data-ref="${ask ? `ask.${method}.${ask}` : block}"]`)
      const line = box?.querySelectorAll(where ? '.st-where' : '.st-ruleset > ol > li')[where ? 0 : i]
      const empty = [...(line?.querySelectorAll('select:not([data-add])') ?? [])].find(s => (s as HTMLSelectElement).value === '-1')
      return empty ?? line?.querySelector(FIELD) ?? box?.querySelector(FIELD)
    })
  }
  const onUsed = (uses: string[], line?: { at: RulesetRef; i: number }) => setNote({ words: `Still used by: ${uses.join(', ')}`, line })
  const onRemove = (target: Target) => {
    const drafted = remove(withDrafts(def, allDrafts), { target })
    const result = 'uses' in drafted ? drafted : remove(def, { target })
    if ('uses' in result) return onUsed(result.uses)
    const name = target.on === 'ruleset' ? rulesetName(def, target.ref) : objects(def).find(o => keyOf(o.ref) === keyOf(target as ObjRef))?.name
    commit('Delete', result.def)
    const words = `Deleted ${name ?? ''}`.trim()
    localStorage.setItem(kept, JSON.stringify({ words, before: def, after: latest.current }))
    setNote({ words, undo: true })
  }

  return (
    <Announce.Provider value={announce}>
    <MoveOn.Provider value={editor.moveOn}>
    <div className="st-page" data-tab={arranging ? 'try' : tab} data-try={tryShut && !arranging ? 'shut' : undefined} data-table={arranging ? '' : undefined} onClickCapture={e => focusRemoved(e.target)}>
      <p className="sr-only" role="status">{said}</p>
      <header className="st-bar">
        <Link to="/designer" className="st-link">← Games</Link>
        <Namer className="st-game" label="Game name" initial={def.meta.name} disabled={readOnly} title="Rename" aria-label={`Rename ${def.meta.name}`} onName={name => commit('Rename', { ...def, meta: { ...def.meta, name } })}>{def.meta.name || '(no name)'}</Namer>
        <span className="st-type" role="status">{readOnly ? 'View only' : saveState === 'failed' || saveState === 'conflict' ? editor.saveMessage : dirty || saveState === 'saving' ? 'Saving…' : half ? '' : 'Saved'}</span>
        {half && <button type="button" className="st-link" onClick={() => toLine(half)}>{half.words}</button>}
 {saveState === 'failed' && <button type="button" className="st-quiet" onClick={() => void save()}>Save again</button>}
        {saveState === 'conflict' && <button type="button" className="st-quiet" onClick={() => void editor.reloadLatest()}>Reload</button>}
        <button type="button" className="st-quiet st-end" disabled={readOnly || !history.canUndo} onClick={() => step(true)}>Undo</button>
        <button type="button" className="st-quiet" disabled={readOnly || !history.canRedo} onClick={() => step(false)}>Redo</button>
        <button type="button" className="st-quiet" aria-pressed={arranging} disabled={readOnly} onClick={() => setArranging(a => !a)}>Table</button>
        <button type="button" className="st-quiet st-try-toggle" aria-expanded={!tryShut} onClick={() => setTryShut(s => !s)}>{tryShut ? 'Show' : 'Hide'} Try it</button>
      </header>
      <div className="st-tabs" role="group" aria-label="Show">
        {TABS.map(([key, words]) => <button type="button" key={key} aria-pressed={!arranging && tab === key} onClick={() => { setTab(key); setArranging(false) }}>{words}</button>)}
      </div>
      {note && (
        <p className="st-msg" role="alert">
          <strong>{typeof note === 'string' ? note : note.words}</strong>{' '}
          {typeof note !== 'string' && note.line && <button type="button" className="st-link" onClick={() => toLine(note.line!)}>Show</button>}
          {typeof note !== 'string' && note.undo && <button type="button" className="st-quiet" onClick={() => (history.canUndo ? step(true) : commit('Undo delete', (JSON.parse(localStorage.getItem(kept)!) as { before: Def }).before))}>Undo</button>}
          <button type="button" className="st-quiet" onClick={() => { setNote(null); localStorage.removeItem(kept) }}>OK</button>
        </p>
      )}
      <div className="st-areas">
        <div className="st-area st-area-objects">
          <ObjectList def={def} selected={object} readOnly={readOnly} commit={commit} onSelect={(o, fresh) => { show(o, undefined, !fresh && !!window.matchMedia?.('(max-width: 999px)').matches); if (fresh) setNaming({ key: keyOf(o) }) }} />
        </div>
        <main ref={panel} className="st-area st-area-edit" aria-label="Selected object">
          <fieldset className="st-lock" disabled={readOnly}>
            <ObjectPanel key={keyOf(object)} def={def} gameId={id} object={object} shut={shut} setOpen={setOpen} commit={commit} onRemove={onRemove}
              drafts={allDrafts} setDraft={(at: string, lines: Line[]) => setDrafts(d => ({ ...d, [at]: lines }))} onUsed={onUsed} onShow={show} onNote={setNote} naming={naming?.key === keyOf(object) ? naming : undefined} />
          </fieldset>
        </main>
        <aside className="st-area st-area-try" aria-label="Try it">
          <h2 className="st-try-title">{arranging ? 'Table' : 'Try it'}</h2>
          <TryIt def={def} keep={`studio:${id}:try`} onShow={show} unfinished={halves.map(h => ({ severity: 'warning', words: h.words, at: null, go: () => toLine(h) }))} picked={players} onPick={setPlayers} arrange={arranging ? (label, next) => commit(label, next, true) : undefined} />
        </aside>
      </div>
    </div>
    </MoveOn.Provider>
    </Announce.Provider>
  )
}
