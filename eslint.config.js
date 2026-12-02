import { readdirSync } from 'node:fs'
import { defineConfig, globalIgnores } from 'eslint/config'
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import prettier from 'eslint-config-prettier'

/** Every folder under src/features, so a new feature is fenced in automatically. */
const features = readdirSync(new URL('./src/features/', import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

export default defineConfig(
  globalIgnores(['dist', 'coverage', 'src/graphql/generated']),
  {
    // A disable comment that no longer suppresses anything hides nothing but
    // still reads as an exception; fail lint so it gets deleted.
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  {
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        // Derives type information from the tsconfig closest to each file, so
        // there is no project list to keep in sync when tsconfigs change.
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
      // A switch over a union (task status, estimate, tag) must handle every
      // member, so a value added by codegen fails lint instead of falling through.
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: true },
      ],
    },
  },
  {
    // Shared code serves every feature, so it must not depend on one.
    files: ['src/components/**', 'src/lib/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^@/features/',
              message: 'Shared code must not import a feature; move what both need here.',
            },
          ],
        },
      ],
    },
  },
  ...features.map((feature) => ({
    // Features never import each other; deleting one must leave the rest intact.
    files: [`src/features/${feature}/**`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: `^@/features/(?!${feature}(/|$))`,
              message: 'Features never import each other; share code via components/ or lib/.',
            },
          ],
        },
      ],
    },
  })),
  {
    // Plain JS (this config file) is not type-aware; keep the core rules.
    extends: [js.configs.recommended],
    files: ['**/*.js'],
  },
  prettier,
)
