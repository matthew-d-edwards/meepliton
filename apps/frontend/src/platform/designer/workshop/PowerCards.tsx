// "Give it a power": what a kind of piece does or changes while the game is played, written as sentence cards.
// It edits the same fields as the Abilities, Piece rules and Modifiers form (contract 15.2): `abilities`, `rules`, `modifiers`,
// and the `live` mark on places. The raw form stays below it for anything these cards cannot say.
import { useState } from 'react'
import type { ComponentSet, Expr, GameDefinition, PieceRuleDef, Script } from '../../../engine/types'
import { fieldId, useFieldDiagnostics } from '../context'
import { SLUG, uniqueId } from '../fields'
import { DiagnosticList } from '../ui'
import { inferKind } from '../tabs/BehaviourEditor'
import { renameKey } from '../tabs/kv'
import { CondCard, ScriptCard } from './sentence/Cards'
import { baseEnv } from './sentence/env'
import type { Env } from './sentence/env'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

const text = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v ?? ''))

/** Does any rule in the game ask for this modifier, or run / ask for this ability? */
function usedBy(def: GameDefinition, call: string): boolean {
  // The power's own name is a key in the definition, so look at the values only.
  const bare = { ...def, components: def.components.map(c => ({ ...c, abilities: Object.values(c.abilities ?? {}), modifiers: Object.values(c.modifiers ?? {}) })) }
  return JSON.stringify(bare).includes(call)
}

const LESS = /^\s*(\w+)\s*=>\s*\1\s*([+-])\s*(\d+)\s*$/

interface Template { id: string; title: string; description: string; disabled?: string; make: (def: GameDefinition, set: ComponentSet) => { patch: Partial<ComponentSet>; live?: boolean; message: string } }

function playerValue(def: GameDefinition): string | undefined { return def.vars.find(v => v.scope === 'player' && v.compute === undefined)?.id }

function templates(def: GameDefinition, set: ComponentSet): Template[] {
  const action = def.actions[0]?.id ?? ''
  const val = playerValue(def)
  const stock = def.zones.find(z => z.scope === 'shared')?.id
  const hand = def.zones.find(z => z.scope === 'player')?.id
  const name = set.id
  const ids = (l: { id: string }[] | undefined): string[] => (l ?? []).map(x => x.id)
  return [
    {
      id: 'cost', title: 'Costs 1 less', description: 'Anything that asks what it costs gets one less while this piece is in play.',
      make: () => { const k = uniqueId('cost', Object.keys(set.modifiers ?? {})); return { patch: { modifiers: { ...(set.modifiers ?? {}), [k]: 'v => v - 1' } }, live: true, message: `${name} now makes ${k} one less while it is in play. A rule must ask for it with modified("${k}", number).` } },
    },
    {
      id: 'worth', title: 'Worth 2 points at the end', description: 'A number the scoring can add up for the player who holds it.',
      make: () => { const k = uniqueId('worth', Object.keys(set.abilities ?? {})); return { patch: { abilities: { ...(set.abilities ?? {}), [k]: '2' } }, message: `${name} is now worth 2. Scoring reads it with ask(piece, "${k}").` } },
    },
    {
      id: 'played', title: 'When played, draw a card',
      description: 'Something that happens when this piece is played. An action has to run it.',
      disabled: stock && hand ? undefined : 'Needs a shared place and a place for each player first.',
      make: () => { const k = uniqueId('onPlay', Object.keys(set.abilities ?? {})); return { patch: { abilities: { ...(set.abilities ?? {}), [k]: `moveTop(${stock}, me.${hand}, 1);` } }, message: `${name} now has a power, ${k}. Choose which action runs it.` } },
    },
    {
      id: 'earn', title: 'Earn 1 when another player acts',
      description: 'The player holding this piece gains 1 whenever someone else does an action.',
      disabled: val ? undefined : 'Needs a value each player has (for example coins). Add one from the Add list.',
      make: () => ({
        patch: { rules: [...(set.rules ?? []), { id: uniqueId('earn', ids(set.rules)), on: 'acted', action: action || undefined, if: 'holderPlayer(self) != null and holderPlayer(self) != me', do: `holderPlayer(self).${val} += 1;` } as PieceRuleDef] },
        live: true, message: `${name} now earns 1 for its holder when someone else acts. It only works while it is in a place marked as live.`,
      }),
    },
    {
      id: 'forbid', title: 'Others may not do an action',
      description: 'While this piece is in play, nobody but its holder may do one action.',
      disabled: def.actions.length > 0 ? undefined : 'Needs an action first.',
      make: () => ({
        patch: { rules: [...(set.rules ?? []), { id: uniqueId('forbid', ids(set.rules)), on: 'check', action: action || undefined, if: 'holderPlayer(self) != me', deny: `${name} stops you doing that.` } as unknown as PieceRuleDef] },
        live: true, message: `${name} now forbids that action to everyone but its holder. It only works while it is in a place marked as live.`,
      }),
    },
    {
      id: 'own', title: 'Something else, in my own words', description: 'An empty power you fill in with steps.',
      make: () => { const k = uniqueId('power', Object.keys(set.abilities ?? {})); return { patch: { abilities: { ...(set.abilities ?? {}), [k]: [] as Script } }, message: `Gave ${name} a power called ${k}. Say what it does.` } },
    },
  ]
}

