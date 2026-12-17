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
      <div className="dz-basics-row">
        <TextField path="meta.name" label="Name" value={def.meta.name} onChange={v => set({ name: v })} />
        <NumberField path="meta.minPlayers" label="Min players" min={1} max={8} value={def.meta.minPlayers} onChange={v => set({ minPlayers: v })} />
        <NumberField path="meta.maxPlayers" label="Max players" min={1} max={8} value={def.meta.maxPlayers} onChange={v => set({ maxPlayers: v })} />
      </div>
      <TextAreaField path="meta.description" label="Description" value={def.meta.description} onChange={v => set({ description: v })} />
      {bad && <p className="dz-diag dz-diag-error"><span aria-hidden="true">{'\u2716'} </span>Error: The fewest players cannot be more than the most players.</p>}
      <SegField
        path="meta.teams"
        label="Teams"
        readOnly={readOnly}
        value={def.meta.teams ?? 'none'}
        options={[
          { value: 'none', label: 'No teams' },
          { value: 'seatParity', label: 'By seat (1, 3 vs 2, 4)' },
        ]}
        onChange={v => set({ teams: v })}
      />
    </div>
  )
}
