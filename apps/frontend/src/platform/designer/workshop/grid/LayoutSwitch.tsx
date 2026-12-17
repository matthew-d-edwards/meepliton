import type { LayoutName } from './gridModel'

interface Props {
  layout: LayoutName
  setLayout: (l: LayoutName) => void
  /** The phone layout has been edited by hand (Custom) rather than derived (Auto). */
  phoneCustom: boolean
  /** Desktop: the table has been arranged by hand. */
  wideCustom: boolean
  onReset: () => void
  readOnly: boolean
}

/** Desktop | Phone, and on Phone the word Auto or Custom with Reset. */
export function LayoutSwitch({ layout, setLayout, phoneCustom, wideCustom, onReset, readOnly }: Props) {
  return (
    <div className="dz-gr-switchwrap">
      <div className="dz-gr-switch" role="group" aria-label="Layout">
        <button type="button" className="dz-quiet dz-gr-seg" aria-pressed={layout === 'wide'} onClick={() => setLayout('wide')}>Desktop</button>
        <button type="button" className="dz-quiet dz-gr-seg" aria-pressed={layout === 'phone'} onClick={() => setLayout('phone')}>Phone</button>
      </div>
      {(() => {
        const custom = layout === 'phone' ? phoneCustom : wideCustom
        return (
          <>
            <span className="dz-gr-mode" title={custom ? 'Arranged by hand.' : 'Arranged for you until you change it.'}>{custom ? 'Custom' : 'Auto'}</span>
            {custom && <button type="button" className="dz-quiet dz-gr-reset" disabled={readOnly} onClick={onReset} title="Back to automatic">Reset</button>}
          </>
        )
      })()}
    </div>
  )
}
