// A value: its form (as it was) with the old menu's rule makers as short tiles: When, Ends, Change when, Icon.
import type { GameDefinition } from '../../../../engine/types'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import { ValueSentenceView } from '../RuleCards'
import { Group, Pick, Tile, Tiles } from './controls'
import { useEdit } from './useEdit'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

export function ValueDetails({ def, index: i, update }: { def: GameDefinition; index: number; update: Update }) {
  const ws = useWorkshop()
  const edit = useEdit()
  const v = def.vars[i]
  const per = v.scope === 'player'
  const ro = ws.readOnly
  return (
    <>
      <ValueSentenceView def={def} index={i} update={update} readOnly={ro} />
      {!ro && (
        <>
          <Group title="Changes">
            <Pick label="Change when" value="" options={[
              { value: '', label: 'Choose...' },
              { value: 'acted', label: 'An action' },
              { value: 'turn', label: 'The turn passes' },
              { value: 'moved', label: per ? 'A piece moves (game values only)' : 'A piece moves', disabled: per },
            ]} onChange={w => { if (w) edit.run('Change it when', d => C.changeValueWhen(d, v.id, w as 'acted' | 'turn' | 'moved')) }} />
            <Tiles label="Look"><Tile label="Icon" title="A small picture beside its number" onClick={() => ws.openArt({ kind: 'icons', valueId: v.id })} /></Tiles>
          </Group>
        </>
      )}
    </>
  )
}
