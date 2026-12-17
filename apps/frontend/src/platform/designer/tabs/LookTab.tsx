import { useEffect, useRef, useState } from 'react'
import type { Expr, GameDefinition, ThemeDef, ThemeFont } from '../../../engine/types'
import { CheckField, SelectField } from '../fields'
import { ExprSlot } from '../slots/RuleSlot'
import { useDesigner, fieldId } from '../context'
import { DiagnosticList, Field, Section } from '../ui'
import { useFieldDiagnostics } from '../context'
import { ArtManager, AssetPicker } from './ArtManager'

interface Props { def: GameDefinition; update: (fn: (d: GameDefinition) => GameDefinition) => void }

const PALETTE = ['red', 'dark', 'blue', 'green', 'gold', 'plain'] as const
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
        {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={value === undefined} onClick={() => onChange(undefined)} aria-label={`Reset ${label} to platform default`}>Reset</button>}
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
  const setCard = (patch: { label?: Expr; color?: Expr; shape?: Expr; image?: Expr }): void => setView({ card: { ...(view.card ?? {}), ...patch } })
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

      <Section title="Pieces and cards" hint="In these rules the word card means the piece being drawn." paths={['view']}>
        <ExprSlot path="view.card.label" label="Text on each card" optional params={['card']} value={view.card?.label}
          hint="For example: card.rank + &quot; of &quot; + card.suit" onChange={v => setCard({ label: v })} />
        <ExprSlot path="view.card.color" label="Card colour" optional params={['card']} value={view.card?.color}
          hint="Return one of red, dark, blue, green, gold, plain." onChange={v => setCard({ color: v })} />
        <ul className="dz-swatches" aria-label="Colours you can use">
          {PALETTE.map(c => (
            <li key={c} className="dz-swatch" data-color={c}><span className="dz-swatch-dot" aria-hidden="true" />{c}</li>
          ))}
        </ul>
        <ExprSlot path="view.card.shape" label="Shape" optional params={['card']} value={view.card?.shape}
          hint="Return one of card, disc, tile. Cards are the default." onChange={v => setCard({ shape: v })} />
        <ExprSlot path="view.card.image" label="Piece picture" optional params={['card']} value={view.card?.image}
          hint={'Return the name of an uploaded picture, for example: "disc-" + seatColor(card.owner). The text label is still used as a fallback and for screen readers.'}
          onChange={v => setCard({ image: v })} />
        <ExprSlot path="view.status" label="Status line" optional value={view.status}
          hint="A headline shown above the table, for example: &quot;Trump: &quot; + trump" onChange={v => setView({ status: v })} />
      </Section>
    </div>
  )
}
