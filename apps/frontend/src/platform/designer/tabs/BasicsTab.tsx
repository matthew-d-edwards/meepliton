import type { GameDefinition } from '../../../engine/types'
import { NumberField, SegField, TextAreaField, TextField } from '../fields'
import { useDesigner } from '../context'

interface Props { def: GameDefinition; update: (fn: (d: GameDefinition) => GameDefinition) => void }

export function BasicsTab({ def, update }: Props) {
  const { readOnly } = useDesigner()
  const set = (patch: Partial<GameDefinition['meta']>): void => update(d => ({ ...d, meta: { ...d.meta, ...patch } }))
  const bad = def.meta.minPlayers > def.meta.maxPlayers
  return (
    <div className="dz-form">
      <div className="dz-grid-2">
        <TextField path="meta.name" label="Game name" value={def.meta.name} onChange={v => set({ name: v })} />
        <div className="dz-summary" aria-label="Summary">
          <span className="dz-summary-label">Players</span>
          <span className="dz-summary-value">{def.meta.minPlayers}{'\u2013'}{def.meta.maxPlayers}</span>
        </div>
      </div>
      <TextAreaField path="meta.description" label="Short description" hint="Shown to players when they pick the game." value={def.meta.description} onChange={v => set({ description: v })} />
      <div className="dz-grid-2">
        <NumberField path="meta.minPlayers" label="Fewest players" min={1} max={8} value={def.meta.minPlayers} onChange={v => set({ minPlayers: v })} />
        <NumberField path="meta.maxPlayers" label="Most players" min={1} max={8} value={def.meta.maxPlayers} onChange={v => set({ maxPlayers: v })} />
      </div>
      {bad && <p className="dz-diag dz-diag-error"><span aria-hidden="true">{'\u2716'} </span>Error: The fewest players cannot be more than the most players.</p>}
      <SegField
        path="meta.teams"
        label="Teams"
        readOnly={readOnly}
        value={def.meta.teams ?? 'none'}
        options={[
          { value: 'none', label: 'No teams' },
          { value: 'seatParity', label: 'Teams by seat (1 and 3 vs 2 and 4)' },
        ]}
        onChange={v => set({ teams: v })}
      />
    </div>
  )
}
