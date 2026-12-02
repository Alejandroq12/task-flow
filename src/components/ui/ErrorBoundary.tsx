import { Component, createRef, type ReactNode } from 'react'
import { ALERT_ACTION_CLASS, ALERT_PANEL_CLASS } from '@/components/ui/alert-styles'
import { focusableAncestor } from '@/components/ui/focus-fallback'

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
  /** Renders the children again, for errors that a second attempt may not hit. */
  private reset = () => {
    const retry = this.retryRef.current
    this.resetFocusTarget = retry === null ? null : focusableAncestor(retry)
    this.setState({ hasError: false })
  }
  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div role="alert" className={ALERT_PANEL_CLASS}>
            <p>Something went wrong.</p>
            <div className="flex flex-wrap gap-2">
              <button
                ref={this.retryRef}
                type="button"
                onClick={this.reset}
                className={ALERT_ACTION_CLASS}
              >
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
      )
    }
    return this.props.children
  }
}
