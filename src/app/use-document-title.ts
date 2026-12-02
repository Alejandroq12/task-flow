import { useEffect } from 'react'

const APP_NAME = 'Task Flow'

/**
 * Prefixes the tab title with `title` while the calling page is mounted and
 * restores the previous one afterwards, so pages that don't set a title keep
 * the default from index.html.
 *
 * An effect is used instead of rendering React 19's hoisted `<title>`:
 * index.html already has a `<title>`, which comes first in the document and
 * so would keep winning `document.title`.
 */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    const previous = document.title
    document.title = `${title} · ${APP_NAME}`
    return () => {
      document.title = previous
    }
  }, [title])
}
