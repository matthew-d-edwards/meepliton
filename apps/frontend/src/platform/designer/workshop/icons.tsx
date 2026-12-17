import type { ThingKind } from './model'

const GLYPH: Record<ThingKind, string> = {
  game: '\u2756', piece: '\u25C6', place: '\u25A3', board: '\u25A6', space: '\u25A1', value: '#', stage: '\u25B6',
  action: '\u26A1', rule: '\u00A7', routine: '\u21BB', calc: '\u0192', option: '\u2630', prompt: '?',
}

/** A small shape for each kind, so kinds are told apart by shape and by word, never by colour alone. */
export function KindIcon({ kind }: { kind: ThingKind }) {
  return <span className={`dz-kind dz-kind-${kind}`} aria-hidden="true">{GLYPH[kind]}</span>
}
