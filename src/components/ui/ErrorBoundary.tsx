import { Component, createRef, type ReactNode } from 'react'

/**
 * Catches render errors below it and shows a fallback instead of a blank
 * screen. React itself already logs every caught error (with its component
 * stack) through the root's `onCaughtError`, so the boundary does not.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  private retryRef = createRef<HTMLButtonElement>()
  componentDidMount() {
    this.recoverFocus()
  }
  componentDidUpdate(_prevProps: unknown, prevState: { hasError: boolean }) {
    if (!prevState.hasError) this.recoverFocus()
  }
  /**
   * The crash unmounts whatever had focus inside, leaving keyboard users on
   * <body>; hand it to Try again. Focus still somewhere on the page stays put.
   */
  private recoverFocus() {
    if (!this.state.hasError) return
    const active = document.activeElement
    if (active === null || active === document.body) this.retryRef.current?.focus()
  }
  /** Renders the children again, for errors that a second attempt may not hit. */
  private reset = () => {
    this.setState({ hasError: false })
  }
  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div
            role="alert"
            className="flex flex-col items-start gap-4 rounded-lg bg-primary-4/10 p-4 text-body-m text-primary-4"
          >
            <p>Something went wrong.</p>
            <div className="flex flex-wrap gap-2">
              <button
                ref={this.retryRef}
                type="button"
                onClick={this.reset}
                className="rounded bg-primary-4 px-4 py-1 font-semibold text-neutral-1"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => {
                  window.location.reload()
                }}
                className="rounded px-4 py-1 font-semibold text-primary-4 underline"
              >
                Reload page
              </button>
            </div>
          </div>
        )
      )
    }
    return this.props.children
  }
}
