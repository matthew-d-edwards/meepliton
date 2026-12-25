import { ReactNode, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ExpansionInfo, OptionDef, TableSetupRequest } from '../../engine/types'
import { ApiError, designerApi } from './api'
import { OptionControls } from './OptionControls'
import { defaultValues, numberInRange } from './options'
import type { OptionValues } from './options'
import { Dialog } from './ui'
import './designer.css'

/** A table needs setting up when the game declares options or has an expansion that can be used. */
export function needsSetup(options: OptionDef[], expansions: ExpansionInfo[]): boolean {
  return options.some(o => o.id) || expansions.some(e => e.isValid)
}

interface Props {
  gameName: string
  options: OptionDef[]
  expansions: ExpansionInfo[]
  /** Expansion ids that are ticked and cannot be unticked (the game being edited is itself one). */
  lockedExpansions?: string[]
  intro?: string
  busy: boolean
  error: string | null
  onStart: (setup: TableSetupRequest) => void
  onCancel: () => void
}

/** "Set up the table": option values with their defaults and expansion boxes, sent as `{ options, expansions }`. */
export function TableSetupDialog({ gameName, options, expansions, lockedExpansions = [], intro, busy, error, onStart, onCancel }: Props) {
  const [values, setValues] = useState<OptionValues>(() => defaultValues(options))
  const [ticked, setTicked] = useState<string[]>(lockedExpansions)

  function start(): void {
    const clean: OptionValues = {}
    for (const o of options) {
      if (!o.id) continue
      const v = values[o.id] ?? o.default
      clean[o.id] = o.kind === 'number' && typeof v === 'number' ? numberInRange(o, v) : v
    }
    onStart({ options: clean, expansions: ticked })
  }

  const valid = expansions.filter(e => e.isValid)
  const invalid = expansions.filter(e => !e.isValid)
  return (
    <Dialog title="Set up the table" onClose={onCancel} initialFocusSelector={options.some(o => o.id) ? undefined : '[data-initial]'}>
      <p className="dz-hint">{intro ?? `Choose how ${gameName || 'this game'} is played at this table.`}</p>
      {options.some(o => o.id) && (
        <section aria-label="Options">
          <h3 className="dz-subhead">Options</h3>
          <OptionControls options={options} values={values} onChange={(id, v) => setValues(x => ({ ...x, [id]: v }))} />
        </section>
      )}
      {expansions.length > 0 && (
        <fieldset className="dz-field dz-fieldset">
          <legend className="dz-label">Expansions</legend>
          <p className="dz-hint">They are added in the order you tick them.</p>
          {valid.map(e => {
            const on = ticked.includes(e.id)
            const locked = lockedExpansions.includes(e.id)
            return (
              <label key={e.id} className="dz-check">
                <input type="checkbox" checked={on} disabled={locked}
                  onChange={x => setTicked(t => (x.target.checked ? [...t, e.id] : t.filter(y => y !== e.id)))} />
                <span>{e.name}{e.ownerName ? ` (by ${e.ownerName})` : ''}{on ? ` \u2014 added ${ordinal(ticked.indexOf(e.id) + 1)}` : ''}</span>
              </label>
            )
          })}
          {invalid.map(e => (
            <label key={e.id} className="dz-check">
              <input type="checkbox" checked={false} disabled />
              <span>{e.name}{e.ownerName ? ` (by ${e.ownerName})` : ''} {'\u2014'} cannot be used until its problems are fixed</span>
            </label>
          ))}
        </fieldset>
      )}
      {error && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {error}</p>}
      <div className="dz-actions">
        <button type="button" className="btn btn-secondary dz-tap" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" data-initial className="btn btn-primary dz-tap" disabled={busy} aria-busy={busy} onClick={start}>{busy ? 'Starting\u2026' : 'Start the table'}</button>
      </div>
    </Dialog>
  )
}

function ordinal(n: number): string {
  return n === 1 ? 'first' : n === 2 ? 'second' : n === 3 ? 'third' : `number ${n}`
}

interface Pending { targetId: string; gameName: string; options: OptionDef[]; expansions: ExpansionInfo[]; locked: string[]; intro?: string }

/**
 * Starts a table for a custom game (section 16.4). When the game declares options or has expansions
 * that can be used, "Set up the table" opens first and its answers are sent as `{ options, expansions }`;
 * otherwise the table starts at once, exactly as before. An expansion is started from its base game.
 * `begin` resolves when the room was started or the dialog is open, and throws when starting fails
 * without a dialog to show the error in.
 */
export function useTableStarter(): { begin: (d: { id: string; name: string; extends?: string | null }) => Promise<void>; dialog: ReactNode } {
  const navigate = useNavigate()
  const [pending, setPending] = useState<Pending | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function go(targetId: string, setup?: TableSetupRequest): Promise<void> {
    const room = await designerApi.play(targetId, setup)
    navigate(`/room/${room.roomId}`)
  }

  async function begin(d: { id: string; name: string; extends?: string | null }): Promise<void> {
    const targetId = d.extends ?? d.id
    let options: OptionDef[] = []
    let expansions: ExpansionInfo[] = []
    let gameName = d.name
    try {
      const detail = await designerApi.get(targetId)
      options = detail.options ?? detail.content.options ?? []
      expansions = detail.expansions ?? []
      gameName = detail.name || d.name
      if (d.extends) {
        const own = await designerApi.get(d.id)
        options = [...options, ...(own.content.options ?? []).filter(o => !options.some(x => x.id === o.id))]
        if (!expansions.some(e => e.id === d.id)) expansions = [...expansions, { id: d.id, name: d.name, ownerName: null, isValid: true }]
      }
    } catch {
      // The details could not be read: start the table without asking, as games without options do.
      if (d.extends) throw new Error('The base game could not be opened, so this expansion cannot be played yet.')
    }
    if (d.extends || needsSetup(options, expansions)) {
      setError(null)
      setPending({
        targetId, gameName, options, expansions, locked: d.extends ? [d.id] : [],
        intro: d.extends ? `${d.name} is an expansion, so it is played together with ${gameName}.` : undefined,
      })
      return
    }
    await go(targetId)
  }

  async function start(setup: TableSetupRequest): Promise<void> {
    if (!pending) return
    setBusy(true)
    setError(null)
    try {
      await go(pending.targetId, setup)
      setPending(null)
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : 'Could not start the table.')
    } finally { setBusy(false) }
  }

  const dialog = pending ? (
    <TableSetupDialog gameName={pending.gameName} options={pending.options} expansions={pending.expansions} lockedExpansions={pending.locked}
      intro={pending.intro} busy={busy} error={error} onStart={s => void start(s)} onCancel={() => setPending(null)} />
  ) : null
  return { begin, dialog }
}
