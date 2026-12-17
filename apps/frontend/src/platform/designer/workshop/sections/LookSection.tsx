import type { ReactNode } from 'react'
import type { GameDefinition } from '../../../../engine/types'
import { LookTab } from '../../tabs/LookTab'
import { assetUrl } from '../../api'
import type { ArtRequest } from '../ctx'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'
import './start-look-share.css'

/** The picture an asset reference points at (`name` or `name#cell`), or null. */
function pic(def: GameDefinition, ref: string | undefined): string | null {
  if (!ref) return null
  const name = ref.split('#')[0]
  const a = (def.assets ?? []).find(x => x.name === name)
  return a ? assetUrl(a.id) : null
}

function Thumbs({ urls }: { urls: string[] }) {
  if (urls.length === 0) return <span className="dz-slw-thumb dz-slw-empty" />
  return <span className="dz-slw-thumbs">{urls.slice(0, 4).map((u, i) => <img key={i} src={u} alt="" className="dz-slw-img" />)}</span>
}

interface Tile { id: string; title: string; hint: string; req: ArtRequest; preview: ReactNode }

/** Look: art library, faces, colours, icons, backgrounds and mats, each a card (a thumbnail and a name) that opens the existing dialog. */
export function LookSection({ section, def, update, openArt, readOnly, isExample, goSection, table }: SectionProps) {
  const assets = def.assets ?? []
  const theme = def.style?.theme ?? {}
  const sheets = assets.filter(a => a.sheet)
  const iconUrls = Object.values(def.style?.icons ?? {}).map(r => pic(def, r)).filter((u): u is string => !!u)
  const boardUrls = Object.values(def.style?.boards ?? {}).map(b => pic(def, b.image)).filter((u): u is string => !!u)
  const matUrls = Object.values(def.style?.zones ?? {}).map(z => pic(def, z.image)).filter((u): u is string => !!u)
  const bg = pic(def, def.style?.backgroundImage)
  const swatches = [theme.background, theme.surface, theme.accent, theme.cardFace].filter((c): c is string => !!c)

  const tiles: Tile[] = [
    { id: 'library', title: 'Pictures', hint: 'Add, rename and replace pictures. You can also drop pictures anywhere on this page.', req: { kind: 'library' },
      preview: <Thumbs urls={assets.map(a => assetUrl(a.id))} /> },
    { id: 'faces', title: 'Faces', hint: 'Plain, a picture with the name, or a full picture.', req: { kind: 'faces' },
      preview: <span className="dz-slw-thumb dz-slw-face" style={{ background: theme.cardFace ?? 'var(--surface-float)', color: theme.cardText ?? 'var(--text-bright)' }}>Aa</span> },
    { id: 'sheets', title: 'Sheets', hint: 'Give each piece its own part of a picture sheet.', req: { kind: 'sheetUse' },
      preview: <Thumbs urls={sheets.map(a => assetUrl(a.id))} /> },
    { id: 'colours', title: 'Colours', hint: 'Pick the table colours, or take them from a picture.', req: { kind: 'look' },
      preview: swatches.length ? <span className="dz-slw-swatches">{swatches.map((c, i) => <span key={i} className="dz-slw-swatch" style={{ background: c }} />)}</span> : <Thumbs urls={[]} /> },
    { id: 'background', title: 'Background', hint: 'A picture behind the table.', req: { kind: 'look' },
      preview: <Thumbs urls={bg ? [bg] : []} /> },
    { id: 'icons', title: 'Icons', hint: 'Small pictures for values and words.', req: { kind: 'icons' },
      preview: <Thumbs urls={iconUrls} /> },
    { id: 'boards', title: 'Boards', hint: 'Place spaces by hand on a picture.', req: { kind: 'board' },
      preview: <Thumbs urls={boardUrls} /> },
    { id: 'mats', title: 'Mats', hint: 'A picture behind a place, like a deck mat.', req: { kind: 'mat' },
      preview: <Thumbs urls={matUrls} /> },
  ]

  return (
    <>
      <SectionHeader section={section}>
        <button type="button" className="dz-quiet" title="Move things around on the table" disabled={readOnly} onClick={() => { table.setArranging(true); goSection('board') }}>Arrange table</button>
      </SectionHeader>
      <div className="dz-slw dz-slw-wide">
        {readOnly && <p className="dz-slw-note" role="note">{isExample ? 'Example \u2014 make a copy to edit.' : 'Read only.'}</p>}
        <ul className="dz-slw-cards dz-slw-looks" aria-label="Art tools">
          {tiles.map(t => (
            <li key={t.id}>
              <button type="button" className="dz-slw-card dz-tap" data-look={t.id} title={t.hint} onClick={() => openArt(t.req)}>
                <span className="dz-slw-preview" aria-hidden="true">{t.preview}</span>
                <span className="dz-slw-card-title">{t.title}</span>
              </button>
            </li>
          ))}
        </ul>
        <details className="dz-panel dz-slw-more">
          <summary>Fine tuning</summary>
          <LookTab def={def} update={update} />
        </details>
      </div>
    </>
  )
}
