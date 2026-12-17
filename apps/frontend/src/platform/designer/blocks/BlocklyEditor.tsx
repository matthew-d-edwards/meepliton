import { useEffect, useId, useMemo, useRef, useState } from 'react'
import * as Blockly from 'blockly/core'
import * as En from 'blockly/msg/en'
import type { Catalog, Expr, GameDefinition, Stmt } from '../../../engine/types'
import type { SlotKind, Signatures, WorkspaceState } from './blocklyAst'
import {
  astToWorkspaceState, collectIds, findProblems, inferMissingSignatures, signaturesFromCatalog, workspaceStateToAst,
} from './blocklyAst'
import { registerBlocks, styleForCategory } from './blockDefs'
import { buildTheme, gridColour } from './theme'
import { buildToolbox } from './toolbox'
import type { ToolboxDefinition } from './toolbox'
import 'blockly/core'
import './blockly-theme.css'

Blockly.setLocale(En as unknown as { [key: string]: string })

export interface BlocklyEditorProps {
  kind: SlotKind
  /** AST to load when the editor opens (never source text — parse it first). */
  initial: Expr | Stmt[] | undefined
  catalog: Catalog
  definition: GameDefinition
  params: string[]
  allowRandom: boolean
  readOnly: boolean
  label: string
  onChange: (ast: Expr | Stmt[]) => void
  onSwitchToText: () => void
  onEscape: () => void
}

function categoryMap(catalog: Catalog): Record<string, string> {
  const m: Record<string, string> = {}
  for (const f of catalog.functions) m[f.name] = styleForCategory(f.category)
  return m
}

interface SearchEntry { key: string; name: string; group: string; doc: string; state: Blockly.serialization.blocks.State }

