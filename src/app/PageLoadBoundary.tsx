import { Component, type ReactNode } from 'react'
import { isChunkLoadError } from '@/app/chunk-load-error'
import { useDocumentTitle } from '@/app/use-document-title'
import { ALERT_ACTION_CLASS, ALERT_PANEL_CLASS } from '@/components/ui/alert-styles'

function PageLoadFailed() {
  // Also gives the layout's route announcer something to read out.
  useDocumentTitle('Page failed to load')
  return (
    <div role="alert" className={ALERT_PANEL_CLASS}>
      <p>
        This page could not be downloaded. The app may have been updated since you opened it, or the
        connection dropped.
      </p>
      <button
        type="button"
        onClick={() => {
          window.location.reload()
        }}
        className={ALERT_ACTION_CLASS}
      >
        Reload page
      </button>
    </div>
  )
}

/**
 * Wraps a lazily loaded page. React.lazy remembers a failed download, so the
 * layout's generic "Try again" could never succeed; this names the likely
 * cause and offers the reload that does fix it, keeping the sidebar and header
 * on screen. Any other error is rethrown for the layout's boundary to handle.
 */
export class PageLoadBoundary extends Component<
  { children: ReactNode },
  { failure: { error: unknown } | null }
> {
  state: { failure: { error: unknown } | null } = { failure: null }
  static getDerivedStateFromError(error: unknown) {
    return { failure: { error } }
  }
  render() {
    const { failure } = this.state
    if (failure === null) return this.props.children
    if (!isChunkLoadError(failure.error)) throw failure.error
    return <PageLoadFailed />
  }
}
