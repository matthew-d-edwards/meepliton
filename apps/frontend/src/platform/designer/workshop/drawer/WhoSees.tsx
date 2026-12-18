// "Who sees": whose a place container is and who sees its pieces. The same two controls for a zone and for a board (format reference, 32.2).
import type { ReactNode } from 'react'
import type { ZoneScope, ZoneVisibility } from '../../../../engine/types'
import { Group, Seg } from './controls'

export type Whose = ZoneScope
export type Seen = ZoneVisibility

/** Moving to a shared container takes "owner" with it: nobody owns the pieces. */
export const seenAfterWhose = (whose: Whose, seen: Seen): Seen => (whose === 'shared' && seen === 'owner' ? 'public' : seen)

export function WhoSees({ whose, seen, disabled, onWhose, onSeen, children }: { children?: ReactNode; whose: Whose; seen: Seen; disabled: boolean; onWhose: (v: Whose) => void; onSeen: (v: Seen) => void }) {
  return (
    <Group title="Who sees">
      <Seg label="Whose" value={whose} disabled={disabled} options={[{ value: 'shared', label: 'Shared' }, { value: 'player', label: 'Each player' }]} onChange={onWhose} />
      <Seg<Seen> label="Seen by" value={seen} disabled={disabled}
        options={[{ value: 'public', label: 'All' }, { value: 'owner', label: 'Owner', disabled: whose === 'shared' }, { value: 'top', label: 'Top only' }, { value: 'hidden', label: 'None' }]}
        onChange={onSeen} />
      {children}
    </Group>
  )
}
