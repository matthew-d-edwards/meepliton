import type { DefinitionSummary } from '../../engine/types'

/** Short text badges for a game: visibility, example and "Shared with you". */
export function gameBadges(d: DefinitionSummary): string[] {
  const out: string[] = []
  if (d.isExample) out.push('Example')
  else out.push(d.visibility === 'public' ? 'Public' : 'Private')
  if (d.myRole === 'editor' || d.myRole === 'tester') out.push('Shared with you')
  return out
}

export function ownerLabel(d: DefinitionSummary): string | null {
  return d.myRole !== 'owner' && !d.isExample && d.ownerName ? `by ${d.ownerName}` : null
}
