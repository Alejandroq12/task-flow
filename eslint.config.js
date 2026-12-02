import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, globalIgnores } from 'eslint/config'
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import prettier from 'eslint-config-prettier'

/**
 * Every folder under src/features, so a new feature is fenced in automatically.
 * Built from import.meta.dirname, not `new URL(…)`: the .js block below sets no
 * Node globals, so no-undef would reject `URL` in this very file.
 */
const features = readdirSync(join(import.meta.dirname, 'src/features'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

/**
 * `no-restricted-imports` options for src/. The boundary rules below match the
 * `@/` alias, so a parent-relative path (`../../features/tasks/…`) would slip
 * past them; every block therefore also bans climbing out of the folder, except
 * into public/ for the `?raw` imports of shipped scripts. Later blocks replace
 * this rule's options rather than merging them, hence one helper for all.
 */
function restrictImports(...patterns) {
  return [
    'error',
    {
      patterns: [
        {
          regex: '^(\\.\\./)+(?!\\.\\./|public/)',
          message: 'Import from another src/ folder through the @/ alias.',
        },
        ...patterns,
      ],
    },
  ]
}

/** Window properties that a bare identifier silently resolves to; see below. */
const windowGlobals = [
  'blur',
  'close',
  'closed',
  'event',
  'focus',
  'length',
  'name',
  'open',
  'opener',
  'origin',
  'parent',
  'print',
  'self',
  'status',
  'stop',
  'top',
].map((name) => ({
  name,
  message: `Bare \`${name}\` is a window property; declare the variable, or write window.${name}.`,
}))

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
      // Native alert/confirm/prompt block the page, ignore the theme and skip
      // the focus handling of the app's own dialogs; use those instead.
      'no-alert': 'error',
      // A switch over a union (task status, estimate, tag) must handle every
      // member, so a value added by codegen fails lint instead of falling through.
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: true },
      ],
    },
  },
  {
    files: ['src/**'],
    rules: { 'no-restricted-imports': restrictImports() },
  },
  {
    // lib.dom declares these window properties as globals, so a local that was
    // never declared (or is out of scope) still typechecks: a bare `status`
    // reads window.status, a string, not the task's status. Write `window.x`
    // when the browser global is really meant.
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-globals': ['error', ...windowGlobals] },
  },
  {
    // Every API call goes through graphqlClient, which only talks to the
    // same-origin proxy and whose errors the query retry policy and the
    // load/save alerts understand. A stray fetch would bypass all of that.
    // Tests may stub or call fetch. Repeats windowGlobals, because this block
    // replaces the rule's options for the files it matches.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...windowGlobals,
        ...['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => ({
          name,
          message: 'Talk to the API through graphqlClient (@/lib/graphql-client).',
        })),
      ],
    },
  },
  {
    // Shared code serves every feature, so it must not depend on one.
    files: ['src/components/**', 'src/lib/**'],
    rules: {
      'no-restricted-imports': restrictImports({
        regex: '^@/features/',
        message: 'Shared code must not import a feature; move what both need here.',
      }),
    },
  },
  ...features.map((feature) => ({
    // Features never import each other; deleting one must leave the rest intact.
    files: [`src/features/${feature}/**`],
    rules: {
      'no-restricted-imports': restrictImports({
        regex: `^@/features/(?!${feature}(/|$))`,
        message: 'Features never import each other; share code via components/ or lib/.',
      }),
    },
  })),
  {
    // The serverless function is bundled on its own and runs in Node: of the
    // app it may only use the generated operations (the proxy allowlist), never
    // components or browser code that would drag React and the DOM along.
    files: ['api/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(\\.\\./)+src/(?!graphql/generated/)',
              message: 'api/ may import only src/graphql/generated from the app.',
            },
          ],
        },
      ],
    },
  },
  {
    // Named exports only: an import must use the exported name, so renames
    // reach every caller and search finds them. Config files (vite, codegen)
    // live outside these folders because their tools require a default export.
    files: ['src/**/*.{ts,tsx}', 'api/**/*.ts'],
    rules: {
      'no-restricted-exports': [
        'error',
        {
          restrictDefaultExports: {
            direct: true,
            named: true,
            defaultFrom: true,
            namedFrom: true,
            namespaceFrom: true,
          },
        },
      ],
    },
  },
  {
    // Test helpers and test libraries pull vitest and jsdom-only code into the
    // bundle. A separate rule name, so the boundary options above stay intact.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(@/test(/|$)|vitest$|@testing-library/)',
              message: 'App code must not import test helpers or test libraries.',
            },
          ],
        },
      ],
    },
  },
  {
    // React escapes everything it renders, and the CSP is the second line of
    // defence; these APIs bypass the first. Task names, user names and proxy
    // replies are all API data, so nothing may turn a string into markup.
    // Tests may still build fixture DOM from HTML strings.
    files: ['src/**/*.{ts,tsx}', 'api/**/*.ts', 'public/**/*.js'],
    ignores: ['**/*.test.{ts,tsx}', 'src/test/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'Render text as children; React escapes it. Never inject API data as HTML.',
        },
      ],
      'no-restricted-properties': [
        'error',
        ...['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'createContextualFragment'].map(
          (property) => ({
            property,
            message: 'Build DOM with textContent or createElement; HTML strings invite XSS.',
          }),
        ),
        ...['write', 'writeln'].map((property) => ({
          object: 'document',
          property,
          message: 'document.write parses its argument as HTML; build DOM instead.',
        })),
      ],
    },
  },
  {
    // A focused test passes locally while silently skipping the rest of the
    // file; Vitest only refuses `.only` when CI is set, so catch it in lint.
    // A `.skip` passes CI just as quietly and is easy to forget; a test that
    // cannot run yet belongs in `it.todo`, which reports itself in every run.
    // `screen.debug()` and friends are the same kind of leftover.
    files: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-properties': [
        'error',
        ...['describe', 'it', 'test'].flatMap((object) => [
          {
            object,
            property: 'only',
            message: 'Remove .only before committing; it skips every other test in the file.',
          },
          {
            object,
            property: 'skip',
            message: 'Fix or delete the test, or turn it into it.todo; .skip hides it from CI.',
          },
        ]),
        // Debug output: a whole DOM dump per run buries the failure that matters.
        ...['debug', 'logTestingPlaygroundURL'].map((property) => ({
          object: 'screen',
          property,
          message: 'Remove debugging output before committing.',
        })),
      ],
    },
  },
  {
    // Plain JS (this config file) is not type-aware; keep the core rules.
    extends: [js.configs.recommended],
    files: ['**/*.js'],
  },
  {
    // index.html loads these as classic scripts, not modules: parse them that
    // way so an import/export, which would break the page, fails lint instead.
    files: ['public/**/*.js'],
    languageOptions: { sourceType: 'script' },
  },
  prettier,
)
