import { vi } from 'vitest'

/** Whether a media query matches: one answer for every query, or decided per query. */
export type MediaMatcher = boolean | ((query: string) => boolean)

/**
 * A MediaQueryList built on jsdom's EventTarget, so listeners added with
 * `addEventListener`, the legacy `addListener` or `onchange` all hear a
 * change, and adding the same listener twice keeps one, as in a browser.
 */
class FakeMediaQueryList extends EventTarget {
  readonly media: string
  onchange: ((event: Event) => unknown) | null = null
  #matches: boolean
  /** Each attached change listener and the `once` flag it was added with. */
  readonly #listeners = new Map<EventListenerOrEventListenerObject, { once: boolean }>()

  constructor(media: string, matches: boolean) {
    super()
    this.media = media
    this.#matches = matches
  }

  get matches() {
    return this.#matches
  }

  /** Change listeners still attached, to check that a component cleans up. */
  get listenerCount() {
    return this.#listeners.size
  }

  override addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: AddEventListenerOptions | boolean,
  ) {
    const { once = false, signal }: AddEventListenerOptions =
      typeof options === 'object' ? options : {}
    // An aborted signal adds nothing; a duplicate keeps its first options.
    if (type === 'change' && listener && !signal?.aborted && !this.#listeners.has(listener)) {
      const registration = { once }
      this.#listeners.set(listener, registration)
      // Aborting removes the listener without a removeEventListener call. It
      // must not drop a later registration of the same listener, though.
      signal?.addEventListener(
        'abort',
        () => {
          if (this.#listeners.get(listener) === registration) this.#listeners.delete(listener)
        },
        { once: true },
      )
    }
    super.addEventListener(type, listener, options)
  }

  override removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: EventListenerOptions | boolean,
  ) {
    if (type === 'change' && listener) this.#listeners.delete(listener)
    super.removeEventListener(type, listener, options)
  }

  /** The deprecated Safari < 14 API, which some code still feature-detects. */
  addListener(listener: EventListener | null) {
    this.addEventListener('change', listener)
  }

  removeListener(listener: EventListener | null) {
    this.removeEventListener('change', listener)
  }

  /** Fires `change` (and `onchange`) only when the answer actually flips. */
  update(matches: boolean) {
    if (matches === this.#matches) return
    this.#matches = matches
    const event = Object.assign(new Event('change'), { matches, media: this.media })
    this.dispatchEvent(event)
    // A `once` listener has just run and been dropped by EventTarget.
    for (const [listener, { once }] of this.#listeners) {
      if (once) this.#listeners.delete(listener)
    }
    this.onchange?.(event)
  }
}

/**
 * Replaces `window.matchMedia`, which jsdom lacks, with one whose answers
 * the test controls. Pass `true`/`false` to answer every query alike (e.g. a
 * desktop-width viewport), or a function to decide per query. The stub is
 * removed after each test by `setup.ts`.
 *
 * `setMatches` changes the answer and fires `change` on every list whose
 * result flipped; wrap it in `act()` when a component is listening.
 *
 * @example
 * const media = stubMatchMedia((query) => query === '(prefers-color-scheme: dark)')
 * act(() => {
 *   media.setMatches(false)
 * })
 * expect(media.listenerCount()).toBe(0) // after unmount
 */
export function stubMatchMedia(initial: MediaMatcher = false) {
  let matcher = initial
  const evaluate = (query: string) => (typeof matcher === 'function' ? matcher(query) : matcher)
  const lists: FakeMediaQueryList[] = []

  const matchMedia = vi.fn((query: string) => {
    const list = new FakeMediaQueryList(query, evaluate(query))
    lists.push(list)
    return list as unknown as MediaQueryList
  })
  vi.stubGlobal('matchMedia', matchMedia)

  return {
    /** The stub itself, to assert which queries were asked. */
    matchMedia,
    /** Answers every list from now on with `next`, notifying those that flip. */
    setMatches(next: MediaMatcher) {
      matcher = next
      for (const list of lists) list.update(evaluate(list.media))
    },
    /** Change listeners attached across every list handed out so far. */
    listenerCount: () => lists.reduce((count, list) => count + list.listenerCount, 0),
  }
}
