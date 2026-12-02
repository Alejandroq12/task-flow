/**
 * Where focus goes when the control holding it is about to leave the page:
 * the nearest ancestor that can take focus, such as a results region or
 * `<main>` with `tabindex="-1"`. A keyboard user then carries on from about the
 * same place instead of from the top of the document, where focus lands once
 * its element is removed. Null when no ancestor can take it.
 */
export function focusableAncestor(element: Element): HTMLElement | null {
  return element.parentElement?.closest<HTMLElement>('[tabindex]') ?? null
}
