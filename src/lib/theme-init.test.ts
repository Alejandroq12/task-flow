import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import source from '../../public/theme-init.js?raw'

// public/theme-init.js runs before the bundle and repeats theme.ts's storage
// key, default and colours. These tests run it and check it paints exactly
// what theme.ts would, so the two cannot drift apart unnoticed.

function runInitScript() {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- runs the shipped file as the browser would
  ;(new Function(source) as () => void)()
}

function mockColorScheme(prefersDark: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: prefersDark,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  )
}

let meta: HTMLMetaElement

function painted() {
  return { theme: document.documentElement.dataset.theme, color: meta.content }
}

function resetPage() {
  delete document.documentElement.dataset.theme
  meta.content = ''
}

beforeEach(() => {
  localStorage.clear()
  meta = document.createElement('meta')
  meta.name = 'theme-color'
  document.head.append(meta)
  resetPage()
})

afterEach(() => {
  meta.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('theme-init.js', () => {
  it('paints the dark theme when nothing is saved', () => {
    runInitScript()
    expect(painted()).toEqual({ theme: 'dark', color: '#222528' })
  })

  it('paints a saved light theme', () => {
    localStorage.setItem('task-flow:theme', 'light')
    runInitScript()
    expect(painted()).toEqual({ theme: 'light', color: '#eceef1' })
  })

  it('does not throw when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(runInitScript).not.toThrow()
    expect(painted().theme).toBe('dark')
  })

  describe.each([
    ['light', false],
    ['dark', true],
    ['system', true],
    ['system', false],
    ['bogus', false],
    [null, false],
  ])('with %j saved and an OS preferring dark: %j', (saved, prefersDark) => {
    it('paints what theme.ts applies', async () => {
      if (saved !== null) localStorage.setItem('task-flow:theme', saved)
      mockColorScheme(prefersDark)

      runInitScript()
      const fromScript = painted()

      resetPage()
      vi.resetModules()
      const { watchTheme } = await import('@/lib/theme')
      const stop = watchTheme()
      stop()

      expect(fromScript).toEqual(painted())
    })
  })
})
