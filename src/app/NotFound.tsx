import { Link } from 'react-router'

export function NotFound() {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-body-xl font-semibold text-neutral-1">Page not found</h1>
      <p className="text-body-m text-neutral-2">
        The page you were looking for doesn’t exist or may have been moved.
      </p>
      <Link
        to="/"
        className="rounded bg-primary-4 px-4 py-1 text-body-m font-semibold text-neutral-1"
      >
        Back to dashboard
      </Link>
    </div>
  )
}
