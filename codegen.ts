import { config as loadEnv } from 'dotenv'
import type { CodegenConfig } from '@graphql-codegen/cli'

loadEnv({ path: ['.env.local', '.env'], quiet: true })

if (!process.env.API_URL || !process.env.API_TOKEN) {
  const missing = ['API_URL', 'API_TOKEN'].filter((name) => !process.env[name])
  throw new Error(`Set ${missing.join(' and ')} in .env.local (see .env.example)`)
}

if (!URL.canParse(process.env.API_URL)) {
  throw new Error(`API_URL is not an absolute URL: "${process.env.API_URL}"`)
}

const { protocol, hostname } = new URL(process.env.API_URL)
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
if (protocol !== 'https:' && !LOOPBACK_HOSTS.has(hostname)) {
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
