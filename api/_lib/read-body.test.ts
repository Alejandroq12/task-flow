// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { readBodyWithLimit } from './read-body.js'

const encoder = new TextEncoder()

function streamedRequest(chunks: (string | Uint8Array)[]) {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk)
      }
      controller.close()
    },
  })
  return new Request('https://taskflow.example/graphql', { method: 'POST', body, duplex: 'half' })
}

describe('readBodyWithLimit', () => {
  it('reads a body under the limit', async () => {
    const request = new Request('https://taskflow.example/graphql', {
      method: 'POST',
      body: '{"query":"{ a }"}',
    })
    expect(await readBodyWithLimit(request, 1024)).toBe('{"query":"{ a }"}')
  })

  it('joins a body that arrives in several chunks', async () => {
    const request = streamedRequest(['{"query":', '"{ a }"}'])
    expect(await readBodyWithLimit(request, 1024)).toBe('{"query":"{ a }"}')
  })

  it('accepts a body of exactly the limit', async () => {
    expect(await readBodyWithLimit(streamedRequest(['abcd']), 4)).toBe('abcd')
  })

  it('returns null once the body passes the limit', async () => {
    expect(await readBodyWithLimit(streamedRequest(['abc', 'de']), 4)).toBeNull()
  })

  it('counts bytes, not characters', async () => {
    // "é" is two bytes in UTF-8, so three of them are six bytes.
    expect(await readBodyWithLimit(streamedRequest(['ééé']), 5)).toBeNull()
  })

  it('decodes a multi-byte character split across chunks', async () => {
    const bytes = encoder.encode('é')
    const request = streamedRequest([bytes.slice(0, 1), bytes.slice(1)])
    expect(await readBodyWithLimit(request, 16)).toBe('é')
  })

  it('rejects bytes that are not valid UTF-8', async () => {
    const request = streamedRequest(['{"query":"', new Uint8Array([0xff, 0xfe]), '"}'])
    await expect(readBodyWithLimit(request, 64)).rejects.toThrow(TypeError)
  })

  it('reads a response body too', async () => {
    expect(await readBodyWithLimit(new Response('{"data":{}}'), 64)).toBe('{"data":{}}')
    expect(await readBodyWithLimit(new Response('x'.repeat(65)), 64)).toBeNull()
  })

  it('replaces invalid UTF-8 instead of throwing when not fatal', async () => {
    const request = streamedRequest(['a', new Uint8Array([0xff]), 'b'])
    expect(await readBodyWithLimit(request, 64, { fatal: false })).toBe('a\uFFFDb')
  })

  it('treats a request without a body as empty', async () => {
    const request = new Request('https://taskflow.example/graphql', { method: 'POST' })
    expect(await readBodyWithLimit(request, 16)).toBe('')
  })

  it('cancels the stream instead of reading past the limit', async () => {
    const cancel = vi.fn()
    let pulls = 0
    const body = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          pulls += 1
          controller.enqueue(encoder.encode('abc'))
        },
        cancel,
      },
      // No read-ahead, so `pulls` counts exactly the chunks the reader asked for.
      { highWaterMark: 0 },
    )

    expect(await readBodyWithLimit({ body }, 5)).toBeNull()
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(pulls).toBe(2)
  })
})
