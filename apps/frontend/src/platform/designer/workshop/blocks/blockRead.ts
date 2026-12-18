// Reading the block notes of a definition that may have been pasted in by hand: a block that is not an object with an id, a kind,
// its settings and what it owns is ignored, so a typo in the JSON tab cannot stop the Workshop from opening.
import type { BuilderBlock, GameDefinition } from '../../../../engine/types'

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)

export function isBlock(b: unknown): b is BuilderBlock {
  return isObject(b) && typeof b['id'] === 'string' && typeof b['kind'] === 'string' && isObject(b['set']) && isObject(b['owns'])
}

/** The well-formed blocks of the definition, in order. */
export function validBlocks(def: GameDefinition): BuilderBlock[] {
  const all: unknown = (def.builder as { blocks?: unknown } | undefined)?.blocks
  return Array.isArray(all) ? all.filter(isBlock) : []
}
