import { proxyGraphqlRequest } from './_lib/proxy.js'
import { createFixedWindowLimiter } from './_lib/rate-limit.js'

// Module scope, so counters survive across requests a warm instance serves.
// 30 mutations per IP per minute is far beyond what a person clicking through
// the board produces (each create, edit, delete or drag-and-drop move is one),
// yet stops a script from flooding the shared account. Best-effort only: each
// instance counts separately and a cold start resets the counts.
const mutationRateLimiter = createFixedWindowLimiter({ limit: 30, windowMs: 60_000 })

/** Vercel serverless entry point; `vercel.json` rewrites `/graphql` here. */
export function POST(request: Request): Promise<Response> {
  return proxyGraphqlRequest(request, {
    apiUrl: process.env.API_URL,
    apiToken: process.env.API_TOKEN,
    mutationRateLimiter,
  })
}
