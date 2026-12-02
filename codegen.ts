import { config as loadEnv } from 'dotenv'
import type { CodegenConfig } from '@graphql-codegen/cli'
import { apiUrlProblem } from './api/_lib/loopback.ts'

loadEnv({ path: ['.env.local', '.env'], quiet: true })

if (!process.env.API_URL || !process.env.API_TOKEN) {
  const missing = ['API_URL', 'API_TOKEN'].filter((name) => !process.env[name])
  throw new Error(`Set ${missing.join(' and ')} in .env.local (see .env.example)`)
}

// Same rule as the dev proxy: https, or plain http to a local mock server.
const apiUrlCheck = apiUrlProblem(process.env.API_URL, { allowInsecureLocalhost: true })
if (apiUrlCheck === 'invalid') {
  throw new Error(`API_URL is not an absolute URL: "${process.env.API_URL}"`)
}
if (apiUrlCheck === 'insecure') {
  throw new Error('API_URL must use https — codegen sends the Bearer token with introspection.')
}

// Run with: npm run codegen
const config: CodegenConfig = {
  schema: {
    [process.env.API_URL]: {
      headers: {
        Authorization: `Bearer ${process.env.API_TOKEN}`,
      },
    },
  },
  // Skip the generated client itself and test files, which declare no operations.
  documents: ['src/**/*.{ts,tsx}', '!src/graphql/generated/**', '!src/**/*.test.{ts,tsx}'],
  generates: {
    './src/graphql/generated/': {
      preset: 'client',
      // Required by verbatimModuleSyntax: emit `import type` for type-only symbols.
      config: { useTypeImports: true, scalars: { DateTime: 'string' } },
    },
  },
}

export default config
