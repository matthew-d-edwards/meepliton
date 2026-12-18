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
  /** With `slide`: the most squares it goes along a painted direction, or 0 for as far as it can. */
  range: number
  disabled: boolean
  onChange: (which: 'offs' | 'flagOffs', next: Offset[]) => void
  onRange: (next: { mode: 'step' | 'slide'; range: number }) => void
}

const MAX_RANGE = 12

/** How far it goes: one square of the pattern, up to some number along each direction, or as far as it can. */
function RangeRow({ slide, range, disabled, onRange }: Pick<Props, 'slide' | 'range' | 'disabled' | 'onRange'>) {
  const upTo = slide && range >= 2
  const set = (n: number): void => onRange({ mode: 'slide', range: Math.max(2, Math.min(MAX_RANGE, n)) })
  return (
    <div className="dz-mp-range" role="group" aria-label="Range">
      <button type="button" className="dz-mp-tab" aria-pressed={!slide} disabled={disabled} onClick={() => onRange({ mode: 'step', range: 0 })} aria-label="1 square">1</button>
      <span className="dz-mp-upto" data-on={upTo || undefined}>
        <button type="button" className="dz-mp-tab" aria-pressed={upTo} disabled={disabled} onClick={() => { if (!upTo) set(2) }}>Up to{upTo ? ` ${range}` : ''}</button>
        {upTo && (
          <>
            <button type="button" className="dz-mp-step" disabled={disabled || range <= 2} aria-label="Fewer squares" onClick={() => set(range - 1)}>{'\u2212'}</button>
            <button type="button" className="dz-mp-step" disabled={disabled || range >= MAX_RANGE} aria-label="More squares" onClick={() => set(range + 1)}>+</button>
          </>
        )}
      </span>
      <button type="button" className="dz-mp-tab" aria-pressed={slide && range === 0} disabled={disabled} onClick={() => onRange({ mode: 'slide', range: 0 })} aria-label="Any distance">Any</button>
    </div>
  )
}

const R = 2
const same = (a: Offset, b: Offset): boolean => (typeof a === 'string' || typeof b === 'string' ? a === b : a[0] === b[0] && a[1] === b[1])
const WORD: Record<string, string> = { nw: 'up left', ne: 'up right', w: 'left', e: 'right', sw: 'down left', se: 'down right' }

function cellName(dr: number, dc: number): string {
  const v = dr === 0 ? '' : `${Math.abs(dr)} ${dr < 0 ? 'up' : 'down'}`
  const h = dc === 0 ? '' : `${Math.abs(dc)} ${dc < 0 ? 'left' : 'right'}`
  return [v, h].filter(Boolean).join(', ')
}

export function MovePainter({ kind, offs, flag, flagOffs, slide, range, disabled, onChange, onRange }: Props) {
  const [which, setWhich] = useState<'offs' | 'flagOffs'>('offs')
  const active = flag !== '' && which === 'flagOffs' ? 'flagOffs' : 'offs'
  const list = active === 'offs' ? offs : flagOffs
  const toggle = (o: Offset): void => onChange(active, list.some(x => same(x, o)) ? list.filter(x => !same(x, o)) : [...list, o])

  // One tab stop for the grid: the square last focused (the one straight ahead to begin with).
  const [stop, setStop] = useState<string>('-1,0')
  const hexKey = (e: KeyboardEvent<HTMLButtonElement>): void => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'Home' ? -99 : e.key === 'End' ? 99 : 0
    if (step === 0) return
    const all = Array.from(e.currentTarget.closest('.dz-mp-board')?.querySelectorAll<HTMLButtonElement>('button.dz-mp-cell') ?? [])
    const at = all.indexOf(e.currentTarget)
    const to = step === -99 ? 0 : step === 99 ? all.length - 1 : Math.max(0, Math.min(all.length - 1, at + step))
    e.preventDefault(); e.stopPropagation()
    all[to]?.focus()
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>): void => {
    const d: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
    const step = d[e.key]
    if (!step) return
    e.preventDefault(); e.stopPropagation()
    let r = Number(e.currentTarget.dataset.r) + step[0]
    let c = Number(e.currentTarget.dataset.c) + step[1]
    // The piece's own square is not a button: step over it.
    if (r === 0 && c === 0) { r += step[0]; c += step[1] }
    e.currentTarget.closest('.dz-mp-board')?.querySelector<HTMLButtonElement>(`[data-r="${r}"][data-c="${c}"]`)?.focus()
  }

  const grid: JSX.Element[] = []
  if (kind === 'grid') {
    for (let r = -R; r <= R; r++) {
      for (let c = -R; c <= R; c++) {
        if (r === 0 && c === 0) { grid.push(<span key="me" className="dz-mp-me" aria-hidden="true">{'\u25CF'}</span>); continue }
        const on = list.some(x => same(x, [r, c] as Cell))
        grid.push(
          <button key={`${r},${c}`} type="button" className="dz-mp-cell" data-r={r} data-c={c} aria-pressed={on} disabled={disabled} tabIndex={stop === `${r},${c}` ? 0 : -1} onFocus={() => setStop(`${r},${c}`)}
            aria-label={slide ? `Slides ${cellName(r, c)}` : cellName(r, c)} title={cellName(r, c)} onKeyDown={onKey} onClick={() => toggle([r, c])}>
            <span aria-hidden="true">{on ? (slide ? '\u2192' : '\u25A0') : ''}</span>
          </button>,
        )
      }
    }
  }
  return (
    <div className="dz-mp" role="group" aria-label="Where it can go. Up is forward for the first seat.">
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
                  <button key={k} type="button" className="dz-mp-cell" aria-pressed={list.includes(k)} disabled={disabled} tabIndex={(HEX_DIRS.includes(stop) ? stop : 'nw') === k ? 0 : -1} onFocus={() => setStop(k)} onKeyDown={hexKey} aria-label={WORD[k]} title={WORD[k]} onClick={() => toggle(k)}>
                    <span aria-hidden="true">{list.includes(k) ? '\u25A0' : ''}</span>
                  </button>
                ))}
            </div>
          ))}
        </div>
      )}
      <RangeRow slide={slide} range={range} disabled={disabled} onRange={onRange} />
      <span className="dz-mp-fwd" aria-hidden="true" title="Forward for the first seat">{'\u2191'}</span>
    </div>
  )
}

export { HEX_DIRS }
