/**
 * A lazily loaded page whose code could not be fetched: usually a deploy has
 * replaced the files this tab was built against, or the connection dropped.
 * Covers Chromium, Firefox and Safari's import errors and Vite's CSS preload.
 */
const CHUNK_LOAD_ERROR =
  /dynamically imported module|importing a module script failed|unable to preload css/i

/** Whether `error` is a failed download of a lazily loaded page's code. */
export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_LOAD_ERROR.test(error.message)
}
