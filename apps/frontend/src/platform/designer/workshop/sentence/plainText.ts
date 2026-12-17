// Words in a rule slot. The engine wants a text expression (a quoted string, maybe with parts joined on); a designer wants to type
// the words. These two helpers move between them, and say "this is more than plain words" when it is.
import type { Expr } from '../../../../engine/types'

/** Plain words as a text expression: `Are you sure?` becomes `"Are you sure?"`. */
export function textExpr(words: string): string {
  return `"${words.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

/** The plain words of a text expression, or null when it is anything more (a sum of parts, a calculation, an unusual escape). */
export function plainWords(e: Expr | undefined): string | null {
  if (typeof e === 'object' && e !== null && !Array.isArray(e) && e.op === 'lit') return e.value
  if (typeof e !== 'string') return null
  const m = /^"((?:[^"\\]|\\.)*)"$/.exec(e)
  if (!m) return null
  const words = m[1].replace(/\\(["\\])/g, '$1')
  return textExpr(words) === e ? words : null
}
