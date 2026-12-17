import { describe, expect, it } from 'vitest'
import { resolveEtag, weakEtag } from './etag'

describe('weakEtag', () => {
  it('matches the FNV-1a 64-bit test vectors', () => {
    expect(weakEtag('')).toBe('W/"cbf29ce484222325"')
    expect(weakEtag('a')).toBe('W/"af63dc4c8601ec8c"')
    expect(weakEtag('foobar')).toBe('W/"85944171f73967e8"')
  })
})

describe('resolveEtag', () => {
  it('falls back to the built-in weak hash when no custom function is given', () => {
    expect(resolveEtag('body')).toBe(weakEtag('body'))
  })

  it("wraps a custom function's bare tag as a weak validator", () => {
    expect(resolveEtag('body', () => 'rev-42')).toBe('W/"rev-42"')
  })

  it("uses a custom function's already-quoted tag verbatim (weak or strong)", () => {
    expect(resolveEtag('body', () => '"rev-42"')).toBe('"rev-42"')
    expect(resolveEtag('body', () => 'W/"rev-42"')).toBe('W/"rev-42"')
  })

  it('rejects a custom tag containing a double quote, which If-None-Match could never match', () => {
    expect(() => resolveEtag('body', () => '{"v":1}')).toThrow(TypeError)
    expect(() => resolveEtag('body', () => '"rev-42')).toThrow(TypeError)
  })

  it('rejects a custom tag containing a control character', () => {
    expect(() => resolveEtag('body', () => 'rev	42')).toThrow(TypeError)
  })

  it('rejects an already-quoted tag whose characters are not etagc (RFC 9110 §8.8.3)', () => {
    expect(() => resolveEtag('body', () => '"a\nb"')).toThrow(TypeError)
    expect(() => resolveEtag('body', () => 'W/"a b"')).toThrow(TypeError)
    expect(() => resolveEtag('body', () => '"版"')).toThrow(TypeError)
  })

  it('rejects a bare tag that would wrap into a malformed entity-tag', () => {
    expect(() => resolveEtag('body', () => 'rev 42')).toThrow(TypeError)
  })

  it('passes the body through to the custom function', () => {
    expect(resolveEtag('the-body', (body) => body.toUpperCase())).toBe('W/"THE-BODY"')
  })
})
