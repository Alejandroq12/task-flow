import { afterEach, describe, expect, it } from 'vitest'
import {
  isInOpenPanel,
  isTypingTarget,
  shouldIgnoreShortcut,
} from '@/components/layout/keyboard-shortcuts'

afterEach(() => {
  document.body.replaceChildren()
})

/** Appends `html` to the body and returns its first element. */
function mount(html: string): HTMLElement {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.append(host)
  const element = host.firstElementChild
  if (!(element instanceof HTMLElement)) throw new Error('nothing mounted')
  return element
}

/** Dispatches a keydown on `target` and returns the event once handled. */
function keydown(target: EventTarget, init: KeyboardEventInit & { prevent?: boolean } = {}) {
  const { prevent = false, ...rest } = init
  const event = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true, ...rest })
  if (prevent) event.preventDefault()
  target.dispatchEvent(event)
  return event
}

describe('isTypingTarget', () => {
  it.each([
    ['an input', '<input />'],
    ['a textarea', '<textarea></textarea>'],
    ['a select', '<select><option>a</option></select>'],
  ])('is true for %s', (_name, html) => {
    expect(isTypingTarget(mount(html))).toBe(true)
  })

  it('is true for an editable region', () => {
    const editable = mount('<div contenteditable="true"></div>')
    // jsdom does not derive isContentEditable from the attribute.
    Object.defineProperty(editable, 'isContentEditable', { value: true })
    expect(isTypingTarget(editable)).toBe(true)
  })

  it.each(['text', 'search', 'email', 'number', 'password', 'date'])(
    'is true for an input of type %s',
    (type) => {
      expect(isTypingTarget(mount(`<input type="${type}" />`))).toBe(true)
    },
  )

  it.each(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'])(
    'is false for an input of type %s, which takes no typed text',
    (type) => {
      expect(isTypingTarget(mount(`<input type="${type}" />`))).toBe(false)
    },
  )

  it('is false for buttons, links and the page', () => {
    expect(isTypingTarget(mount('<button type="button">Go</button>'))).toBe(false)
    expect(isTypingTarget(mount('<a href="/">Home</a>'))).toBe(false)
    expect(isTypingTarget(document.body)).toBe(false)
  })

  it('is false for targets that are not elements', () => {
    expect(isTypingTarget(null)).toBe(false)
    expect(isTypingTarget(window)).toBe(false)
  })
})

describe('isInOpenPanel', () => {
  /** A trigger and the panel it controls, which holds one option. */
  function mountPanel(expanded: boolean) {
    mount(
      `<button type="button" aria-expanded="${String(expanded)}" aria-controls="panel">Open</button>`,
    )
    const panel = mount('<div id="panel"><button type="button">Option</button></div>')
    return panel.querySelector('button')
  }

  it('is true inside the panel of an expanded trigger', () => {
    expect(isInOpenPanel(mountPanel(true))).toBe(true)
  })

  it('is false once the trigger collapses', () => {
    expect(isInOpenPanel(mountPanel(false))).toBe(false)
  })

  it('is false beside an expanded trigger that controls nothing', () => {
    mount('<button type="button" aria-expanded="true">Menu</button>')
    expect(isInOpenPanel(mount('<button type="button">Elsewhere</button>'))).toBe(false)
  })

  it('is false outside the panel and for non-node targets', () => {
    mountPanel(true)
    expect(isInOpenPanel(document.body)).toBe(false)
    expect(isInOpenPanel(window)).toBe(false)
    expect(isInOpenPanel(null)).toBe(false)
  })
})

describe('shouldIgnoreShortcut', () => {
  it('lets a plain key press on the page through', () => {
    expect(shouldIgnoreShortcut(keydown(document.body))).toBe(false)
  })

  it('lets Shift through, which some layouts need to type / or ?', () => {
    expect(shouldIgnoreShortcut(keydown(document.body, { key: '?', shiftKey: true }))).toBe(false)
  })

  it.each([
    ['Ctrl', { ctrlKey: true }],
    ['Meta', { metaKey: true }],
    ['Alt', { altKey: true }],
  ])('stands down when %s is held', (_name, modifier) => {
    expect(shouldIgnoreShortcut(keydown(document.body, modifier))).toBe(true)
  })

  it('stands down for a held-down key repeating', () => {
    expect(shouldIgnoreShortcut(keydown(document.body, { repeat: true }))).toBe(true)
  })

  it('stands down when another handler already took the key', () => {
    expect(shouldIgnoreShortcut(keydown(document.body, { prevent: true }))).toBe(true)
  })

  it('stands down while typing in a field', () => {
    expect(shouldIgnoreShortcut(keydown(mount('<input />')))).toBe(true)
  })

  it('stands down while a modal dialog is open', () => {
    mount('<div role="dialog" aria-modal="true"></div>')
    expect(shouldIgnoreShortcut(keydown(document.body))).toBe(true)
  })
})