/** Everything in the toolbox that is a named function, command or name, so it can be found by typing. */
function searchEntries(toolbox: ToolboxDefinition, catalog: Catalog): SearchEntry[] {
  const out: SearchEntry[] = []
  const seen = new Set<string>()
  for (const cat of toolbox.contents) {
    for (const item of cat.contents) {
      if (item.kind !== 'block') continue
      let name = ''
      let doc = ''
      if (item.type.startsWith('fn_')) { name = item.type.slice(3); doc = catalog.functions.find(f => f.name === name)?.doc ?? '' }
      else if (item.type.startsWith('cmd_')) { name = item.type.slice(4); doc = catalog.commands.find(c => c.name === name)?.doc ?? '' }
      else if (item.type === 'ref') name = String(item.fields?.NAME ?? '')
      else continue
      if (!name) continue
      const key = `${cat.name}|${item.type}|${name}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ key, name, group: cat.name, doc, state: item as unknown as Blockly.serialization.blocks.State })
    }
  }
  return out
}

export default function BlocklyEditor(props: BlocklyEditorProps) {
  const { kind, catalog, definition, params, allowRandom, readOnly, label } = props
  const hostRef = useRef<HTMLDivElement>(null)
  const hostId = useId()
  const wsRef = useRef<Blockly.WorkspaceSvg | null>(null)
  const sigsRef = useRef<Signatures | null>(null)
  const onChangeRef = useRef(props.onChange)
  onChangeRef.current = props.onChange
  const [problems, setProblems] = useState<string[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [added, setAdded] = useState('')

  const userFns = useMemo(
    () => (definition.functions ?? []).filter(f => f.id).map(f => ({ id: f.id, params: f.params })),
    [definition.functions],
  )
  const userProcs = useMemo(
    () => (definition.procedures ?? []).filter(f => f.id).map(f => ({ id: f.id, params: f.params })),
    [definition.procedures],
  )
  const toolbox = useMemo(
    () => buildToolbox(catalog, definition, kind, { params, allowRandom }),
    [catalog, definition, kind, params, allowRandom],
  )
  const toolboxRef = useRef(toolbox)
  toolboxRef.current = toolbox
  const toolboxKey = JSON.stringify(toolbox)

  // Create the workspace once per mount; dispose on unmount.
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const sigs = inferMissingSignatures(props.initial, kind, signaturesFromCatalog(catalog, userFns, userProcs))
    sigsRef.current = sigs
    registerBlocks(sigs, categoryMap(catalog))
    const keepIds = collectIds(props.initial)

    const ws = Blockly.inject(host, {
      toolbox: toolboxRef.current as unknown as Blockly.utils.toolbox.ToolboxDefinition,
      theme: buildTheme(),
      readOnly,
      renderer: 'zelos',
      sounds: false,
      media: '/blockly-media/',
      trashcan: !readOnly,
      move: { scrollbars: true, drag: true, wheel: true },
      zoom: { controls: true, wheel: false, startScale: 0.9, maxScale: 2, minScale: 0.4, scaleSpeed: 1.2 },
      grid: { spacing: 24, length: 2, colour: gridColour(), snap: true },
    })
    wsRef.current = ws

    try {
      const state = astToWorkspaceState(props.initial, kind, sigs)
      Blockly.serialization.workspaces.load(state, ws)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load these blocks.')
    }

    let last = JSON.stringify(workspaceStateToAst(
      Blockly.serialization.workspaces.save(ws) as unknown as WorkspaceState, kind, sigs, { keepIds }))
    let pending = false
    const listener = (e: Blockly.Events.Abstract): void => {
      if (e.isUiEvent || readOnly || pending) return
      pending = true
      queueMicrotask(() => {
        pending = false
        if (ws.isDragging()) return
        const state = Blockly.serialization.workspaces.save(ws) as unknown as WorkspaceState
        setProblems(findProblems(state, kind, sigs))
        const ast = workspaceStateToAst(state, kind, sigs, { keepIds })
        const text = JSON.stringify(ast)
        if (text !== last) { last = text; onChangeRef.current(ast) }
      })
    }
    ws.addChangeListener(listener)
    setProblems(findProblems(Blockly.serialization.workspaces.save(ws) as unknown as WorkspaceState, kind, sigs))

    const resize = new ResizeObserver(() => Blockly.svgResize(ws))
    resize.observe(host)
    const themeWatch = new MutationObserver(() => {
      ws.setTheme(buildTheme())
    })
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

    return () => {
      themeWatch.disconnect()
      resize.disconnect()
      ws.removeChangeListener(listener)
      ws.dispose()
      wsRef.current = null
    }
    // The workspace is created once per mount; context changes only refresh the toolbox below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const ws = wsRef.current
    if (!ws || readOnly) return
    ws.updateToolbox(toolboxRef.current as unknown as Blockly.utils.toolbox.ToolboxDefinition)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolboxKey])

  const entries = useMemo(() => searchEntries(toolbox, catalog), [toolbox, catalog])
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = terms.length === 0 ? [] : entries.filter(en => terms.every(t => `${en.name} ${en.doc} ${en.group}`.toLowerCase().includes(t)))

  function addBlock(en: SearchEntry): void {
    const ws = wsRef.current
    if (!ws) return
    const state = { ...en.state } as Blockly.serialization.blocks.State & { kind?: string }
    delete state.kind
    const b = Blockly.serialization.blocks.append(state, ws)
    const m = ws.getMetrics()
    const x = (m.viewLeft + 32) / ws.scale
    const y = (m.viewTop + 32) / ws.scale
    const at = b.getRelativeToSurfaceXY()
    b.moveBy(x - at.x, y - at.y)
    if ('select' in b && typeof (b as Blockly.BlockSvg).select === 'function') (b as Blockly.BlockSvg).select()
    setAdded(`Added the ${en.name} block to the workspace`)
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>): void {
    if (e.key === 'Escape' && !e.defaultPrevented) props.onEscape()
  }

  return (
    <div className="dz-blocks" onKeyDown={onKeyDown}>
      <p className="sr-only">
        The block editor has limited screen reader support. Use the Text option for an accessible editor.
      </p>
      <button type="button" className="dz-skip" onClick={props.onSwitchToText}>Switch to text editor</button>
      {!readOnly && (
        <div className="dz-block-search">
          <label className="dz-label" htmlFor={`${hostId}-q`}>Find a block ({entries.length} available)</label>
          <input id={`${hostId}-q`} type="search" value={query} placeholder="For example: holder, symbol, clock" autoComplete="off"
            aria-describedby={`${hostId}-c`} onChange={e => setQuery(e.target.value)} />
          <p id={`${hostId}-c`} className="dz-hint" role="status" aria-live="polite">
            {added || (terms.length === 0 ? '' : found.length === 0 ? 'Nothing matches.' : `${found.length} match${found.length === 1 ? '' : 'es'}${found.length > 8 ? ', showing the first 8' : ''}.`)}
          </p>
          {found.length > 0 && (
            <ul className="dz-insert-results" aria-label="Matching blocks">
              {found.slice(0, 8).map(en => (
                <li key={en.key}>
                  <button type="button" className="dz-insert-hit" onClick={() => addBlock(en)}>
                    <span className="dz-insert-name">Add {en.name}</span>
                    <span className="dz-insert-group">{en.group}</span>
                    {en.doc && <span className="dz-insert-doc">{en.doc}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div
        ref={hostRef}
        className="dz-blockly"
        role="application"
        aria-label={`Block editor for ${label}`}
      />
      {loadError && <p className="dz-slot-problem" role="alert">Error: {loadError}</p>}
      {problems.length > 0 && (
        <ul className="dz-slot-warnings" aria-label="Block warnings">
          {problems.map(p => <li key={p}>Warning: {p}</li>)}
        </ul>
      )}
    </div>
  )
}