/** Which place makes the new power work: one that is already live, else the best guess. */
function pickLive(def: GameDefinition): { zone?: string; board?: string } {
  if (def.zones.some(z => z.live) || (def.boards ?? []).some(b => b.live)) return {}
  const z = def.zones.find(x => /play|table|field/.test(x.id)) ?? def.zones.find(x => x.scope === 'player') ?? def.zones[0]
  return z ? { zone: z.id } : (def.boards ?? [])[0] ? { board: (def.boards ?? [])[0].id } : {}
}

export function PowersEditor({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const set = def.components[i]
  const p = `components[${i}]`
  const [choice, setChoice] = useState('cost')
  const [said, setSaid] = useState('')
  const diags = useFieldDiagnostics(p)
  const list = templates(def, set)
  const abilities = set.abilities ?? {}
  const rules = set.rules ?? []
  const modifiers = set.modifiers ?? {}
  const env: Env = baseEnv(def, { events: ['self', 'me'], pieceVars: ['self'] })
  const liveHere = [...def.zones.filter(z => z.live).map(z => z.label || z.id), ...(def.boards ?? []).filter(b => b.live).map(b => b.label || b.id)]

  const edit = (fn: (s: ComponentSet) => ComponentSet): void => update(d => ({ ...d, components: d.components.map((c, j) => (j === i ? fn(c) : c)) }))
  const clean = (s: ComponentSet): ComponentSet => {
    const n = { ...s }
    if (n.abilities && Object.keys(n.abilities).length === 0) delete n.abilities
    if (n.rules && n.rules.length === 0) delete n.rules
    if (n.modifiers && Object.keys(n.modifiers).length === 0) delete n.modifiers
    return n
  }

  function add(): void {
    const t = list.find(x => x.id === choice)
    if (!t || t.disabled) return
    const made = t.make(def, set)
    update(d => {
      const live = made.live ? pickLive(d) : {}
      return {
        ...d,
        components: d.components.map((c, j) => (j === i ? clean({ ...c, ...made.patch }) : c)),
        zones: live.zone ? d.zones.map(z => (z.id === live.zone ? { ...z, live: true } : z)) : d.zones,
        boards: live.board ? (d.boards ?? []).map(b => (b.id === live.board ? { ...b, live: true } : b)) : d.boards,
      }
    })
    setSaid(made.message)
  }

  const nothing = Object.keys(abilities).length + rules.length + Object.keys(modifiers).length === 0

  return (
    <section className="dz-powers" id={fieldId(`${p}.powers`)} tabIndex={-1} aria-label={`Powers of ${set.id}`}>
      <h3 className="dz-subhead">Powers</h3>
      <p className="dz-hint">A power is something this piece does or changes while the game is played. Pick a ready-made one, then change the details.</p>
      {nothing && <p className="dz-hint">{set.id} has no powers yet.</p>}

      {Object.entries(modifiers).map(([name, f]) => {
        const m = LESS.exec(text(f))
        const used = usedBy(def, `modified("${name}"`)
        return (
          <section key={`m-${name}`} className="dz-card dz-power" aria-label={`Power: changes ${name}`}>
            <h4 className="dz-card-label">While it is in play, it changes {name}</h4>
            {m ? (
              <div className="dz-sl-row">
                <span>It makes {name}</span>
                <select className="dz-sl" aria-label={`More or less ${name}`} value={m[2]} disabled={readOnly}
                  onChange={e => edit(s => ({ ...s, modifiers: { ...modifiers, [name]: `${m[1]} => ${m[1]} ${e.target.value} ${m[3]}` } }))}>
                  <option value="-">less</option>
                  <option value="+">more</option>
                </select>
                <span>by</span>
                <input type="number" className="dz-sl dz-sl-input dz-sl-num" aria-label={`How much ${name} changes by`} value={m[3]} min={0} disabled={readOnly}
                  onChange={e => { const n = Math.max(0, Math.trunc(Number(e.target.value)) || 0); edit(s => ({ ...s, modifiers: { ...modifiers, [name]: `${m[1]} => ${m[1]} ${m[2]} ${n}` } })) }} />
              </div>
            ) : <p className="dz-hint">It uses a formula: <code>{text(f)}</code>. Edit it in the form below.</p>}
            {!used && <p className="dz-hint"><span aria-hidden="true">{'\u25B3'} </span>No rule asks for {name} yet, so this changes nothing. In a rule or action, use <code>modified("{name}", number)</code>.</p>}
            {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => edit(s => { const n = { ...modifiers }; delete n[name]; return clean({ ...s, modifiers: n }) })}>Remove this power<span className="sr-only">: changes {name}</span></button>}
          </section>
        )
      })}

      {Object.entries(abilities).map(([name, value]) => {
        const kind = inferKind(name, value)
        const numeric = typeof value === 'number' || (typeof value === 'string' && /^\s*-?\d+\s*$/.test(value))
        const runs = usedBy(def, `"${name}"`)
        const actionsWithPiece = def.actions.filter(a => (a.params ?? []).some(x => x.from !== undefined && x.name))
        return (
          <section key={`a-${name}`} className="dz-card dz-power" aria-label={`Power: ${name}`}>
            <h4 className="dz-card-label">{kind === 'script' ? `When it is used: ${name}` : `A number it has: ${name}`}</h4>
            <div className="dz-sl-row">
              <label htmlFor={`${fieldId(`${p}.abilities.${name}`)}-name`}>Name</label>
              <input id={`${fieldId(`${p}.abilities.${name}`)}-name`} className="dz-sl dz-sl-input" type="text" value={name} disabled={readOnly} autoComplete="off" spellCheck={false}
                aria-invalid={!SLUG.test(name) || undefined} onChange={e => edit(s => ({ ...s, abilities: renameKey(abilities, name, e.target.value) as typeof abilities }))} />
            </div>
            {kind === 'script'
              ? <ScriptCard path={`${p}.abilities.${name}`} label="Then" env={env} ro={readOnly} value={value as Script} onChange={v => edit(s => ({ ...s, abilities: { ...abilities, [name]: v ?? [] } }))} />
              : numeric
                ? (
                  <div className="dz-sl-row">
                    <span>It is worth</span>
                    <input type="number" className="dz-sl dz-sl-input dz-sl-num" aria-label={`Value of ${name}`} value={Number(value)} disabled={readOnly}
                      onChange={e => edit(s => ({ ...s, abilities: { ...abilities, [name]: String(Math.trunc(Number(e.target.value)) || 0) } }))} />
                    <span>points. Scoring reads it with <code>ask(piece, "{name}")</code>.</span>
                  </div>
                )
                : <CondCard path={`${p}.abilities.${name}`} label="Worked out as" env={env} ro={readOnly} value={value as Expr} onChange={v => edit(s => ({ ...s, abilities: { ...abilities, [name]: v ?? '' } }))} />}
            {!runs && <p className="dz-hint"><span aria-hidden="true">{'\u25B3'} </span>Nothing {kind === 'script' ? 'runs' : 'asks for'} {name} yet.</p>}
            {kind === 'script' && !runs && !readOnly && actionsWithPiece.length > 0 && (
              <div className="dz-sl-row">
                <label htmlFor={`${fieldId(`${p}.abilities.${name}`)}-wire`}>Run it when this action is done</label>
                <select id={`${fieldId(`${p}.abilities.${name}`)}-wire`} className="dz-sl" defaultValue=""
                  onChange={e => {
                    const aid = e.target.value
                    if (!aid) return
                    update(d => ({ ...d, actions: d.actions.map(a => {
                      if (a.id !== aid) return a
                      const prm = (a.params ?? [])[0]?.name ?? 'card'
                      const line = `run(${prm}, "${name}");`
                      return typeof a.effect === 'string' ? { ...a, effect: `${a.effect.trim()}\n${line}`.trim() } : a
                    }) }))
                    setSaid(`${aid} now runs ${name} for the piece that was chosen.`)
                    e.target.value = ''
                  }}>
                  <option value="">Choose an action{'\u2026'}</option>
                  {actionsWithPiece.map(a => <option key={a.id} value={a.id} disabled={typeof a.effect !== 'string'}>{a.label || a.id}{typeof a.effect !== 'string' ? ' (edit it as blocks)' : ''}</option>)}
                </select>
              </div>
            )}
            {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => edit(s => { const n = { ...abilities }; delete n[name]; return clean({ ...s, abilities: n }) })}>Remove this power<span className="sr-only">: {name}</span></button>}
          </section>
        )
      })}

      {rules.map((r, k) => {
        const rp = `${p}.rules[${k}]`
        const setRule = (n: PieceRuleDef): void => edit(s => ({ ...s, rules: (s.rules ?? []).map((x, j) => (j === k ? n : x)) }))
        const check = r.on === 'check'
        const ev = r.on === 'acted' ? ['me', 'action'] : r.on === 'check' ? ['me', 'action'] : r.on === 'moved' ? ['piece', 'from', 'to'] : []
        const renv: Env = baseEnv(def, { events: ['self', ...ev], pieceVars: ['self', ...(ev.includes('piece') ? ['piece'] : [])] })
        return (
          <section key={`r-${k}`} className="dz-card dz-power" aria-label={`Power: ${check ? 'others may not' : 'happens when'} ${r.action ?? 'anything'}`}>
            <h4 className="dz-card-label">{check ? 'While it is in play, it stops an action' : 'While it is in play, this happens'}</h4>
            <div className="dz-sl-row">
              {!check && (
                <>
                  <label htmlFor={`${fieldId(rp)}-on`}>When</label>
                  <select id={`${fieldId(rp)}-on`} className="dz-sl" value={r.on} disabled={readOnly} onChange={e => { const n = { ...r, on: e.target.value as PieceRuleDef['on'] }; delete n.action; setRule(n) }}>
                    <option value="acted">a player does an action</option>
                    <option value="turn">the turn passes</option>
                    <option value="moved">a piece moves</option>
                    <option value="always">something is true</option>
                  </select>
                </>
              )}
              {(r.on === 'acted' || check) && (
                <>
                  <label htmlFor={`${fieldId(rp)}-action`}>{check ? 'The action' : 'Which action'}</label>
                  <select id={`${fieldId(rp)}-action`} className="dz-sl" value={r.action ?? ''} disabled={readOnly} onChange={e => setRule({ ...r, action: e.target.value || undefined })}>
                    <option value="">Any action</option>
                    {def.actions.map(a => <option key={a.id} value={a.id}>{a.label || a.id}</option>)}
                  </select>
                </>
              )}
            </div>
            <CondCard path={`${rp}.if`} label={check ? 'Refuse it when' : 'Only if'} optional={!check} env={renv} ro={readOnly} value={r.if}
              hint={check ? undefined : 'Leave empty to happen every time.'} onChange={v => setRule({ ...r, if: v })} />
            {check
              ? (
                <div className="dz-field">
                  <label className="dz-label" htmlFor={`${fieldId(rp)}-deny`}>Message shown when it is refused</label>
                  <input id={`${fieldId(rp)}-deny`} type="text" value={r.deny ?? ''} disabled={readOnly}
                    onChange={e => setRule({ ...r, deny: e.target.value })} />
                </div>
              )
              : <ScriptCard path={`${rp}.do`} label="Then" env={renv} ro={readOnly} value={r.do} onChange={v => setRule({ ...r, do: v ?? [] })} />}
            {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => edit(s => clean({ ...s, rules: (s.rules ?? []).filter((_, j) => j !== k) }))}>Remove this power<span className="sr-only">: {r.id}</span></button>}
          </section>
        )
      })}

      {rules.length + Object.keys(modifiers).length > 0 && (
        <p className="dz-hint">
          {liveHere.length > 0
            ? `These only work while ${set.id} is in: ${liveHere.join(', ')}. Choose where in the place's own settings (Live).`
            : `These only work while ${set.id} is in a place marked as live. No place is marked yet. Open a place and tick Live.`}
        </p>
      )}
      <DiagnosticList items={diags.filter(d => /abilities|rules|modifiers/.test(d.path))} />

      {!readOnly && (
        <div className="dz-field dz-addpower">
          <label className="dz-label" htmlFor={`${fieldId(`${p}.powers`)}-pick`}>Give it a power</label>
          <select id={`${fieldId(`${p}.powers`)}-pick`} value={choice} onChange={e => setChoice(e.target.value)} aria-describedby={`${fieldId(`${p}.powers`)}-desc`}>
            {list.map(t => <option key={t.id} value={t.id} disabled={!!t.disabled}>{t.title}{t.disabled ? ' (not yet)' : ''}</option>)}
          </select>
          <p id={`${fieldId(`${p}.powers`)}-desc`} className="dz-hint">{list.find(t => t.id === choice)?.disabled ?? list.find(t => t.id === choice)?.description}</p>
          <button type="button" className="btn btn-primary btn-sm dz-tap" disabled={!!list.find(t => t.id === choice)?.disabled} onClick={add}>Add this power</button>
          {said && <p className="dz-hint" role="status">{said}</p>}
        </div>
      )}
    </section>
  )
}
