import { useEffect } from 'react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { useDocumentTitle } from '@/app/use-document-title'

/**
 * Root `errorElement`. It replaces the whole layout (sidebar and header
 * included), so it provides its own `<main>` landmark and full-height frame.
 */
export function RouteError() {
  const error = useRouteError()
  // Responses thrown by the router (e.g. a 404 from a loader) carry a status
  // worth naming; anything else is an unexpected crash.
  const isResponse = isRouteErrorResponse(error)
  const title = isResponse
    ? `${String(error.status)} ${error.statusText}`.trim()
    : 'Something went wrong.'
  useDocumentTitle(isResponse ? title : 'Error')
  const cause = isResponse ? 'This page could not be loaded.' : 'The page hit an unexpected error.'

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
