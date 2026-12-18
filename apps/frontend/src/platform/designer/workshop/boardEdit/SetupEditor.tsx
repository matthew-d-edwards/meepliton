import { useEffect, useMemo, useRef, useState } from 'react'
import type { BoardDef, GameDefinition } from '../../../../engine/types'
import type { Cmd } from '../commands'
import type { PreviewState } from '../usePreview'
import { seatOf } from '../blocks/mech/place'
import { BoardEditLayer, CellToken } from './BoardEditLayer'
import { ERASE_BRUSH, DEFAULT_BRUSHES, Brush, resolveSpaces } from './tools'
import { OFF, Pattern, Tray } from './Tray'
import { defaultOwner, needsSteps, placeOn, setupSteps, startIn, takeOff, tokensOn } from './placing'

interface Props {
  def: GameDefinition
  board: BoardDef | undefined
  boards: BoardDef[]
  setBoardId: (id: string) => void
  readOnly: boolean
  commit: (label: string, cmd: Cmd) => boolean
  preview: PreviewState
  seat: number
  say: (msg: string) => void
}

const initial = (id: string): string => (id.trim().charAt(0) || '?').toUpperCase()
const NO_BRUSH: Brush = DEFAULT_BRUSHES[0]

/**
 * Setup by placing: pick a piece and who owns it, then click or drag across spaces; drop it into a place by picking the place.
 * Pieces put on spaces are written as tagged start steps (place blocks) and drawn here at once; whatever the game's other start
 * steps place is drawn dashed once the live table catches up. One stroke is one undo step.
 */
export function SetupEditor({ def, board, boards, setBoardId, readOnly, commit, preview, seat, say }: Props) {
  const [piece, setPiece] = useState<string | null>(def.components[0]?.id ?? null)
  const [owner, setOwner] = useState<string>('none')
  const [pattern, setPattern] = useState<Pattern>('all')
  const [selection, setSelection] = useState<string[]>([])
  const busy = useRef(false)
  const hand = piece && piece !== OFF ? def.components.find(c => c.id === piece) : undefined

  // A piece that is gone is put down; a piece picked up takes its natural owner.
  useEffect(() => { if (piece && piece !== OFF && !def.components.some(c => c.id === piece)) setPiece(null) }, [def.components, piece])
  useEffect(() => { if (hand) setOwner(o => (hand.scope === 'player' ? (o === 'none' ? defaultOwner(def, hand.id) : o) : 'none')) }, [hand?.id, hand?.scope]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSelection([]) }, [board?.id])

  const seats = Math.max(1, Math.min(6, def.meta.maxPlayers))
  const spaces = useMemo(() => (board ? resolveSpaces(board).spaces : []), [board])

  // The live table is only trusted once it has caught up with the last edit.
  const [stale, setStale] = useState(false)
  const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return }; setStale(true) }, [def])
  useEffect(() => { setStale(false) }, [preview.good])

  const tokens = useMemo(() => {
    const out = new Map<string, CellToken[]>()
    if (!board) return out
    for (const [id, list] of tokensOn(def, board.id)) {
      out.set(id, list.map(t => {
        const s = seatOf(t.owner)
        return { key: `${t.blockId}`, text: initial(t.piece), title: `${t.piece}${s !== null ? `, seat ${s}` : t.owner === 'each' ? ', each player' : ''}`, seat: s !== null ? s - 1 : null }
      }))
    }
    if (!stale && !preview.stale) {
      const v = preview.good?.views[String(seat)] ?? preview.good?.views['0']
      const live = v?.boards.find(b => b.id === board.id)
      for (const sp of live?.spaces ?? []) {
        if (out.has(sp.id) || !sp.cards || sp.cards.length === 0) continue
        out.set(sp.id, sp.cards.slice(-3).map(c => ({ key: c.id, text: initial(typeof c.props.kind === 'string' ? c.props.kind : c.label), title: typeof c.props.kind === 'string' ? c.props.kind : c.label, seat: null, ghost: true })))
      }
    }
    return out
  }, [def, board, preview.good, preview.stale, stale, seat])

  const apply = async (ids: string[], using?: Brush): Promise<void> => {
    if (!board || readOnly || busy.current) return
    const boardId = board.id
    if (using?.erase || piece === OFF) {
      commit('Took pieces off', d => { const r = takeOff(d, boardId, ids); return 'error' in r ? null : r.def === d ? null : { def: r.def, message: r.message } })
      return
    }
    if (!hand) { say('Pick a piece first.'); return }
    const picked = pattern === 'all' ? ids : spaces.filter(s => ids.includes(s.id) && (s.row + s.col) % 2 === (pattern === 'odd' ? 1 : 0)).map(s => s.id)
    if (picked.length === 0) return
    let steps: Awaited<ReturnType<typeof setupSteps>> = null
    const text = typeof def.setup === 'string' ? def.setup : null
    if (needsSteps(def) && text !== null) {
      busy.current = true
      try { steps = await setupSteps(text) } finally { busy.current = false }
      if (steps === null) { say('The start steps are written so the table cannot add to them. They stay as they are; change them in Rules.'); return }
    }
    commit(`Put ${hand.id} on ${picked.length === 1 ? 'a space' : `${picked.length} spaces`}`, d => {
      const r = placeOn(d, { piece: hand.id, owner, board: boardId, ids: picked, steps: typeof d.setup === 'string' && d.setup === text ? steps : null })
      if ('error' in r) { say(r.error); return null }
      return r.def === d ? null : { def: r.def, message: r.message }
    })
  }

  const startHere = (placeId: string): void => {
    if (!hand) return
    commit(`${hand.id} starts in ${placeId}`, d => {
      const r = startIn(d, hand.id, placeId)
      if ('error' in r) { say(r.error); return null }
      return { def: r.def, message: r.message }
    })
  }

  return (
    <div className="dz-be dz-su">
      <div className="dz-be-bar dz-su-top">
        {boards.length > 1 && (
          <label className="dz-be-pick">
            <span className="dz-be-steplabel">Board</span>
            <select value={board?.id ?? ''} onChange={e => setBoardId(e.target.value)} aria-label="Board to set up">
              {boards.map(b => <option key={b.id} value={b.id}>{b.label || b.id}</option>)}
            </select>
          </label>
        )}
      </div>
      <Tray def={def} readOnly={readOnly} piece={piece} setPiece={setPiece} owner={owner} setOwner={setOwner} pattern={pattern} setPattern={setPattern}
        seats={seats} hasBoard={!!board} onStartIn={startHere} />
      {board && (
        <BoardEditLayer
          board={board} brush={NO_BRUSH} mode="place" tokens={tokens} readOnly={readOnly || (!hand && piece !== OFF)}
          selection={selection} setSelection={setSelection}
          onPaint={(ids, b) => { void apply(ids, b ?? (piece === OFF ? ERASE_BRUSH : undefined)) }} onRename={() => undefined} onResize={() => undefined}
        />
      )}
    </div>
  )
}
