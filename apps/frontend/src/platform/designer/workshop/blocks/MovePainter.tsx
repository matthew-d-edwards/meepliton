// The movement painter: click the squares a piece may go to, relative to itself. Grid boards show a 5x5 patch, hex boards the six neighbours.
import { KeyboardEvent, useState } from 'react'
import { HEX_DIRS, type BoardKind, type Cell, type Offset } from './mech/verbs'

interface Props {
  kind: BoardKind
  offs: Offset[]
  /** A yes/no value of the piece that has its own pattern, or '' for none. */
  flag: string
  flagOffs: Offset[]
  slide: boolean
  disabled: boolean
  onChange: (which: 'offs' | 'flagOffs', next: Offset[]) => void
}

const R = 2
const same = (a: Offset, b: Offset): boolean => (typeof a === 'string' || typeof b === 'string' ? a === b : a[0] === b[0] && a[1] === b[1])
const WORD: Record<string, string> = { nw: 'up left', ne: 'up right', w: 'left', e: 'right', sw: 'down left', se: 'down right' }

function cellName(dr: number, dc: number): string {
  const v = dr === 0 ? '' : `${Math.abs(dr)} ${dr < 0 ? 'up' : 'down'}`
  const h = dc === 0 ? '' : `${Math.abs(dc)} ${dc < 0 ? 'left' : 'right'}`
  return [v, h].filter(Boolean).join(', ')
}

export function MovePainter({ kind, offs, flag, flagOffs, slide, disabled, onChange }: Props) {
  const [which, setWhich] = useState<'offs' | 'flagOffs'>('offs')
  const active = flag !== '' && which === 'flagOffs' ? 'flagOffs' : 'offs'
  const list = active === 'offs' ? offs : flagOffs
  const toggle = (o: Offset): void => onChange(active, list.some(x => same(x, o)) ? list.filter(x => !same(x, o)) : [...list, o])

  const onKey = (e: KeyboardEvent<HTMLButtonElement>): void => {
    const d: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
    const step = d[e.key]
    if (!step) return
    e.preventDefault(); e.stopPropagation()
    const r = Number(e.currentTarget.dataset.r) + step[0]
    const c = Number(e.currentTarget.dataset.c) + step[1]
    e.currentTarget.closest('.dz-mp-board')?.querySelector<HTMLButtonElement>(`[data-r="${r}"][data-c="${c}"]`)?.focus()
  }

  const grid: JSX.Element[] = []
  if (kind === 'grid') {
    for (let r = -R; r <= R; r++) {
      for (let c = -R; c <= R; c++) {
        if (r === 0 && c === 0) { grid.push(<span key="me" className="dz-mp-me" aria-hidden="true">{'\u25CF'}</span>); continue }
        const on = list.some(x => same(x, [r, c] as Cell))
        grid.push(
          <button key={`${r},${c}`} type="button" className="dz-mp-cell" data-r={r} data-c={c} aria-pressed={on} disabled={disabled}
            aria-label={slide ? `Slides ${cellName(r, c)}` : cellName(r, c)} title={cellName(r, c)} onKeyDown={onKey} onClick={() => toggle([r, c])}>
            <span aria-hidden="true">{on ? (slide ? '\u2192' : '\u25A0') : ''}</span>
          </button>,
        )
      }
    }
  }
  return (
    <div className="dz-mp" role="group" aria-label="Where it can go">
      {flag !== '' && (
        <div className="dz-mp-tabs" role="group" aria-label="Pattern">
          <button type="button" className="dz-mp-tab" aria-pressed={active === 'offs'} onClick={() => setWhich('offs')}>Normal</button>
          <button type="button" className="dz-mp-tab" aria-pressed={active === 'flagOffs'} onClick={() => setWhich('flagOffs')}>When {flag}</button>
        </div>
      )}
      {kind === 'grid' ? (
        <div className="dz-mp-board" data-kind="grid" style={{ gridTemplateColumns: `repeat(${2 * R + 1}, var(--dz-mp-size))` }}>{grid}</div>
      ) : (
        <div className="dz-mp-board dz-mp-hex" data-kind="hex">
          {[['nw', 'ne'], ['w', '', 'e'], ['sw', 'se']].map((row, i) => (
            <div key={i} className="dz-mp-hexrow">
              {row.map((k, j) => k === ''
                ? <span key={j} className="dz-mp-me" aria-hidden="true">{'\u25CF'}</span>
                : (
                  <button key={k} type="button" className="dz-mp-cell" aria-pressed={list.includes(k)} disabled={disabled} aria-label={WORD[k]} title={WORD[k]} onClick={() => toggle(k)}>
                    <span aria-hidden="true">{list.includes(k) ? '\u25A0' : ''}</span>
                  </button>
                ))}
            </div>
          ))}
        </div>
      )}
      <span className="dz-mp-fwd" aria-hidden="true" title="Forward for the first seat">{'\u2191'}</span>
    </div>
  )
}

export { HEX_DIRS }
