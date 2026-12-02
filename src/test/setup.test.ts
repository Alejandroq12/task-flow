import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { onlineManager } from '@tanstack/react-query'

// setup.ts works in an afterEach hook, so the only way to see it is from the
// test that runs next. The second test depends on the first having run, which
// is why both sit in one describe and the order is spelled out.
describe('the shared afterEach in setup.ts', () => {
  it('step 1: leaves state behind on purpose', () => {
    render(createElement('p', null, 'Left over'))
    const stray = document.createElement('button')
    stray.textContent = 'Appended by hand'
    document.body.append(stray)
    stray.focus()
    window.localStorage.setItem('task-flow:theme', 'light')
    window.sessionStorage.setItem('task-flow:collapsed', '["DONE"]')
    document.documentElement.dataset.theme = 'light'
    document.title = 'Left over · Task Flow'
    window.history.pushState(null, '', '/left-over?q=Slack#main')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2000-01-01T00:00:00Z'))
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    vi.stubEnv('VITE_LEFT_OVER', 'yes')
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    onlineManager.setOnline(false)

    expect(screen.getByText('Left over')).toBeInTheDocument()
  })

  it('step 2: starts from a clean page, title, URL, storage, theme, clock, globals, spies and network', () => {
    expect(screen.queryByText('Left over')).not.toBeInTheDocument()
    expect(screen.queryByText('Appended by hand')).not.toBeInTheDocument()
    expect(document.body).toBeEmptyDOMElement()
    expect(document.activeElement).toBe(document.body)
    expect(window.localStorage).toHaveLength(0)
    expect(window.sessionStorage).toHaveLength(0)
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(document.title).toBe('')
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/')
    expect(vi.isFakeTimers()).toBe(false)
    expect(new Date().getFullYear()).toBeGreaterThan(2000)
    // jsdom has no working matchMedia of its own (the environment may still
    // declare the key with an undefined value).
    expect(Reflect.get(window, 'matchMedia')).toBeUndefined()
    // vite-env.d.ts turns on strictImportMetaEnv, so an undeclared key can't
    // be read as a property; look it up by name.
    expect(import.meta.env).not.toHaveProperty('VITE_LEFT_OVER')
    expect(vi.isMockFunction(console.error)).toBe(false)
    expect(onlineManager.isOnline()).toBe(true)
  })
})
