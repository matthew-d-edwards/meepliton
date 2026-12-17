// Look: tiles that open the art tools aimed at this one thing. Nothing else lives here.
import type { ArtRequest } from '../ctx'
import { useWorkshop } from '../ctx'
import { Group, Tile, Tiles } from './controls'

export interface LookTile { label: string; title: string; req: ArtRequest }

export function LookTab({ tiles }: { tiles: LookTile[] }) {
  const ws = useWorkshop()
  return (
    <Group>
      <Tiles label="Look">
        {tiles.map(t => <Tile key={t.label} label={t.label} title={t.title} disabled={ws.readOnly} onClick={() => ws.openArt(t.req)} />)}
      </Tiles>
    </Group>
  )
}
