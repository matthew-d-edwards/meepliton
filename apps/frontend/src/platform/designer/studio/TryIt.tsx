// Try it: the real table, played from every seat, with the game's problems listed above it.
import { Fragment, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { GameDefinition } from '../../../engine/types'
import CustomGame from '../../../games/custom/components/CustomGame'
import { between, winnersWord } from '../../../games/custom/components/GameOverPanel'
import { viewChanges } from '../../../games/custom/viewChanges'
import { VarValue } from '../../../games/custom/components/VarValue'
import '../designer.css'
import { HeldSelect } from '../HeldSelect'
import { OptionControls } from '../OptionControls'
import { defaultValues, fitsOption, type OptionValues } from '../options'
import { previewable, seatPlayerId } from '../previewApi'
import { useTry } from '../useTry'
import { useDry } from './useDry'
import { sayDry, type Dry } from './model/dry'
import { Announce } from './focus'
import { kindName, linesOf, properties, rulesetName, type Def, type ObjRef, type RulesetRef } from './model/objects'
import { ruledOut } from './model/reach'
import { movedTo, picksFrom, readFirst } from './model/lineEdits'
import { eventInfo, eventsOf } from './model/events'
import { plain, problems, type Problem } from './model/problems'
import { addOthers, arranged, automatic, hiddenOn, isArranged, written, othersToAdd, shown, type Screen } from './model/table'

const CUT: Problem = { severity: 'warning', words: 'Some values are too big to show on the table', at: null }
const STUCK: Problem = { severity: 'warning', words: 'Nobody can move, and no rule says what then — Game › nobody can do anything', at: { object: { on: 'game' } } }

/** A turn given to nobody: which block and line did it, instead of the engine's account. */
function toNobody(def: Def, reason: string): string {
  const [, kind, id] = /set to nothing by (action|rule) '([^']+)'/.exec(reason) ?? []
  const action = kind === 'action' ? def.actions.find(x => x.id === id) : undefined
  const list = (action?.effect ?? def.rules?.find(x => x.id === id)?.do ?? []) as unknown[]
  const i = list.findIndex(s => /"name":"current"/.test(JSON.stringify(s)))
  if (i < 0) return reason
  const at = `${kind}s.${id}` as RulesetRef
  const lines = linesOf(def, at)
  const places = def.zones.map(z => z.id)
  // Only advice that then works: a place already emptied leaves nobody, whatever is asked of it.
  const empty = readFirst(lines, places) !== lines && def.zones.find(z => movedTo(list, z.id))
  const shared = def.zones.find(z => z.scope !== 'player' && picksFrom(list[i], z.id, ['owner']))
  const why = empty ? `: ${empty.label ?? empty.id} is already empty by then` : shared ? `: a piece in ${shared.label ?? shared.id} has no owner. Use “who played the highest …”` : ''
  return `${rulesetName(def, at)}, line ${(action?.require?.length ?? 0) + i + 1}: nobody is next${why}`
}

/** Without a kind of piece nothing has been said about yet: it is not a mistake until something has. */
function begun(def: Def): Def {
  const untouched = (c: Def['components'][number]) => !c.zone && c.count === undefined && !c.items?.length && /^Piece( \d+)?$/.test(kindName(def, c.id)) && !properties(def, { on: 'piece', id: c.id }).length
  return def.components.some(untouched) ? { ...def, components: def.components.filter(c => !untouched(c)) } : def
}

interface Props {
  def: Def
  onShow: (object: ObjRef, ruleset?: RulesetRef) => void
  /** The Table view: the table is arranged, not played. */
  arrange?: (label: string, next: Def) => void
  /** The number of players the designer chose, kept with the game. */
  picked?: number
  onPick: (players: number) => void
  keep?: string
}

