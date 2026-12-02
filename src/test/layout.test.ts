import { describe, expect, it } from 'vitest'
import { stubLayoutBoxes } from '@/test/layout'

function element(html: string): Element {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.append(host)
  const first = host.firstElementChild
  if (first === null) throw new Error('nothing mounted')
  return first
}

describe('stubLayoutBoxes', () => {
  it('starts from jsdom reporting no boxes at all', () => {
    expect(element('<button>Save</button>').getClientRects()).toHaveLength(0)
  })

  it('gives every element one box by default', () => {
    stubLayoutBoxes()
    const rects = element('<button>Save</button>').getClientRects()
    expect(rects).toHaveLength(1)
    expect(rects.item(0)?.width).toBe(10)
    expect(rects[0]?.height).toBe(10)
    expect(rects.item(1)).toBeNull()
  })

  it('leaves the elements it is told are hidden without a box', () => {
    stubLayoutBoxes((candidate) => candidate.closest('[data-hidden]') !== null)
    const visible = element('<button>Shown</button>')
    const hidden = element('<div data-hidden><button>Hidden</button></div>').firstElementChild
    expect(visible.getClientRects()).toHaveLength(1)
    expect(hidden?.getClientRects()).toHaveLength(0)
  })

  it('returns the spy, so a test can see what was measured', () => {
    const spy = stubLayoutBoxes()
    const button = element('<button>Save</button>')
    button.getClientRects()
    expect(spy.mock.contexts).toEqual([button])
  })
})
