import { useEffect } from 'react'
import { Link, useRouteError } from 'react-router'

/**
 * Root `errorElement`. It replaces the whole layout (sidebar and header
 * included), so it provides its own `<main>` landmark and full-height frame.
 */
export function RouteError() {
  const error = useRouteError()

  useEffect(() => {
    console.error('Route error:', error)
  }, [error])

  return (
    <main className="flex min-h-dvh items-center justify-center p-8">
      <div role="alert" className="flex max-w-md flex-col items-start gap-4">
        <h1 className="text-body-xl font-semibold text-neutral-1">Something went wrong.</h1>
        <p className="text-body-m text-neutral-2">
          The page hit an unexpected error. Reloading often fixes it; otherwise head back to
          the dashboard.
        </p>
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
