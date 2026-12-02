import type { IncomingMessage, ServerResponse } from 'node:http'

type FetchHandler = (request: Request) => Promise<Response>

/**
 * Exposes the upload as a pull-based web stream: a chunk is read from `req`
 * only when the handler asks for one.
 *
 * Handing `req` itself to `new Request()` makes undici wrap it in an async
 * iterator, and cancelling that (the size cap stopping an oversized upload)
 * destroys the socket, so the browser saw a connection reset instead of the
 * 413. Cancelling this stream drains and discards the rest instead, leaving
 * the connection healthy for the response.
 */
function bodyStream(req: IncomingMessage): ReadableStream<Uint8Array> {
  let open = true
  return new ReadableStream<Uint8Array>({
    start(controller) {
      // Pause before listening, or adding a data listener starts the flow.
      req.pause()
      req.on('data', (chunk: Buffer) => {
        if (!open) return
        controller.enqueue(chunk)
        if ((controller.desiredSize ?? 0) <= 0) req.pause()
      })
      req.on('end', () => {
        if (!open) return
        open = false
        controller.close()
      })
      req.on('error', (error) => {
        if (!open) return
        open = false
        controller.error(error)
      })
    },
    pull() {
      req.resume()
    },
    cancel() {
      open = false
      req.resume()
    },
  })
}

function toWebRequest(req: IncomingMessage, signal: AbortSignal): Request {
  const headers = new Headers()
  for (const [name, value] of Object.entries(req.headers)) {
    // HTTP/2 (Vite's dev server over https) adds pseudo-headers such as
    // `:authority`, which are not valid header names and make append() throw.
    if (value === undefined || name.startsWith(':')) continue
    for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item)
  }
  const method = req.method ?? 'GET'
  const hasBody = method !== 'GET' && method !== 'HEAD'
  // HTTP/2 carries the host in `:authority` rather than a Host header.
  const authority = req.headers.host ?? req.headers[':authority']
  const host = typeof authority === 'string' ? authority : 'localhost'
  return new Request(new URL(req.url ?? '/', `http://${host}`), {
    method,
    headers,
    signal,
    // Stream the body instead of buffering it, so the handler's own size cap
    // decides how much of an oversized upload is ever read.
    body: hasBody ? bodyStream(req) : undefined,
    duplex: 'half',
  })
}

/**
 * Adapts a fetch-style handler (the shape Vercel functions use) to Connect
 * middleware, so the Vite dev and preview servers run the exact same proxy
 * code as production instead of a separate, unguarded http-proxy.
 */
export function toNodeMiddleware(handler: FetchHandler) {
  return (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void): void => {
    // Mirror Vercel: request.signal aborts when the client goes away before
    // the response is sent, so the handler can stop its upstream work.
    const controller = new AbortController()
    res.on('close', () => {
      if (!res.writableEnded) controller.abort()
    })
    Promise.resolve()
      .then(async () => {
        const request = toWebRequest(req, controller.signal)
        const response = await handler(request)
        res.statusCode = response.status
        response.headers.forEach((value, name) => {
          res.setHeader(name, value)
        })
        res.end(await response.text())
        // A refusal decided before the body was read (wrong origin, declared
        // length over the cap) leaves the upload paused mid-way; drain it so
        // the keep-alive connection can carry the browser's next request. The
        // response is already sent, so a failing upload has nothing left to break.
        if (request.body && !request.body.locked) {
          request.body.cancel().catch(() => undefined)
        }
      })
      .catch(next)
  }
}
