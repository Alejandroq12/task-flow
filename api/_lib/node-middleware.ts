import type { IncomingMessage, ServerResponse } from 'node:http'

type FetchHandler = (request: Request) => Promise<Response>

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer))
  }
  return Buffer.concat(chunks).toString('utf8')
}

async function toWebRequest(req: IncomingMessage): Promise<Request> {
  const headers = new Headers()
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue
    for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item)
  }
  const method = req.method ?? 'GET'
  const hasBody = method !== 'GET' && method !== 'HEAD'
  return new Request(new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`), {
    method,
    headers,
    body: hasBody ? await readBody(req) : undefined,
  })
}

/**
 * Adapts a fetch-style handler (the shape Vercel functions use) to Connect
 * middleware, so the Vite dev and preview servers run the exact same proxy
 * code as production instead of a separate, unguarded http-proxy.
 */
export function toNodeMiddleware(handler: FetchHandler) {
  return (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void): void => {
    toWebRequest(req)
      .then(handler)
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
