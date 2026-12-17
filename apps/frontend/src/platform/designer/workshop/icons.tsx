import type { ThingKind } from './model'

const GLYPH: Record<ThingKind, string> = {
  game: '\u2756', piece: '\u25C6', place: '\u25A3', board: '\u25A6', space: '\u25A1', value: '#', stage: '\u25B6',
  action: '\u26A1', rule: '\u00A7', routine: '\u21BB', calc: '\u0192', option: '\u2630', prompt: '?',
}

/** A small shape for each kind, so kinds are told apart by shape and by word, never by colour alone. */
export function KindIcon({ kind }: { kind: ThingKind }) {
  return <span className={`dz-kind dz-kind-${kind}`} aria-hidden="true">{GLYPH[kind]}</span>
}

// ── Bar and rail icons: small outline shapes that take the text colour. Always decorative (the button carries the name). ──
export type BarIconName = 'back' | 'undo' | 'redo' | 'more' | 'close' | 'details'
export type SectionIconName = 'start' | 'board' | 'rules' | 'look' | 'try' | 'share'

const PATHS: Record<BarIconName | SectionIconName, string> = {
  back: 'M15 5l-7 7 7 7',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  close: 'M6 6l12 12M18 6L6 18',
  details: 'M4 5h16v14H4zM15 5v14',
  start: 'M5 21V4M5 4h11l-2 4 2 4H5',
  board: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
  rules: 'M4 6h16M4 12h16M4 18h10',
  look: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-.5-1.6-.5-2.5S14.5 15 16 15h2a3 3 0 0 0 3-3 9 9 0 0 0-9-9zM7.5 11h.01M10 7.5h.01M15 7.5h.01',
  try: 'M7 4l13 8-13 8z',
  share: 'M12 3v12M7 8l5-5 5 5M5 15v5h14v-5',
}

export function Icon({ name }: { name: BarIconName | SectionIconName }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3.5 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  )
}
