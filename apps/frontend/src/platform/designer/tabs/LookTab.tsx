import type { Expr, GameDefinition } from '../../../engine/types'
import { ExprSlot } from '../slots/RuleSlot'

interface Props { def: GameDefinition; update: (fn: (d: GameDefinition) => GameDefinition) => void }

const PALETTE = ['red', 'dark', 'blue', 'green', 'gold', 'plain'] as const

export function LookTab({ def, update }: Props) {
  const view = def.view ?? {}
  const setView = (patch: Partial<NonNullable<GameDefinition['view']>>): void => update(d => ({ ...d, view: { ...(d.view ?? {}), ...patch } }))
  const setCard = (patch: { label?: Expr; color?: Expr; shape?: Expr }): void => setView({ card: { ...(view.card ?? {}), ...patch } })
  return (
    <div className="dz-form">
      <p className="dz-hint">Decide how each piece looks. In these rules the word <code className="dz-name-chip">card</code> means the piece being drawn.</p>
      <ExprSlot path="view.card.label" label="Text on each card" optional params={['card']} value={view.card?.label}
        hint="For example: card.rank + &quot; of &quot; + card.suit" onChange={v => setCard({ label: v  })} />
      <ExprSlot path="view.card.color" label="Card colour" optional params={['card']} value={view.card?.color}
        hint="Return one of red, dark, blue, green, gold, plain." onChange={v => setCard({ color: v  })} />
      <ul className="dz-swatches" aria-label="Colours you can use">
        {PALETTE.map(c => (
          <li key={c} className="dz-swatch" data-color={c}><span className="dz-swatch-dot" aria-hidden="true" />{c}</li>
        ))}
      </ul>
      <ExprSlot path="view.card.shape" label="Shape" optional params={['card']} value={view.card?.shape}
        hint="Return one of card, disc, tile. Cards are the default." onChange={v => setCard({ shape: v })} />
      <ExprSlot path="view.status" label="Status line" optional value={view.status}
        hint="A headline shown above the table, for example: &quot;Trump: &quot; + trump" onChange={v => setView({ status: v  })} />
    </div>
  )
}
