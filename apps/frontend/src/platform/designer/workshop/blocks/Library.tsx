// The mechanics library: ready-made blocks as tiles (with chips to narrow them), and the cards of the ones already in the game.
// Wiring: render `<Library />` once in the Rules section (it shows the placed cards) and call `openLibrary()` from the Add menu
// (or `openLibrary('cards')` to open it on a chip). The tiles open in a dialog; choosing one adds the block and closes it.
import { useEffect, useMemo, useState } from 'react'
import { Dialog } from '../../ui'
import { useWorkshop } from '../ctx'
import type { CmdResult } from '../commands'
import '../problems.css'
import { BlockCard, TileNote } from './BlockCard'
import { commitBlock } from './commitBlock'
import { addBlock, blocksOf, changeSettings, detachBlock, removeBlock, removalRisk, resetBlock, statusOf, type ModelResult } from './blockModel'
import { kindOf, kindsIn } from './registry'
import { applyNeed, needOf, type NeedKind } from './tileFix'
import type { LibTag } from './types'
import './blocks.css'
import './library.css'

const OPEN = 'dz-open-library'
const CHIPS: { tag: LibTag; label: string }[] = [{ tag: 'turns', label: 'Turns' }, { tag: 'cards', label: 'Cards' }, { tag: 'score', label: 'Score' }]

/** Open the library, optionally on one chip. Safe to call when no `<Library>` is mounted (nothing happens). */
export function openLibrary(tag?: LibTag): void {
  window.dispatchEvent(new CustomEvent<LibTag | null>(OPEN, { detail: tag ?? null }))
}

function Tiles({ onDone, start }: { onDone: () => void; start: LibTag | null }) {
  const ws = useWorkshop()
  const { def } = ws
  const [chip, setChip] = useState<LibTag | null>(start)
  const kinds = kindsIn('mech').filter(k => chip === null || k.lib === chip)
  const startable = useMemo(() => Object.fromEntries(kindsIn('mech').map(k => [k.kind, k.start(def)])), [def])
  const GO_THERE: NeedKind[] = ['column', 'toggle']
  const fix = (kind: NeedKind, label: string): void => {
    ws.commit(label, d => {
      const r = applyNeed(d, kind)
      return r && !GO_THERE.includes(kind) ? ({ def: r.def, message: r.message } satisfies CmdResult) : r
    })
  }
  const add = (kind: string, title: string): void => {
    const ok = commitBlock(ws, `Add ${title}`, d => addBlock(d, kind))
    if (ok) onDone()
  }
  return (
    <>
      <div className="dz-lib-chips" role="group" aria-label="Show">
        {CHIPS.map(c => (
          <button key={c.tag} type="button" className="dz-lib-chip" aria-pressed={chip === c.tag} onClick={() => setChip(chip === c.tag ? null : c.tag)}>{c.label}</button>
        ))}
      </div>
      <div className="dz-lib-tiles">
        {kinds.map(k => {
          const s = startable[k.kind]
          const reason = 'reason' in s ? s.reason : null
          const need = reason !== null ? needOf(reason) : null
          const noteId = `dz-lib-note-${k.kind}`
          return (
            <div key={k.kind} className="dz-pb-slot dz-lib-slot">
              <button type="button" className="dz-bk-tile dz-lib-tile" disabled={reason !== null} aria-describedby={need ? noteId : undefined} title={reason ?? k.tip} onClick={() => add(k.kind, k.title)}>
                <span aria-hidden="true" className="dz-bk-icon">{k.icon}</span>{k.title}
              </button>
              {need && <TileNote id={noteId} lead={need.text} action={need.fix ? { label: need.fix.label, run: () => fix(need.fix!.kind, need.fix!.label) } : undefined} />}
            </div>
          )
        })}
      </div>
    </>
  )
}

export function Library({ button = false }: { /** Show a "+ Ready-made" button of its own (for screens that have no Add menu). */ button?: boolean }) {
  const ws = useWorkshop()
  const { def, readOnly } = ws
  const [open, setOpen] = useState<{ tag: LibTag | null } | null>(null)
  useEffect(() => {
    const on = (e: Event): void => { if (!readOnly) setOpen({ tag: (e as CustomEvent<LibTag | null>).detail ?? null }) }
    window.addEventListener(OPEN, on)
    return () => window.removeEventListener(OPEN, on)
  }, [readOnly])

  const placed = blocksOf(def).filter(b => kindOf(b.kind)?.group === 'mech')
  const run = (label: string, fn: (d: typeof def) => ModelResult, coalesce?: string): void => {
    commitBlock(ws, label, fn, coalesce)
  }
  return (
    <section className="dz-lib" aria-label="Ready-made parts">
      {placed.length > 0 && (
        <ul className="dz-bk-list" aria-label="Ready-made parts in this game">
          {placed.map(b => {
            const k = kindOf(b.kind)
            if (!k) return null
            return (
              <BlockCard key={b.id} block={b} kind={k} status={statusOf(def, b)} risk={removalRisk(def, b)} questions={k.controls(def, b.set)} readOnly={readOnly}
                onChange={(set, typing) => run(`Change ${k.title}`, d => changeSettings(d, b.id, set), typing ? `block:${b.id}` : undefined)}
                onRemove={() => run(`Remove ${k.title}`, d => removeBlock(d, b.id))}
                onDetach={() => run('Edits kept as plain rules', d => detachBlock(d, b.id))}
                onReset={() => run(`Reset ${k.title}`, d => resetBlock(d, b.id))} />
            )
          })}
        </ul>
      )}
      {button && !readOnly && <button type="button" className="btn btn-secondary dz-tap dz-lib-add" onClick={() => setOpen({ tag: null })}>+ Ready-made</button>}
      {open && (
        <Dialog title="Ready-made parts" onClose={() => setOpen(null)} wide>
          <Tiles start={open.tag} onDone={() => setOpen(null)} />
        </Dialog>
      )}
    </section>
  )
}
