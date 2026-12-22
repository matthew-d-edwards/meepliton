// "Who sees": whose a place container is and who sees its pieces, its counts and its values (format reference, 32.2 and 33.2).
// One "Seen by" control answers the same question for a place, how many it holds and each value.
import type { ReactNode } from 'react'
import type { ValueVisibility, ZoneScope, ZoneVisibility } from '../../../../engine/types'
import { Group, Seg } from './controls'

export type Whose = ZoneScope
export type Seen = ZoneVisibility

/** Moving to a shared container takes "owner" with it: nobody owns the pieces. */
export const seenAfterWhose = (whose: Whose, seen: Seen): Seen => (whose === 'shared' && seen === 'owner' ? 'public' : seen)
export const countsAfterWhose = (whose: Whose, counts: ValueVisibility): ValueVisibility => (whose === 'shared' && counts === 'owner' ? 'public' : counts)

/** Seen by: everyone, only the owner, or nobody. `canOwn` says whether there is an owner to mean (a shared thing has none). */
export function SeenBy({ label = 'Seen by', name, seen, canOwn, disabled, onSeen }: { label?: string; name?: string; seen: ValueVisibility; canOwn: boolean; disabled?: boolean; onSeen: (v: ValueVisibility) => void }) {
  return (
    <Seg<ValueVisibility> label={label} name={name} value={seen} disabled={disabled}
      options={[{ value: 'public', label: 'All' }, ...(canOwn || seen === 'owner' ? [{ value: 'owner' as const, label: 'Owner' }] : []), { value: 'hidden', label: 'None' }]}
      onChange={onSeen} />
  )
}

export function WhoSees({ whose, seen, counts, disabled, onWhose, onSeen, onCounts, children, name }: {
  children?: ReactNode; /** What it is called, so "Seen by" is said from the owner's side: "Each player's Hand is seen by". */ name?: string; whose: Whose; seen: Seen; counts?: ValueVisibility; disabled: boolean
  onWhose: (v: Whose) => void; onSeen: (v: Seen) => void; onCounts?: (v: ValueVisibility) => void
}) {
  return (
    <Group title="Who sees">
      <Seg label="Whose" value={whose} disabled={disabled} options={[{ value: 'shared', label: 'Shared' }, { value: 'player', label: 'Each player' }]} onChange={onWhose} />
      <Seg<Seen> label={name ? `${whose === 'player' ? `Each player\u2019s ${name}` : name} is seen by` : 'Seen by'} value={seen} disabled={disabled}
        options={[{ value: 'public', label: 'Everyone' }, ...(whose === 'player' || seen === 'owner' ? [{ value: 'owner' as const, label: 'Only them' }] : []), { value: 'top', label: 'Top only' }, { value: 'hidden', label: 'Nobody' }]}
        onChange={onSeen} />
      {onCounts && <SeenBy label="Who sees how many" seen={counts ?? 'public'} canOwn={whose === 'player'} disabled={disabled} onSeen={onCounts} />}
      {children}
    </Group>
  )
}
