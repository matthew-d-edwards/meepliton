import { MouseEvent, ReactNode, RefObject, useState } from 'react'
import { Link } from 'react-router-dom'
import { ActionMenu } from './ActionMenu'
import type { MenuEntry } from './menus'
import { Icon } from './icons'

/** One line in the bar's "More" menu. */
export interface MoreEntryDef { id: string; label: string; description?: string; shortcut?: string; run: () => void }

interface Props {
  name: string
  /** Set for an add-on: the base game's name ('' when it could not be read). Undefined for a normal game. */
  addOnOf?: string
  /** Shown when the game cannot be edited. `copy` makes the chip a button that makes a copy. */
  chip: { label: string; extra?: string; copy: boolean; title: string } | null
  onMakeCopy: () => void
  readOnly: boolean
  save: { text: string; icon: string; state: string; dirty: boolean; run: () => void }
  undo: { can: boolean; label: string; run: () => void }
  redo: { can: boolean; label: string; run: () => void }
  problems: { first?: ReactNode; total: number; todo: number; hasError: boolean; checking: boolean; open: boolean; toggle: () => void; popover: ReactNode; buttonRef: RefObject<HTMLButtonElement> }
  /** `tryFirst`: a game that needs other players is tried alone first, so Try it leads and Play now (a room that waits for people) follows. */
  play: { label: string; busy: boolean; run: () => void; tryFirst?: () => void }
  onBack: (e: MouseEvent<HTMLAnchorElement>) => void
  more: { entries: MoreEntryDef[]; buttonRef: RefObject<HTMLButtonElement>; historyPopover: ReactNode }
}

/**
 * The Workshop's one bar (48 px): back, name, state chip, save state, undo and redo, problems, Play, More.
 * In focus mode it is the page's only header, so it keeps the banner landmark.
 */
export function WorkshopBar({ name, addOnOf, chip, onMakeCopy, readOnly, save, undo, redo, problems, play, onBack, more }: Props) {
  const [moreAt, setMoreAt] = useState<{ x: number; y: number } | null>(null)
  const menuEntries: MenuEntry[] = more.entries.map(e => ({ id: e.id, label: e.label, group: 'change', description: e.description, shortcut: e.shortcut }))
  function closeMore(): void {
    setMoreAt(null)
    window.setTimeout(() => {
      const a = document.activeElement
      if (a && a !== document.body && !a.closest('.dz-menu-layer')) return
      more.buttonRef.current?.focus()
    }, 0)
  }
  const problemIcon = problems.hasError ? '\u25B2' : problems.total > 0 ? '\u25B3' : problems.todo > 0 ? '\u25CB' : problems.checking ? '\u21BB' : '\u2713'
  const shown = problems.total > 0 ? problems.total : problems.todo
  const problemLabel = problems.total > 0 ? `${problems.total} problem${problems.total === 1 ? '' : 's'}, open list` : problems.todo > 0 ? `${problems.todo} to do, open list` : problems.checking ? 'Checking for problems' : 'No problems'
  return (
    <header className="dz-bar" role="banner">
      <Link to="/designer" className="dz-icon-btn dz-tap dz-bar-back" aria-label="Back to all games" title="Back to all games" onClick={onBack}><Icon name="back" /></Link>
      <h1 className="dz-bar-title" title={name || 'Untitled game'}>{name || 'Untitled game'}</h1>
      {addOnOf !== undefined && <span className="dz-chip dz-chip-addon">Add-on{addOnOf ? ` to ${addOnOf}` : ''}</span>}
      {chip && (chip.copy
        ? <button type="button" className="dz-chip dz-chip-btn" title={chip.title} onClick={onMakeCopy}>{chip.label}{chip.extra && <span className="dz-chip-extra"> {'\u00B7'} {chip.extra}</span>}<span className="sr-only">. {chip.title}</span></button>
        : <span className="dz-chip" title={chip.title}>{chip.label}{chip.extra && <span className="dz-chip-extra"> {'\u00B7'} {chip.extra}</span>}<span className="sr-only">. {chip.title}</span></span>)}
      {!readOnly && <span className="dz-savestate" data-state={save.state}><span aria-hidden="true">{save.icon} </span><span className="dz-savestate-text">{save.text}</span></span>}
      <div className="dz-bar-spacer" />
      {!readOnly && (
        <div className="dz-bar-group">
          <button type="button" className="dz-icon-btn dz-tap" disabled={!undo.can} onClick={undo.run} aria-label={undo.can ? `Undo: ${undo.label}` : 'Undo (nothing to undo)'} title="Undo (Ctrl+Z)"><Icon name="undo" /></button>
          <button type="button" className="dz-icon-btn dz-tap" disabled={!redo.can} onClick={redo.run} aria-label={redo.can ? `Redo: ${redo.label}` : 'Redo (nothing to redo)'} title="Redo (Ctrl+Shift+Z)"><Icon name="redo" /></button>
        </div>
      )}
      {problems.first}
      <div className="dz-popwrap">
        <button type="button" ref={problems.buttonRef} className={`dz-quiet dz-problems-btn${problems.total > 0 ? ' dz-has-problems' : ''}${problems.total === 0 && problems.todo > 0 ? ' dz-has-todo' : ''}`} aria-expanded={problems.open} aria-controls="dz-problems-pop" aria-label={problemLabel}
          title={problemLabel} onClick={problems.toggle}>
          <span aria-hidden="true">{problemIcon}{shown > 0 ? ` ${shown} ${problems.total > 0 ? 'to fix' : 'to do'}` : ''}</span>
        </button>
        {problems.popover}
      </div>
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap dz-save" disabled={save.state === 'saving' || (!save.dirty && save.state !== 'failed' && save.state !== 'conflict')} title={save.dirty || save.state === 'failed' || save.state === 'conflict' ? 'Save (Ctrl+S)' : 'Nothing to save'} onClick={save.run}>Save</button>}
      {play.tryFirst && <button type="button" className="btn btn-primary btn-sm dz-tap dz-cta dz-try" onClick={play.tryFirst}><span aria-hidden="true">{'\u25B6'} </span>Try it</button>}
      <button type="button" className={`btn ${play.tryFirst ? 'btn-secondary' : 'btn-primary dz-cta'} btn-sm dz-tap dz-play`} disabled={play.busy} onClick={play.run}>{play.label}</button>
      <div className="dz-popwrap">
        <button type="button" ref={more.buttonRef} className="dz-icon-btn dz-tap" aria-label="More" title="More" aria-haspopup="menu" aria-expanded={moreAt !== null}
          onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMoreAt({ x: r.right - 300, y: r.bottom + 4 }) }}><Icon name="more" /></button>
        {more.historyPopover}
      </div>
      {moreAt && (
        <ActionMenu title="More" entries={menuEntries} at={moreAt} plain
          onPick={e => { const run = more.entries.find(x => x.id === e.id)?.run; setMoreAt(null); run?.() }} onClose={closeMore} />
      )}
    </header>
  )
}
