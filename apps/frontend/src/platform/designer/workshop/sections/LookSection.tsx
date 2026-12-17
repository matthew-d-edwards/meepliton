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

function Thumbs({ urls, empty }: { urls: string[]; empty: string }) {
  if (urls.length === 0) return <span className="dz-slw-thumb dz-slw-empty">{empty}</span>
  return <span className="dz-slw-thumbs">{urls.slice(0, 4).map((u, i) => <img key={i} src={u} alt="" className="dz-slw-img" />)}</span>
}

interface Tile { id: string; title: string; hint: string; req: ArtRequest; preview: ReactNode }

/** Look: art library, faces, colours, icons, backgrounds and mats, each a large card that opens the existing dialog. */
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
    { id: 'library', title: 'Art library', hint: assets.length === 0 ? 'Add the pictures your game can use.' : `${assets.length} ${assets.length === 1 ? 'picture' : 'pictures'}. Add, rename and replace them.`, req: { kind: 'library' },
      preview: <Thumbs urls={assets.map(a => assetUrl(a.id))} empty="No pictures yet" /> },
    { id: 'faces', title: 'Faces for pieces', hint: 'Plain, a picture with the name, or a full picture.', req: { kind: 'faces' },
      preview: <span className="dz-slw-thumb dz-slw-face" style={{ background: theme.cardFace ?? 'var(--surface-float)', color: theme.cardText ?? 'var(--text-bright)' }}>Aa</span> },
    { id: 'sheets', title: 'Picture sheets', hint: sheets.length ? 'Give each piece its own part of a sheet.' : 'Cut one picture into many pieces.', req: { kind: 'sheetUse' },
      preview: <Thumbs urls={sheets.map(a => assetUrl(a.id))} empty="No sheets yet" /> },
    { id: 'colours', title: 'Colours and "Match my art"', hint: 'Pick the table colours, or take them from a picture.', req: { kind: 'look' },
      preview: swatches.length ? <span className="dz-slw-swatches">{swatches.map((c, i) => <span key={i} className="dz-slw-swatch" style={{ background: c }} />)}</span> : <span className="dz-slw-thumb dz-slw-empty">Standard colours</span> },
    { id: 'background', title: 'Table background', hint: bg ? 'A picture behind the table.' : 'Put a picture behind the table.', req: { kind: 'look' },
      preview: <Thumbs urls={bg ? [bg] : []} empty="Plain background" /> },
    { id: 'icons', title: 'Icons', hint: 'Small pictures for values and words.', req: { kind: 'icons' },
      preview: <Thumbs urls={iconUrls} empty="No icons yet" /> },
    { id: 'boards', title: 'Picture boards', hint: 'Place spaces by hand on a picture.', req: { kind: 'board' },
      preview: <Thumbs urls={boardUrls} empty="No picture boards" /> },
    { id: 'mats', title: 'Mats for places', hint: 'A picture behind a place, like a deck mat.', req: { kind: 'mat' },
      preview: <Thumbs urls={matUrls} empty="No mats yet" /> },
  ]

  return (
    <>
      <SectionHeader section={section} />
      <div className="dz-slw dz-slw-wide">
        {readOnly && <p className="dz-slw-note" role="note">{isExample ? 'This is an example \u2014 make a copy to change it. You can still look at the art.' : 'You can look at this game, but not change it.'}</p>}
        {assets.length === 0 && (
          <section className="dz-panel" aria-labelledby="dz-look-empty">
            <h3 id="dz-look-empty" className="dz-panel-title">No pictures yet</h3>
            <p>Drop pictures anywhere on this page, or add them to the art library. Then give them to pieces, the table and places.</p>
            <div><button type="button" className="dz-quiet" onClick={() => openArt({ kind: 'library' })}>Add pictures</button></div>
          </section>
        )}
        <ul className="dz-slw-cards dz-slw-looks" aria-label="Art tools">
          {tiles.map(t => (
            <li key={t.id}>
              <button type="button" className="dz-slw-card dz-tap" data-look={t.id} onClick={() => openArt(t.req)}>
                <span className="dz-slw-preview" aria-hidden="true">{t.preview}</span>
                <span className="dz-slw-card-title">{t.title}</span>
                <span className="dz-slw-card-sum">{t.hint}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="dz-hint">Want to move things around on the table?{' '}
          <button type="button" className="dz-slw-inline" onClick={() => { table.setArranging(true); goSection('board') }}>Arrange the table in Board &amp; pieces</button>.
        </p>
        <section className="dz-panel" aria-labelledby="dz-look-more">
          <h3 id="dz-look-more" className="dz-panel-title">How pieces look</h3>
          <p className="dz-hint">Fine control over cards, colours and the status line.</p>
          <LookTab def={def} update={update} />
        </section>
      </div>
    </>
  )
}
