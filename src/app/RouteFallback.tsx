/**
 * Suspense fallback while a lazily loaded page's code downloads. It fades in
 * late, so the usual near-instant load shows nothing instead of a flash.
 */
export function RouteFallback() {
  return (
    <p role="status" className="animate-fade-in-late text-body-m text-neutral-2">
      Loading page…
    </p>
  )
}
