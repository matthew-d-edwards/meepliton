// A value: its form (as it was) and a tile for its icon.
import type { GameDefinition } from '../../../../engine/types'
import { useWorkshop } from '../ctx'
import { ValueSentenceView } from '../RuleCards'
import { Tile, Tiles } from './controls'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

export function ValueDetails({ def, index: i, update }: { def: GameDefinition; index: number; update: Update }) {
  const ws = useWorkshop()
  const v = def.vars[i]
  return (
    <>
      <ValueSentenceView def={def} index={i} update={update} readOnly={ws.readOnly} />
      {!ws.readOnly && <Tiles label="Look"><Tile label="Icon" title="A small picture beside its number" onClick={() => ws.openArt({ kind: 'icons', valueId: v.id })} /></Tiles>}
    </>
  )
}
