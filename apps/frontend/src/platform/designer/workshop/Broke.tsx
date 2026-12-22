// A render error in a section or the details panel shows this instead of an empty page; the last edit can be undone from here.
import { Component, ReactNode } from 'react'

interface Props { undo: { can: boolean; run: () => void }; /** Changes whenever the game or the section does: the error is forgotten and the part is drawn again. */ resetKey: string; children: ReactNode }

export class Broke extends Component<Props, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true } }
  componentDidUpdate(prev: Props): void { if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false }) }
  render(): ReactNode {
    if (!this.state.failed) return this.props.children
    const { undo } = this.props
    return (
      <div className="dz-broke" role="alert">
        <span>Something broke here</span>
        {undo.can && <button type="button" className="btn btn-primary btn-sm dz-tap" onClick={undo.run}>Undo</button>}
        <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => this.setState({ failed: false })}>Try again</button>
      </div>
    )
  }
}
