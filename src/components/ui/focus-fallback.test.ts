import { afterEach, describe, expect, it } from 'vitest'
import { focusableAncestor } from '@/components/ui/focus-fallback'

function mount(html: string) {
  document.body.innerHTML = html
}

function byId(id: string): HTMLElement {
  const element = document.getElementById(id)
  if (element === null) throw new Error(`#${id} not found`)
  return element
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('focusableAncestor', () => {
  it('finds the nearest ancestor that can take focus', () => {
    mount(`
      <main id="main" tabindex="-1">
        <section id="results" tabindex="-1">
          <div><button id="retry" type="button">Try again</button></div>
        </section>
      </main>
    `)
    expect(focusableAncestor(byId('retry'))).toBe(byId('results'))
  })

  it('skips the element itself, which is the one going away', () => {
    mount(`
      <main id="main" tabindex="-1">
        <div id="card" tabindex="0">card</div>
      </main>
    `)
    expect(focusableAncestor(byId('card'))).toBe(byId('main'))
  })

  it('returns null when no ancestor can take focus', () => {
    mount('<div><button id="retry" type="button">Try again</button></div>')
    expect(focusableAncestor(byId('retry'))).toBeNull()
  })
})
