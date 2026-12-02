import { defineConfig, globalIgnores } from 'eslint/config'
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import prettier from 'eslint-config-prettier'

export default defineConfig(
  globalIgnores(['dist', 'coverage', 'src/graphql/generated']),
  {
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        // Derives type information from the tsconfig closest to each file
        // no manual project list to keep in sync when tsconfigs change.
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      // `smart` still allows the `x == null` idiom for null-or-undefined checks.
      eqeqeq: ['error', 'smart'],
      // Deliberate error reporting stays; stray debug logging does not ship.
      'no-console': ['error', { allow: ['error', 'warn'] }],
    },
  },
  {
    // Plain JS (this config file) is not type-aware; keep the core rules.
    extends: [js.configs.recommended],
    files: ['**/*.js'],
  },
  prettier,
)
