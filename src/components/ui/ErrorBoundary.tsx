import { Component, createRef, type ReactNode, type RefObject } from 'react'
import { useDocumentTitle } from '@/app/use-document-title'
import { ALERT_ACTION_CLASS, ALERT_PANEL_CLASS } from '@/components/ui/alert-styles'
import { focusableAncestor } from '@/components/ui/focus-fallback'

/**
 * Text for the development-only details: an Error's stack, or whatever else
 * was thrown (a string, a rejected value). String() itself throws on some
 * values, such as an object without a prototype, and the fallback must not.
 */
function describeThrown(thrown: unknown): string {
  if (thrown instanceof Error) return thrown.stack ?? thrown.message
  try {
    return String(thrown)
  } catch {
    return Object.prototype.toString.call(thrown)
  }
}

interface DefaultFallbackProps {
  error: unknown
  /** How many times in a row Try again has failed; 0 before the first. */
  failedRetries: number
  retryRef: RefObject<HTMLButtonElement | null>
  onRetry: () => void
}

function DefaultFallback({ error, failedRetries, retryRef, onRetry }: DefaultFallbackProps) {
  // The page that crashed can no longer name the tab. This also gives the
  // layout's route announcer, which waits for a page title, something to read.
  useDocumentTitle('Something went wrong')
  return (
    <div role="alert" className={ALERT_PANEL_CLASS}>
      <p>Something went wrong.</p>
      {/* A failed retry puts back the same fallback, which the alert would not
          read again; keyed by the count so each failure is a new node it reads. */}
      {failedRetries > 0 && (
        <p key={failedRetries} className="sr-only">
          Trying again did not work.
        </p>
      )}
      {import.meta.env.DEV && (
        <details className="w-full text-body-s">
          <summary className="cursor-pointer">Error details (development only)</summary>
          <pre className="mt-2 overflow-x-auto rounded bg-neutral-4 p-4 whitespace-pre-wrap text-neutral-1">
            {describeThrown(error)}
          </pre>
        </details>
      )}
      <div className="flex flex-wrap gap-2">
        <button ref={retryRef} type="button" onClick={onRetry} className={ALERT_ACTION_CLASS}>
          Try again
        </button>
        <button
          type="button"
          onClick={() => {
            window.location.reload()
          }}
          className="rounded px-4 py-1 font-semibold text-primary-1 underline"
        >
          Reload page
        </button>
      </div>
    </div>
  )
}

interface ErrorBoundaryState {
  hasError: boolean
  /** What was thrown, shown in development builds only. */
  error: unknown
  /** Try again presses in a row that crashed again, for the fallback to announce. */
  failedRetries: number
}

/**
 * Catches render errors below it and shows a fallback instead of a blank
 * screen. React itself already logs every caught error (with its component
 * stack) through the root's `onCaughtError`, so the boundary does not.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, error: null, failedRetries: 0 }
  static getDerivedStateFromError(error: unknown) {
    return { hasError: true, error }
  }
  private retryRef = createRef<HTMLButtonElement>()
  componentDidMount() {
    this.recoverFocus()
  }
  componentDidUpdate(_prevProps: unknown, prevState: ErrorBoundaryState) {
    if (this.retryPending) {
      this.retryPending = false
      if (this.state.hasError) {
        this.setState((state) => ({ failedRetries: state.failedRetries + 1 }))
      } else if (this.state.failedRetries > 0) {
        // Recovered: a later crash is a new failure, not another failed retry.
        this.setState({ failedRetries: 0 })
      }
    }
    if (!prevState.hasError) this.recoverFocus()
    else if (!this.state.hasError) this.focusAfterReset()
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
  /** Where focus goes once Try again works, noted while the fallback is still up. */
  private resetFocusTarget: HTMLElement | null = null
  /**
   * A retry that works unmounts the fallback with Try again focused, and the
   * boundary has no element of its own to take focus; the region around it
   * (#main-content in the layout) does, unless the children already took it.
   */
  private focusAfterReset() {
    const target = this.resetFocusTarget
    this.resetFocusTarget = null
    const active = document.activeElement
    if (active === null || active === document.body) target?.focus({ preventScroll: true })
  }
  /** Set by Try again until the update it starts has committed, either way. */
  private retryPending = false
  /** Renders the children again, for errors that a second attempt may not hit. */
  private reset = () => {
    const retry = this.retryRef.current
    this.resetFocusTarget = retry === null ? null : focusableAncestor(retry)
    this.retryPending = true
    this.setState({ hasError: false, error: null })
  }
  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <DefaultFallback
            error={this.state.error}
            failedRetries={this.state.failedRetries}
            retryRef={this.retryRef}
            onRetry={this.reset}
          />
        )
      )
    }
    return this.props.children
  }
}
