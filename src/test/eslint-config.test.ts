// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import { ESLint } from 'eslint'

/*
 * eslint.config.js encodes the architecture (feature boundaries, the @/ alias,
 * no test code in the bundle) in regexes and in block order, where a later
 * block replaces an earlier one's options instead of merging them. A mistake
 * there fails silently: lint just stops reporting. These tests lint small
 * snippets as if they were real files and check the rule still fires.
 *
 * Each snippet is linted under the path of a file that exists, so the
 * type-aware parser finds it in a tsconfig; the snippet replaces its text.
 */

let eslint: ESLint

beforeAll(() => {
  eslint = new ESLint()
})

/** The rule ids ESLint reports for `code` linted as `filePath`. */
async function rulesHit(code: string, filePath: string): Promise<(string | null)[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return result?.messages.map((message) => message.ruleId) ?? []
}

// Type-aware linting starts a TypeScript project service on first use.
describe('eslint.config.js', { timeout: 60_000 }, () => {
  describe('import boundaries', () => {
    it('stops shared components from importing a feature', async () => {
      const code = "export { taskKeys } from '@/features/tasks/queries'\n"
      expect(await rulesHit(code, 'src/components/ui/alert-styles.ts')).toContain(
        'no-restricted-imports',
      )
    })

    it('stops one feature from importing another', async () => {
      const code = "export { taskKeys } from '@/features/tasks/queries'\n"
      expect(await rulesHit(code, 'src/features/settings/ThemeSettings.tsx')).toContain(
        'no-restricted-imports',
      )
    })

    it('lets a feature import its own modules and shared code', async () => {
      const code = [
        "export { taskKeys } from '@/features/tasks/queries'",
        "export { formatDueDay } from '@/lib/date'",
        '',
      ].join('\n')
      expect(await rulesHit(code, 'src/features/tasks/sort-tasks.ts')).not.toContain(
        'no-restricted-imports',
      )
    })

    it('rejects a parent-relative path that would dodge the alias rules', async () => {
      const code = "export { taskKeys } from '../../features/tasks/queries'\n"
      expect(await rulesHit(code, 'src/components/ui/alert-styles.ts')).toContain(
        'no-restricted-imports',
      )
    })

    it('keeps test helpers out of app code', async () => {
      const code = "export { renderWithProviders } from '@/test/render'\n"
      expect(await rulesHit(code, 'src/lib/date.ts')).toContain(
        '@typescript-eslint/no-restricted-imports',
      )
    })
  })

  describe('shipped code', () => {
    it('rejects innerHTML', async () => {
      const code = "document.body.innerHTML = ''\nexport {}\n"
      expect(await rulesHit(code, 'src/lib/date.ts')).toContain('no-restricted-properties')
    })

    it('rejects a bare window global standing in for a variable', async () => {
      const code = 'export const current = status\n'
      expect(await rulesHit(code, 'src/lib/date.ts')).toContain('no-restricted-globals')
    })

    it('sends network calls through graphqlClient, not fetch', async () => {
      const code = "export const load = () => fetch('/graphql')\n"
      expect(await rulesHit(code, 'src/lib/date.ts')).toContain('no-restricted-globals')
    })

    it('still flags bare window globals where fetch is banned too', async () => {
      // The fetch block replaces the window-globals block's options, so it has
      // to repeat them; this would pass silently if it dropped them.
      const code = 'export const current = name\n'
      expect(await rulesHit(code, 'src/lib/date.ts')).toContain('no-restricted-globals')
    })

    it('lets tests stub and call fetch', async () => {
      const code = "export const load = () => fetch('/graphql')\n"
      expect(await rulesHit(code, 'src/lib/date.test.ts')).not.toContain('no-restricted-globals')
    })

    it('rejects a default export', async () => {
      const code = 'export default 1\n'
      expect(await rulesHit(code, 'src/lib/date.ts')).toContain('no-restricted-exports')
    })
  })

  describe('outside src/', () => {
    it('lets the api/ function import only the generated operations', async () => {
      const allowed = "export { UsersDocument } from '../../src/graphql/generated/graphql.js'\n"
      const refused = "export { formatDueDay } from '../../src/lib/date.js'\n"
      expect(await rulesHit(allowed, 'api/_lib/allowlist.ts')).not.toContain(
        'no-restricted-imports',
      )
      expect(await rulesHit(refused, 'api/_lib/allowlist.ts')).toContain('no-restricted-imports')
    })

    it('parses public/ scripts as classic scripts, so a module import fails', async () => {
      const [result] = await eslint.lintText("import { x } from './y.js'\n", {
        filePath: 'public/theme-init.js',
      })
      expect(result?.messages).toContainEqual(expect.objectContaining({ fatal: true }))
    })
  })

  describe('tests', () => {
    it('may build fixture DOM from HTML', async () => {
      const code = "document.body.innerHTML = '<p>Fixture</p>'\nexport {}\n"
      expect(await rulesHit(code, 'src/lib/date.test.ts')).not.toContain('no-restricted-properties')
    })

    it.each(['only', 'skip'])('rejects a leftover it.%s', async (modifier) => {
      const code = [
        "import { expect, it } from 'vitest'",
        `it.${modifier}('works', () => {`,
        '  expect(1).toBe(1)',
        '})',
        '',
      ].join('\n')
      expect(await rulesHit(code, 'src/lib/date.test.ts')).toContain('no-restricted-properties')
    })

    it('rejects a leftover screen.debug()', async () => {
      const code = "import { screen } from '@testing-library/react'\nscreen.debug()\n"
      expect(await rulesHit(code, 'src/lib/date.test.ts')).toContain('no-restricted-properties')
    })
  })
})