export function TryIt({ def, onShow, arrange, picked, onPick, keep }: Props) {
  const [screen, setScreen] = useState<Screen>('wide')
  const names = (id: string) => def.zones.find(z => z.id === id)?.label ?? def.boards?.find(b => b.id === id)?.label ?? id
  const { minPlayers, maxPlayers } = def.meta
  // An arrangement has to hold everyone: until there is one, the table being arranged is the fullest the game allows.
  const full = !!arrange && !written(def)
  // The counts the game allows may have changed since one was picked.
  const players = full ? maxPlayers : Math.min(maxPlayers, Math.max(minPlayers, picked ?? maxPlayers))
  const sent = useMemo(() => previewable(begun(def) as unknown as GameDefinition), [def])
  const options = def.options ?? []
  const [chosen, setChosen] = useState<OptionValues>({})
  // A setting that was changed or removed since it was picked goes back to the usual.
  const values = defaultValues(options.map(o => ({ ...o, default: fitsOption(o, chosen[o.id]) ? chosen[o.id]! : o.default })))
  const variant = options.length ? { options: values, expansions: [] } : undefined
  const t = useTry(sent, true, players, variant, keep)
  // A table dealt again is a new table: nothing half chosen on the old one stays open over it.
  const [deal, setDeal] = useState(0)
  const redo = (run: () => void) => () => { setDeal(n => n + 1); run() }
  const dry = useDry(def, players, t.moves, t.seed, variant)
  const view = t.response?.views[String(t.seat)] ?? t.response?.views['0'] ?? null
  // The preview's own problems: they are about the definition on screen, the editor's last check may not be.
  // A deal that comes up short at the start is a mistake; so is a short draw of several while the game still goes on.
  const short: Problem[] = dry.filter(d => d.ruleset === 'setup' || (d.many && !view?.result)).map(d => ({ severity: 'warning', words: sayDry(def, d, d.players), at: d }))
  // No seat has a move or a question, and the game has no rule for that.
  const stuck = !!view && !view.result && Object.values(t.response!.views).every(v => !v.legalActions.length && !v.prompts?.length)
    && !eventsOf(def, { on: 'game' }).some(at => eventInfo(def, at)?.name === 'stuck')
  const listed = [...short, ...problems(def, t.diagnostics), ...(view?.valuesCut ? [CUT] : []), ...(stuck ? [STUCK] : [])]
  const winners = view?.result?.winners.map(id => view.players.find(p => p.id === id)?.name ?? id) ?? []
  // Said by Studio's one live region. The table says for itself what happens in play.
  const announce = useContext(Announce)
  const words = listed.map(p => p.words)
  const before = useRef<string[]>([])
  useEffect(() => {
    const fresh = words.filter(w => !before.current.includes(w))
    if (fresh.length) announce(`${words.length} ${words.length === 1 ? 'problem' : 'problems'}: ${fresh.at(-1)}`)
    else if (!words.length && before.current.length) announce('No problems')
    before.current = words
  }, [words.join('\n')]) // eslint-disable-line react-hooks/exhaustive-deps
  // Hiding or showing a widget takes the pressed button away: the keyboard goes to the one that undoes it.
  const gone = hiddenOn(def, screen).map(w => w.id)
  const wasGone = useRef(gone)
  useEffect(() => {
    const hid = gone.find(id => !wasGone.current.includes(id)), back = wasGone.current.find(id => !gone.includes(id))
    wasGone.current = gone
    const at = hid ? `[data-unhide="${hid}"]` : back ? `[data-handle="${back}"] button` : null
    if (!arrange || !at) return
    announce(hid ? 'Hidden' : 'Shown')
    setTimeout(() => { if (document.activeElement === document.body) document.querySelector<HTMLElement>(at)?.focus() })
  }, [gone.join(' ')]) // eslint-disable-line react-hooks/exhaustive-deps
  const replayed = t.restarted ? 'Try it restarted: the rules changed' : ''
  useEffect(() => { if (replayed) announce(replayed) }, [replayed]) // eslint-disable-line react-hooks/exhaustive-deps
  // Passing the turn puts another seat's table in this one's place: say whose it is now and what they would see has
  // happened, and keep the keyboard on the table.
  const answers = useRef<{ views: typeof t.response; moves: number }[]>([])
  useEffect(() => {
    if (t.response && answers.current.at(-1)?.views !== t.response) answers.current = [...answers.current.slice(-1), { views: t.response, moves: t.moves.length }]
  }, [t.response]) // eslint-disable-line react-hooks/exhaustive-deps
  const box = useRef<HTMLDivElement>(null)
  const inTable = useRef(false)
  const seat = useRef(t.seat)
  useEffect(() => {
    if (seat.current === t.seat) return
    seat.current = t.seat
    const [was, now] = answers.current
    const before = was?.views?.views[String(t.seat)]
    // A seat picked by hand is already said by the dropdown.
    if (!view || !before || !now || was.moves === now.moves) return
    announce([`Now ${view.players[t.seat]?.name ?? `Player ${t.seat + 1}`}`, ...viewChanges(before, view)].join('. '))
    // The new table is measured before it is shown, so it takes focus a moment later.
    if (inTable.current) setTimeout(() => {
      if (!box.current?.contains(document.activeElement))
        box.current?.querySelector<HTMLElement>('[data-actions] button:not(:disabled), button:not(:disabled)')?.focus()
    }, 100)
  }, [t.seat, t.response]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="st-try">
      <div className="st-row st-try-bar" role="group" aria-label="Test tools">
        <label className="st-row st-word">Players
          <select value={players} disabled={full} onChange={e => { onPick(Number(e.target.value)); t.startAgain(); t.setSeat(0) }}>
            {Array.from({ length: maxPlayers - minPlayers + 1 }, (_, i) => minPlayers + i).map(n => <option key={n} value={n}>{n}{short.some(d => d.at && (d.at as Dry & { players: number }).players === n) ? ' ⚠' : ''}</option>)}
          </select>
          {short.length > 0 && <span className="st-mark">⚠ {short.map(d => (d.at as Dry & { players: number }).players).join(', ')}</span>}
        </label>
        <label className="st-row st-word">Seat
          <select value={Math.min(t.seat, players - 1)} onChange={e => t.setSeat(Number(e.target.value))}>
            {Array.from({ length: players }, (_, i) => <option key={i} value={i}>{view?.players[i]?.name ?? `Player ${i + 1}`}</option>)}
          </select>
        </label>
        <button type="button" className="st-quiet" onClick={redo(t.startAgain)}>Restart</button>
        <button type="button" className="st-quiet" onClick={redo(t.newShuffle)}>New shuffle</button>
        <button type="button" className="st-quiet" disabled={t.moves.length === 0} onClick={redo(t.stepBack)}>Step back</button>
        {t.loading && <span className="st-type">Working…</span>}
      </div>
      {arrange && (
        <div className="st-row st-try-bar" role="group" aria-label="Arrange the table">
          {(['wide', 'phone'] as const).map(s => <button type="button" key={s} className="st-quiet" aria-pressed={screen === s} onClick={() => setScreen(s)}>{s === 'wide' ? 'Desktop' : 'Phone'}</button>)}
          <button type="button" className="st-quiet" disabled={!isArranged(def, screen)} onClick={() => arrange('Automatic table', automatic(def, screen))}>Automatic</button>
          {hiddenOn(def, screen).map(w => <button type="button" key={w.id} data-unhide={w.id} className="st-quiet" onClick={() => arrange('Show', shown(def, screen, w.id))}>Show {typeof w.label === 'string' ? w.label : w.of ? names(w.of) : w.type}</button>)}
          {screen === 'wide' && othersToAdd(def).length > 0 && (
            <HeldSelect data-add aria-label="Add the other players' copies of a place" value="" onPick={place => { if (place) arrange('Add to table', addOthers(def, place)) }}>
              <option value="">Add others'…</option>
              {othersToAdd(def).map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
            </HeldSelect>
          )}
          <span className="st-type">Drag or press a part to move it; drag its corner or use the arrow keys.</span>
        </div>
      )}
      {options.length > 0 && <div className="st-try-options"><OptionControls options={options} values={values} onChange={(id, v) => { setChosen({ ...values, [id]: v }); t.startAgain() }} /></div>}
      {listed.length > 0 && (
        <ul className="st-problems" aria-label="Problems">
          {listed.map((p, i) => (
            <li key={i} data-severity={p.severity}>
              <strong>{p.severity === 'error' ? 'Error' : 'Warning'}</strong>{' '}
              {p.at ? <button type="button" className="st-link" onClick={() => onShow(p.at!.object, p.at!.ruleset)}>{p.words}</button> : p.words}
              {p.detail && <details><summary>Details</summary>{p.detail}</details>}
            </li>
          ))}
        </ul>
      )}
      {t.refusal && <p className="st-msg"><strong>Not allowed:</strong> {plain(toNobody(def, t.refusal.reason))}</p>}
      {t.error && t.diagnostics.length === 0 && <p className="st-msg" role="alert"><strong>Cannot start:</strong> {plain(t.error)}</p>}
      {view && t.error && <p className="st-type">This table is from before your change.</p>}
      {replayed && <p className="st-row st-type">{replayed} <button type="button" className="st-icon" aria-label="Dismiss" onClick={t.dismiss}>×</button></p>}
      {view?.result && (
        <div className="st-msg st-over">
          <strong>Game over.</strong> {winners.length ? `${winnersWord(winners, view.players.some(p => p.team != null))}: ${winners.map((w, i) => between(i, winners.length) + w).join('')}` : 'Draw'}
          {/* Why: what each player ended with. */}
          {view.players.map(p => {
            const vars = p.vars.filter(v => v.display !== 'none')
            return !!vars.length && <div key={p.id}>{p.name} — {vars.map((v, i) => <Fragment key={v.id}>{i > 0 && ', '}{v.label} <VarValue v={{ ...v, display: undefined }} /></Fragment>)}</div>
          })}
        </div>
      )}
      {/* The table's own links (lobby, profiles) would leave the editor and drop unsaved work. */}
      <div className="st-table-box" data-screen={arrange ? screen : undefined} ref={box} onFocus={() => { inTable.current = true }}
        onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) inTable.current = false }} onClickCapture={e => { if ((e.target as Element).closest('a:not([href^="#"])')) e.preventDefault() }}>
        {view && <CustomGame key={`${t.seat}.${deal}`} state={view} players={[]} myPlayerId={seatPlayerId(Math.min(t.seat, players - 1))} roomId="studio-try" dispatch={t.play}
          rejection={t.refusal ? { id: t.refusal.id, reason: t.refusal.reason } : null} embedded bare ruledOut={types => ruledOut(def, types)}
          arrange={arrange ? { onChange: (on, widgets) => arrange('Arrange table', arranged(def, on, widgets)) } : undefined} />}
      </div>
    </div>
  )
}
