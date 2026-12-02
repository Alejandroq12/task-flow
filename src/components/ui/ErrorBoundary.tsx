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
  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div
            role="alert"
            className="flex flex-col items-start gap-4 rounded-lg bg-primary-4/10 p-4 text-body-m text-primary-4"
          >
            <p>Something went wrong.</p>
            <button
              type="button"
              onClick={() => {
                window.location.reload()
              }}
              className="rounded bg-primary-4 px-4 py-1 font-semibold text-neutral-1"
            >
              Reload page
            </button>
          </div>
        )
      )
    }
    return this.props.children
  }
}
