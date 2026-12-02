import { useEffect } from 'react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { useDocumentTitle } from '@/app/use-document-title'

/**
 * A lazily loaded page whose code could not be fetched: usually a deploy has
 * replaced the files this tab was built against, or the connection dropped.
 * Covers Chromium, Firefox and Safari's import errors and Vite's CSS preload.
 */
const CHUNK_LOAD_ERROR =
  /dynamically imported module|importing a module script failed|unable to preload css/i

function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_LOAD_ERROR.test(error.message)
}

function describeError(error: unknown): { title: string; cause: string } {
  if (isRouteErrorResponse(error)) {
    return {
      title: `${String(error.status)} ${error.statusText}`.trim(),
      cause: 'This page could not be loaded.',
    }
  }
  if (isChunkLoadError(error)) {
    return {
      title: 'This page could not be downloaded.',
      cause: 'The app may have been updated since you opened it, or the connection dropped.',
    }
  }
  return { title: 'Something went wrong.', cause: 'The page hit an unexpected error.' }
}

/**
 * Root `errorElement`. It replaces the whole layout (sidebar and header
 * included), so it provides its own `<main>` landmark and full-height frame.
 */
export function RouteError() {
  const error = useRouteError()
  // Responses thrown by the router (e.g. a 404 from a loader) carry a status
  // worth naming; a failed page download has a known fix; anything else is an
  // unexpected crash.
  const { title, cause } = describeError(error)
  useDocumentTitle(isRouteErrorResponse(error) ? title : 'Error')

  useEffect(() => {
    console.error('Route error:', error)
  }, [error])

  return (
    <main className="flex min-h-dvh items-center justify-center p-8">
      <div className="flex max-w-md flex-col items-start gap-4">
        <div role="alert" className="flex flex-col gap-4">
          <h1 className="text-body-xl font-semibold text-neutral-1">{title}</h1>
          <p className="text-body-m text-neutral-2">
            {cause} Reloading often fixes it; otherwise head back to the dashboard.
          </p>
        </div>
        {import.meta.env.DEV && error instanceof Error && (
          <details className="w-full text-body-s text-neutral-2">
            <summary className="cursor-pointer">Error details (development only)</summary>
            <pre className="mt-2 overflow-x-auto rounded bg-neutral-4 p-4 whitespace-pre-wrap">
              {error.stack ?? error.message}
            </pre>
          </details>
        )}
        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            onClick={() => {
              window.location.reload()
            }}
            className="rounded bg-primary-4 px-4 py-1 text-body-m font-semibold text-neutral-1"
          >
            Reload page
          </button>
          <Link
            to="/"
            className="rounded px-4 py-1 text-body-m font-semibold text-neutral-1 ring-1 ring-neutral-2 ring-inset"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    </main>
  )
}
