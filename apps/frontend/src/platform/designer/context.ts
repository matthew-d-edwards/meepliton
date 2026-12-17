import { createContext, useContext } from 'react'
import type { Catalog, Diagnostic, GameDefinition } from '../../engine/types'

export interface FocusRequest { path: string; nonce: number }

export interface DesignerCtx {
  definitionId: string
  catalog: Catalog | null
  definition: GameDefinition
  readOnly: boolean
  diagnostics: Diagnostic[]
  /** Path of the one rule slot that is currently expanded (per tab). */
  expanded: string | null
  setExpanded: (path: string | null) => void
  focusRequest: FocusRequest | null
}

export const DesignerContext = createContext<DesignerCtx | null>(null)

export function useDesigner(): DesignerCtx {
  const ctx = useContext(DesignerContext)
  if (!ctx) throw new Error('useDesigner must be used inside the editor')
  return ctx
}

export function pathMatches(diagPath: string, fieldPath: string): boolean {
  return diagPath === fieldPath || diagPath.startsWith(`${fieldPath}.`) || diagPath.startsWith(`${fieldPath}[`)
}

export function useFieldDiagnostics(path: string): Diagnostic[] {
  const { diagnostics } = useDesigner()
  return diagnostics.filter(d => pathMatches(d.path, path))
}

export function fieldId(path: string): string {
  return `dz-f-${path.replace(/[^A-Za-z0-9]+/g, '-').replace(/-$/, '')}`
}

export type TabId = 'basics' | 'pieces' | 'rules' | 'look' | 'test' | 'sharing' | 'json'

export function tabForPath(path: string): TabId {
  const root = path.split(/[.[]/)[0]
  switch (root) {
    case 'meta': return 'basics'
    case 'components':
    case 'boards':
    case 'zones':
    case 'vars': return 'pieces'
    case 'functions':
    case 'procedures':
    case 'rules':
    case 'result':
    case 'setup':
    case 'phases':
    case 'actions': return 'rules'
    case 'view':
    case 'style':
    case 'assets': return 'look'
    default: return 'basics'
  }
}
