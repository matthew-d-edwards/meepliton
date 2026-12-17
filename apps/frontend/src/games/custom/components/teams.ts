export interface TeamMark { name: string; glyph: string }

/** Team 0 is "Team A" (circle), team 1 is "Team B" (square): shape and letter, never colour alone. */
export function teamMark(team: number | null): TeamMark | null {
  if (team === 0) return { name: 'Team A', glyph: '\u25CF' }
  if (team === 1) return { name: 'Team B', glyph: '\u25A0' }
  return null
}
