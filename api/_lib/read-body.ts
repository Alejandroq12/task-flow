/** A request or response: anything with a fetch-style body stream. */
interface HasBody {
  readonly body: ReadableStream<Uint8Array> | null
}

export interface ReadBodyOptions {
  /**
   * Throw on bytes that are not valid UTF-8 (the default) instead of turning
   * them into U+FFFD the way `Body#text()` does. Untrusted request bodies
   * must be strict; a reply from the trusted upstream can be lenient.
   */
  fatal?: boolean
}

/**
 * Reads a request or response body as UTF-8 text, giving up as soon as it
 * grows past `maxBytes`. Returns `null` when the body is too large, and
 * throws when the stream fails or (unless `fatal` is off) the bytes are not
 * valid UTF-8.
 *
 * `Body#text()` buffers the whole body before its size can be checked, so
 * a chunked upload without a Content-Length would be held in memory in full;
 * streaming it lets the proxy stop reading at the limit.
 */
export async function readBodyWithLimit(
  message: HasBody,
  maxBytes: number,
  { fatal = true }: ReadBodyOptions = {},
): Promise<string | null> {
  if (message.body === null) return ''
  const reader = message.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      // Release the stream instead of draining the rest of an oversized body.
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  // Fatal by default, so a request body that is not valid UTF-8 is refused
  // instead of having U+FFFD silently written into task names upstream.
  return new TextDecoder('utf-8', { fatal }).decode(bytes)
}
