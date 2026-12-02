import { vi } from 'vitest'

/** A DOMRectList holding `rects`, as `getClientRects()` returns. */
function rectList(rects: DOMRect[]): DOMRectList {
  return Object.assign([...rects], {
    item: (index: number) => rects[index] ?? null,
  }) as unknown as DOMRectList
}

/**
 * jsdom lays nothing out, so `getClientRects()` is empty for every element
 * and code that skips what is not rendered (focus traps, the first visible
 * option of a menu) treats the whole page as hidden. This gives every element
 * one 10×10 box, except those `isHidden` picks out, which stand in for
 * `display: none`. Restored after each test by `setup.ts`.
 *
 * @example
 * // The shortcuts button is display:none below lg.
 * stubLayoutBoxes((element) => element.textContent.includes('Keyboard shortcuts'))
 */
export function stubLayoutBoxes(isHidden: (element: Element) => boolean = () => false) {
  function getClientRects(this: Element) {
    return rectList(isHidden(this) ? [] : [new DOMRect(0, 0, 10, 10)])
  }
  return vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(getClientRects)
}
