import { proxyGraphqlRequest } from './_lib/proxy.js'

/** Vercel serverless entry point; `vercel.json` rewrites `/graphql` here. */
export function POST(request: Request): Promise<Response> {
  return proxyGraphqlRequest(request, {
    apiUrl: process.env.API_URL,
    apiToken: process.env.API_TOKEN,
  })
}
