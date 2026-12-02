/**
 * Reads a request body as UTF-8 text, giving up as soon as it grows past
 * `maxBytes`. Returns `null` when the body is too large.
 *
 * `Request#text()` buffers the whole body before its size can be checked, so
 * a chunked upload without a Content-Length would be held in memory in full;
 * streaming it lets the proxy stop reading at the limit.
 */
export async function readBodyWithLimit(
  request: Request,
  maxBytes: number,
): Promise<string | null> {
  if (request.body === null) return ''
  const reader = request.body.getReader()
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
  return new TextDecoder().decode(bytes)
}
