import { useEffect, useRef, useState } from 'react'
import type { Expr, GameDefinition, ThemeDef, ThemeFont } from '../../../engine/types'
import { CheckField, SelectField } from '../fields'
import { ExprSlot } from '../slots/RuleSlot'
import { useDesigner, fieldId } from '../context'
import { DiagnosticList, Field, Section } from '../ui'
import { useFieldDiagnostics } from '../context'
import { ArtManager, AssetPicker } from './ArtManager'
import { PartsPreview } from './PartsPreview'
import { LambdaField } from '../slots/LambdaField'
import { FormulaCard } from '../workshop/sentence/Cards'
import { baseEnv } from '../workshop/sentence/env'

/** A value shown in the game (text on a piece, a colour, the status line) as a sentence: words, values put in, "if ... otherwise ...". */
function LookFormula({ def, whose, path, label, value, hint, starter, onChange }: { def: GameDefinition; whose: 'card' | 'link' | null; path: string; label: string; value: Expr | undefined; hint: string; starter: Expr; onChange: (v: Expr | undefined) => void }) {
  const env = baseEnv(def, { pieceVars: whose ? [whose] : [] })
  return <FormulaCard path={path} label={label} hint={hint} env={env} ro={false} value={value} onChange={onChange} emptyHint="Not set." setLabel="Set this" starter={starter} />
}

interface Props { def: GameDefinition; update: (fn: (d: GameDefinition) => GameDefinition) => void }

const PALETTE = ['red', 'dark', 'blue', 'green', 'gold', 'plain'] as const
const PRESETS: { value: string; label: string; outline: 'rect' | 'round'; aspect: number }[] = [
  { value: 'card', label: 'Card (rectangle, taller than wide)', outline: 'rect', aspect: 70 },
  { value: 'disc', label: 'Disc (round)', outline: 'round', aspect: 100 },
  { value: 'tile', label: 'Tile (rectangle, twice as wide as tall)', outline: 'rect', aspect: 200 },
  { value: 'square', label: 'Square', outline: 'rect', aspect: 100 },
]
const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

type ColourKey = Exclude<keyof ThemeDef, 'font'>
const COLOURS: { key: ColourKey; label: string }[] = [
  { key: 'background', label: 'Table background' },
  { key: 'surface', label: 'Panels' },
  { key: 'text', label: 'Text' },
  { key: 'accent', label: 'Highlights' },
  { key: 'cardFace', label: 'Card face' },
  { key: 'cardText', label: 'Card text' },
  { key: 'cardBack', label: 'Card back' },
]
const FONTS: { value: ThemeFont; label: string }[] = [
  { value: 'sans', label: 'Clean (sans-serif)' },
  { value: 'serif', label: 'Classic (serif)' },
  { value: 'mono', label: 'Typewriter (monospace)' },
  { value: 'display', label: 'Futuristic (display)' },
]

function toPickerValue(hex: string | undefined): string {
  if (!hex || !HEX.test(hex)) return '#000000'
  return hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex.toLowerCase()
}

function ColourField({ colour, label, value, onChange, readOnly }: {
  colour: ColourKey; label: string; value: string | undefined; onChange: (v: string | undefined) => void; readOnly: boolean
}) {
  const path = `style.theme.${colour}`
  const diags = useFieldDiagnostics(path)
  const id = fieldId(path)
  const [draft, setDraft] = useState(value ?? '')
  useEffect(() => { setDraft(value ?? '') }, [value])
  const bad = draft !== '' && !HEX.test(draft)
  return (
    <div className="dz-field dz-colour">
      <label className="dz-label" htmlFor={id}>{label}</label>
      <div className="dz-colour-row">
        <input type="color" className="dz-colour-picker" aria-label={`${label} colour picker`} value={toPickerValue(value)} disabled={readOnly} onChange={e => onChange(e.target.value)} />
        <input id={id} type="text" value={draft} placeholder="Platform default" readOnly={readOnly} spellCheck={false} autoComplete="off"
          aria-invalid={bad || undefined}
          onChange={e => { setDraft(e.target.value); if (HEX.test(e.target.value)) onChange(e.target.value); else if (e.target.value === '') onChange(undefined) }} />
        {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={value === undefined} title={value === undefined ? 'Already the default' : undefined} onClick={() => onChange(undefined)} aria-label={value === undefined ? `Reset ${label} (already the default)` : `Reset ${label} to platform default`}>Reset</button>}
      </div>
      {bad && <p className="dz-diag dz-diag-error"><span aria-hidden="true">{'\u2716'} </span>Error: Use a colour like #1a2b3c.</p>}
      <DiagnosticList items={diags} />
    </div>
  )
}

function ThemePreview({ theme }: { theme: ThemeDef }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const map: Record<string, string | undefined> = {
      '--pv-bg': theme.background, '--pv-surface': theme.surface, '--pv-text': theme.text, '--pv-accent': theme.accent,
      '--pv-face': theme.cardFace, '--pv-card-text': theme.cardText, '--pv-back': theme.cardBack,
    }
    for (const [k, v] of Object.entries(map)) {
      if (v && HEX.test(v)) el.style.setProperty(k, v); else el.style.removeProperty(k)
    }
  }, [theme])
  return (
    <div ref={ref} className={`dz-preview dz-preview-${theme.font ?? 'sans'}`} role="img" aria-label="Preview of your colours: a card, a card back and some text">
      <p className="dz-preview-text">Your turn</p>
      <div className="dz-preview-panel">
        <span className="dz-preview-accent">Score: 12</span>
        <div className="dz-preview-card">A of hearts</div>
        <div className="dz-preview-back" />
      </div>
    </div>
  )
}

