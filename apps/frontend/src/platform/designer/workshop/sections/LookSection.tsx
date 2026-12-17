import { LookTab } from '../../tabs/LookTab'
import type { ArtRequest } from '../ctx'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'

const TOOLS: { title: string; hint: string; req: ArtRequest }[] = [
  { title: 'Art library', hint: 'Add, rename and replace pictures; cut sheets.', req: { kind: 'library' } },
  { title: 'Pictures for pieces', hint: 'Plain, picture with name, or full picture.', req: { kind: 'faces' } },
  { title: 'Sheets for pieces', hint: 'A different picture for each piece.', req: { kind: 'sheetUse' } },
  { title: 'Picture boards', hint: 'Place spaces by hand on a picture.', req: { kind: 'board' } },
  { title: 'Mats for places', hint: 'A picture behind a place.', req: { kind: 'mat' } },
  { title: 'Icons', hint: 'Pictures for values and words.', req: { kind: 'icons' } },
  { title: 'Table and colours', hint: 'Background picture and colours.', req: { kind: 'look' } },
]

/** Look: art, faces, colours and icons. (Stub: step 8 builds the tiles and the empty state.) */
export function LookSection({ section, def, update, openArt }: SectionProps) {
  return (
    <>
      <SectionHeader section={section} />
      <div className="dz-section-body dz-narrow">
        <ul className="dz-tiles" aria-label="Art tools">
          {TOOLS.map(t => (
            <li key={t.title}>
              <button type="button" className="dz-tile dz-tap" onClick={() => openArt(t.req)}>
                <span className="dz-tile-title">{t.title}</span>
                <span className="dz-tile-hint">{t.hint}</span>
              </button>
            </li>
          ))}
        </ul>
        <LookTab def={def} update={update} />
      </div>
    </>
  )
}
