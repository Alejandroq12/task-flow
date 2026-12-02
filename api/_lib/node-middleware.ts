import type { IncomingMessage, ServerResponse } from 'node:http'

type FetchHandler = (request: Request) => Promise<Response>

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
    body: hasBody ? req : undefined,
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
      .then(() => handler(toWebRequest(req, controller.signal)))
      .then(async (response) => {
        res.statusCode = response.status
        response.headers.forEach((value, name) => {
          res.setHeader(name, value)
        })
        res.end(await response.text())
      })
      .catch(next)
  }
}
