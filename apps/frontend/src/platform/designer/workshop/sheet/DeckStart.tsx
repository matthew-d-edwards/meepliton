// What a new deck's cards are, asked first: the standard 52, numbers (from-to, some of each), or a list you type.
import { PresetFields } from './PresetForm'
import { SHEET_PRESETS } from './presets'
import type { PresetInput } from './presets'
import './pieceSheet.css'

export interface DeckCards { id: 'deck52' | 'numbers' | 'list'; input: PresetInput }
const ASKS = [['deck52', 'Standard 52'], ['numbers', 'Numbers'], ['list', 'Your own list']] as const

export function DeckStart({ value, onChange }: { value: DeckCards; onChange: (v: DeckCards) => void }) {
  const takes = SHEET_PRESETS.find(p => p.id === value.id)?.takes
  return (
    <fieldset className="dz-mp-set">
      <legend>The cards</legend>
      <div className="dz-ps-bar">
        {ASKS.map(([id, label]) => <button key={id} type="button" className="dz-ps-chip" aria-pressed={id === value.id} onClick={() => onChange({ ...value, id })}>{label}</button>)}
      </div>
      {takes && <div className="dz-ps-ask"><PresetFields takes={takes} value={value.input} onChange={input => onChange({ ...value, input })} /></div>}
    </fieldset>
  )
}
