// The block kinds. One entry per tile; adding a mechanic is adding a file under `mech/` and listing it here.
import { END_KINDS } from './mech/end'
import { PLACE_KINDS } from './mech/place'
import { WINNER_KINDS } from './mech/winner'
import { VERB_KINDS } from './mech/verbs'
import { MECH_KINDS } from './mech'
import type { BlockGroup, BlockKind } from './types'

export const BLOCK_KINDS: BlockKind[] = [...END_KINDS, ...WINNER_KINDS, ...PLACE_KINDS, ...VERB_KINDS, ...MECH_KINDS]

export const kindOf = (kind: string): BlockKind | undefined => BLOCK_KINDS.find(k => k.kind === kind)
export const kindsIn = (group: BlockGroup): BlockKind[] => BLOCK_KINDS.filter(k => k.group === group)
