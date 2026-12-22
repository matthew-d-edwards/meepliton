// A new deck asks what it holds before anything else: the standard 52, numbers (from-to, some of each), or a list you type.
// The same presets as the Presets box, one tap from the top of the sheet.
import { useState } from 'react'
import { PresetForm } from './PresetForm'
import { SHEET_PRESETS } from './presets'
import type { PresetInput } from './presets'

const ASKS = ['deck52', 'numbers', 'list'].map(id => SHEET_PRESETS.find(p => p.id === id)).filter(p => p !== undefined)

export function DeckStart({ onPick }: { onPick: (id: string, label: string, input: PresetInput) => void }) {
  const [asking, setAsking] = useState<string | null>(null)
  const open = ASKS.find(p => p.id === asking)
  return (
    <div className="dz-ps-start" role="group" aria-label="What the deck holds">
      <div className="dz-ps-bar">
        {ASKS.map(p => (
          <button key={p.id} type="button" className="dz-ps-chip" aria-pressed={p.id === 'deck52' || p.id === asking} onClick={() => { if (p.takes) setAsking(p.id); else onPick(p.id, p.label, {}) }}>
            {p.id === 'numbers' ? 'Numbers' : p.id === 'list' ? 'Your own list' : 'Standard 52'}
          </button>
        ))}
      </div>
      {open && <PresetForm key={open.id} preset={open} onAdd={input => { setAsking(null); onPick(open.id, open.label, input) }} />}
    </div>
  )
}
