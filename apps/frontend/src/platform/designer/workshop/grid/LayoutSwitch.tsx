import type { LayoutName } from './gridModel'

interface Props {
  layout: LayoutName
  setLayout: (l: LayoutName) => void
  /** The phone layout has been edited by hand (Custom) rather than derived (Auto). */
  phoneCustom: boolean
  onReset: () => void
  readOnly: boolean
}

/** Desktop | Phone, and on Phone the word Auto or Custom with Reset. */
export function LayoutSwitch({ layout, setLayout, phoneCustom, onReset, readOnly }: Props) {
  return (
    <div className="dz-gr-switchwrap">
      <div className="dz-gr-switch" role="group" aria-label="Layout">
        <button type="button" className="dz-quiet dz-gr-seg" aria-pressed={layout === 'wide'} onClick={() => setLayout('wide')}>Desktop</button>
        <button type="button" className="dz-quiet dz-gr-seg" aria-pressed={layout === 'phone'} onClick={() => setLayout('phone')}>Phone</button>
      </div>
      {layout === 'phone' && (
        <>
          <span className="dz-gr-mode" title={phoneCustom ? 'The phone layout has been arranged by hand.' : 'The phone layout follows the desktop one.'}>{phoneCustom ? 'Custom' : 'Auto'}</span>
          {phoneCustom && <button type="button" className="dz-quiet dz-gr-reset" disabled={readOnly} onClick={onReset} title="Follow the desktop layout again">Reset</button>}
        </>
      )}
    </div>
  )
}