export function LookTab({ def, update }: Props) {
  const { readOnly } = useDesigner()
  const view = def.view ?? {}
  const style = def.style ?? {}
  const theme = style.theme ?? {}
  const assets = def.assets ?? []
  const boards = def.boards ?? []
  const themeDiags = useFieldDiagnostics('style.theme')
  const setView = (patch: Partial<NonNullable<GameDefinition['view']>>): void => update(d => ({ ...d, view: { ...(d.view ?? {}), ...patch } }))
  const setCard = (patch: NonNullable<NonNullable<GameDefinition['view']>['card']>): void => {
    const next = { ...(view.card ?? {}), ...patch }
    for (const k of Object.keys(next) as (keyof typeof next)[]) if (next[k] === undefined) delete next[k]
    setView({ card: next })
  }
  const setLinkLook = (patch: { color?: Expr; label?: Expr }): void => {
    const next = { ...(view.link ?? {}), ...patch }
    for (const k of Object.keys(next) as (keyof typeof next)[]) if (next[k] === undefined) delete next[k]
    setView({ link: next })
  }
  const drawsLinks = boards.some(b => b.drawLinks)
  const applyPreset = (name: string): void => {
    const preset = PRESETS.find(x => x.value === name)
    if (!preset) return
    setCard({ outline: { op: 'lit', value: preset.outline }, aspect: preset.aspect, shape: undefined })
  }
  const setStyle = (patch: Partial<NonNullable<GameDefinition['style']>>): void => update(d => ({ ...d, style: { ...(d.style ?? {}), ...patch } }))
  const setTheme = (patch: Partial<ThemeDef>): void => {
    const next: ThemeDef = { ...theme, ...patch }
    for (const k of Object.keys(next) as (keyof ThemeDef)[]) if (next[k] === undefined) delete next[k]
    setStyle({ theme: next })
  }
  const setBoard = (id: string, patch: { image?: string | undefined; showGrid?: boolean }): void =>
    setStyle({ boards: { ...(style.boards ?? {}), [id]: { ...(style.boards?.[id] ?? {}), ...patch } } })

  return (
    <div className="dz-form">
      <Section title="Colours and font" hint="Give your game its own look. Leave a colour empty to use the platform default." paths={['style.theme']}>
        <div className="dz-grid-2">
          {COLOURS.map(c => (
            <ColourField key={c.key} colour={c.key} label={c.label} value={theme[c.key]} readOnly={readOnly} onChange={v => setTheme({ [c.key]: v })} />
          ))}
        </div>
        <SelectField path="style.theme.font" label="Font" value={theme.font ?? 'sans'} options={FONTS} onChange={v => setTheme({ font: v })} />
        <ThemePreview theme={theme} />
        <DiagnosticList items={themeDiags.filter(d => d.path === 'style.theme' || d.path === 'style')} />
      </Section>

      <Section title="Pictures" hint="Upload art for pieces, card backs, boards and the table. Every picture keeps its text label as a fallback and for screen readers." paths={['assets']}>
        <ArtManager def={def} update={update} />
      </Section>

      <Section title="Where pictures are used" paths={['style.backgroundImage', 'style.cardBackImage', 'style.boards']}>
        <Field path="style.backgroundImage" label="Table background">
          {a => <AssetPicker id={a.id} label="Table background" value={style.backgroundImage} assets={assets} readOnly={a.readOnly} describedBy={a.describedBy} onChange={v => setStyle({ backgroundImage: v })} />}
        </Field>
        <Field path="style.cardBackImage" label="Card back">
          {a => <AssetPicker id={a.id} label="Card back" value={style.cardBackImage} assets={assets} readOnly={a.readOnly} describedBy={a.describedBy} onChange={v => setStyle({ cardBackImage: v })} />}
        </Field>
        {boards.filter(b => b.id).map(b => (
          <div key={b.id} className="dz-subitem">
            <Field path={`style.boards.${b.id}.image`} label={`Board picture: ${b.label || b.id}`}>
              {a => <AssetPicker id={a.id} label={`Board picture for ${b.label || b.id}`} value={style.boards?.[b.id]?.image} assets={assets} readOnly={a.readOnly} describedBy={a.describedBy} onChange={v => setBoard(b.id, { image: v })} />}
            </Field>
            <CheckField path={`style.boards.${b.id}.showGrid`} label="Show grid lines" readOnly={readOnly} checked={style.boards?.[b.id]?.showGrid ?? true} onChange={v => setBoard(b.id, { showGrid: v })} />
          </div>
        ))}
      </Section>

      <Section title="How pieces look" hint="Each piece is drawn from these parts. In these rules the word card means the piece being drawn. Every part is optional." paths={['view.card']}>
        <SelectField
          path="view.card.preset"
          label="Start from a preset"
          hint="Fills in the outline and the proportions. You can change either one afterwards."
          value="" 
          options={[{ value: '', label: 'Choose a preset\u2026' }, ...PRESETS.map(x => ({ value: x.value, label: x.label }))]}
          onChange={applyPreset}
        />
        {view.card?.shape !== undefined && (
          <p className="dz-hint">This game still uses an older preset shape. Choose a preset above to replace it with an outline and proportions.</p>
        )}
        <LookFormula def={def} whose={'card'} starter={{ op: 'lit', value: '' }} path="view.card.label" label="Text on each piece" value={view.card?.label}
          hint="Always used as the fallback and for screen readers. Mix words with values of the piece, for example its rank, the words “of”, then its suit." onChange={v => setCard({ label: v })} />
        <LookFormula def={def} whose={'card'} starter={{ op: 'lit', value: 'plain' }} path="view.card.color" label="Colour" value={view.card?.color}
          hint="A colour name from the list below, or a hex colour such as #1a2b3c." onChange={v => setCard({ color: v })} />
        <ul className="dz-swatches" aria-label="Colours you can use">
          {PALETTE.map(c => (
            <li key={c} className="dz-swatch" data-color={c}><span className="dz-swatch-dot" aria-hidden="true" />{c}</li>
          ))}
        </ul>
        <LookFormula def={def} whose={'card'} starter={{ op: 'lit', value: '' }} path="view.card.image" label="Picture" value={view.card?.image}
          hint="The name of an uploaded picture. You can put a value of the piece into the name."
          onChange={v => setCard({ image: v })} />
        <LookFormula def={def} whose={'card'} starter={{ op: 'lit', value: 'rect' }} path="view.card.outline" label="Outline" value={view.card?.outline}
          hint="The word rect for a rectangle or round for a circle." onChange={v => setCard({ outline: v })} />
        <LookFormula def={def} whose={'card'} starter={100} path="view.card.aspect" label="Proportions" value={view.card?.aspect}
          hint="Width divided by height, times 100, as a whole number: 70 is card shaped, 100 is square or round, 200 is a wide tile."
          onChange={v => setCard({ aspect: v })} />
        <LookFormula def={def} whose={'card'} starter={0} path="view.card.rotation" label="Turn" value={view.card?.rotation}
          hint="Quarter turns clockwise: 0, 1, 2 or 3. This only changes how the piece is drawn."
          onChange={v => setCard({ rotation: v })} />
      </Section>

      <Section title="Faces made of many symbols" paths={['view.card.parts', 'view.card.partImage', 'view.card.partLabel']}
        hint="For pieces whose face shows a list of things, such as the symbols on a card. Give a list; the screen lays the parts out for you, and players can tap a part when an action asks them to choose it. Every part keeps its text label for screen readers.">
        <ExprSlot path="view.card.parts" label="List of parts on each piece" optional params={['card']} value={view.card?.parts}
          hint="Work out a list from the piece, for example: card.symbols. Leave empty for a face with no parts."
          onChange={v => setCard({ parts: v })} />
        {view.card?.parts !== undefined && view.card.parts !== '' && (
          <>
            <LambdaField path="view.card.partImage" label="Picture for each part" optional value={view.card?.partImage} param="part"
              paramHelp={'part is one value from the list. Give the name of an uploaded picture, for example: "sym-" + part. Leave empty to show text only.'}
              onChange={v => setCard({ partImage: v })} />
            <LambdaField path="view.card.partLabel" label="Text for each part" optional value={view.card?.partLabel} param="part"
              paramHelp="part is one value from the list. This is shown under the picture, and read out by screen readers. Leave empty to use the value itself."
              onChange={v => setCard({ partLabel: v })} />
            <PartsPreview def={def} />
          </>
        )}
      </Section>

      {drawsLinks && (
        <Section title="How links look" hint="Used for links that are drawn as lines. In these rules the word link means the link being drawn." paths={['view.link']}>
          <LookFormula def={def} whose={'link'} starter={{ op: 'lit', value: 'gray' }} path="view.link.color" label="Colour of a link" value={view.link?.color}
            hint="A colour name or hex colour, or gray." onChange={v => setLinkLook({ color: v })} />
          <LookFormula def={def} whose={'link'} starter={{ op: 'lit', value: '' }} path="view.link.label" label="Text on a link" value={view.link?.label}
            hint="Text drawn on the link, for example one of its values." onChange={v => setLinkLook({ label: v })} />
        </Section>
      )}

      <Section title="Status line" paths={['view.status']}>
        <LookFormula def={def} whose={null} starter={{ op: 'lit', value: '' }} path="view.status" label="Status line" value={view.status}
          hint="A headline shown above the table. Mix words with values of the game, for example the words “Trump:” then the trump suit." onChange={v => setView({ status: v })} />
      </Section>
    </div>
  )
}
