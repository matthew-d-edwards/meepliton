// A value: its form (as it was) with the old menu's rule makers as short tiles: When, Ends, Change when, Icon.
import type { GameDefinition } from '../../../../engine/types'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import { ValueSentenceView } from '../RuleCards'
import { Group, Pick, Tile, Tiles } from './controls'
import { WhenRow } from './WhenRow'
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
          <WhenRow thing={{ kind: 'value', id: v.id }} />
          {per && (
            <Group title="Ends the game">
              <Tiles label="Ends the game">
                <Tile label="First to" title="First to reach a number wins" onClick={() => edit.run('First to reach a number wins', d => C.firstToReach(d, v.id))} />
                <Tile label="Final score" title="Use it as the final score" onClick={() => edit.run('Use it as the final score', d => C.usePieceAsScore(d, v.id))} />
              </Tiles>
            </Group>
          )}
          <Group title="Changes">
            <Pick label="Change when" value="" options={[
              { value: '', label: 'Choose...' },
              { value: 'acted', label: 'An action' },
              { value: 'turn', label: 'The turn passes' },
              { value: 'moved', label: 'A piece moves', disabled: per },
            ]} onChange={w => { if (w) edit.run('Change it when', d => C.changeValueWhen(d, v.id, w as 'acted' | 'turn' | 'moved')) }} />
            <Tiles label="Look"><Tile label="Icon" title="A small picture beside its number" onClick={() => ws.openArt({ kind: 'icons', valueId: v.id })} /></Tiles>
          </Group>
        </>
      )}
    </>
  )
}
