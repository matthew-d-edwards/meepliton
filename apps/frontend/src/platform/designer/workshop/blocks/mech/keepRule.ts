// What the "keep drawing" rule is made of, kept apart from the block so the end that follows it can read it without pulling in the whole library.
import type { BuilderBlock, GameDefinition } from '../../../../../engine/types'
import { andJoin, bin, isSomething, ref } from '../../sentence/ast'
import { validBlocks } from '../blockRead'

export const KEEP = 'mech.keep'

/** The keep block that fills a place, if there is one. */
export const keepOf = (d: GameDefinition, to: string): BuilderBlock | undefined => validBlocks(d).find(b => b.kind === KEEP && b.set.to === to)

/** Nobody is left to act: every player is done. */
export const nobodyActs = (): ReturnType<typeof bin> => bin('==', ref('current'), null)
/** There is more to draw: the total is under the number and the pile has something. */
export const wantsMore = (from: string, n: number, total: string): ReturnType<typeof bin> => andJoin([bin('<', ref(total), n), isSomething(ref(from))]) as ReturnType<typeof bin>

