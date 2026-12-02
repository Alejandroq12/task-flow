import { Component, type ReactNode } from 'react'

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
