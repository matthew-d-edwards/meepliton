import { createContext, useContext } from 'react'
import type { Catalog, Diagnostic, GameDefinition, OptionDef, OptionValue } from '../../engine/types'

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
  /** The base game of an expansion (section 16.3); null for an ordinary game or while loading. */
  base: GameDefinition | null
  /** Why the base is missing: set when this is an expansion whose base could not be opened. */
  baseProblem: string | null
  /** Declared options, including the base game's when this is an expansion. */
  options: OptionDef[]
  /** The option values the "Preview as" switcher is showing. */
  previewValues: Record<string, OptionValue>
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
