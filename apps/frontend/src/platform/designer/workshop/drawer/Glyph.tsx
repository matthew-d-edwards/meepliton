const PATHS = {
  copy: 'M9 9h10v10H9zM5 15V5h10',
  trash: 'M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  pencil: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3',
} as const

/** A small outline icon for a button that also says its name or has a tooltip. */
export function Glyph({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  )
}
