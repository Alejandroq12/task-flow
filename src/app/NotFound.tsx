import { Link, useLocation } from 'react-router'
import { useDocumentTitle } from '@/app/use-document-title'

export function NotFound() {
  useDocumentTitle('Page not found')
  const { pathname } = useLocation()

  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-body-xl font-semibold text-neutral-1">Page not found</h1>
      <p className="text-body-m text-neutral-2">
        Nothing lives at{' '}
        <code className="break-all rounded bg-neutral-4 px-1 text-neutral-1">{pathname}</code>. The
        page may have been moved, or the address may contain a typo.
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
