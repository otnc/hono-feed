import { describe, expect, it } from 'vitest'
import { latestDate, parseHttpDate, rfc822, rfc3339 } from './date'

describe('date utils', () => {
  it('formats RFC822 (GMT) and RFC3339', () => {
    const d = new Date('2026-06-29T00:00:00Z')
    expect(rfc822(d)).toBe('Mon, 29 Jun 2026 00:00:00 GMT')
    expect(rfc3339(d)).toBe('2026-06-29T00:00:00.000Z')
  })

  it('latestDate picks the max across updated/published', () => {
    const items = [
      { title: 'a', published: new Date('2026-01-01T00:00:00Z') },
      {
        title: 'b',
        updated: new Date('2026-03-01T00:00:00Z'),
        published: new Date('2026-02-01T00:00:00Z'),
      },
    ]
    expect(latestDate(items)?.toISOString()).toBe('2026-03-01T00:00:00.000Z')
    expect(latestDate([])).toBeUndefined()
  })
})

describe('parseHttpDate', () => {
  const expected = Date.UTC(1994, 10, 6, 8, 49, 37)

  it('reads the three HTTP-date forms of RFC 9110 §5.6.7 as GMT', () => {
    expect(parseHttpDate('Sun, 06 Nov 1994 08:49:37 GMT')).toBe(expected)
    expect(parseHttpDate('Sunday, 06-Nov-94 08:49:37 GMT', new Date('2026-01-01'))).toBe(expected)
    expect(parseHttpDate('Sun Nov  6 08:49:37 1994')).toBe(expected)
  })

  it('reads a two-digit RFC 850 year more than 50 years ahead as the past century', () => {
    const now = new Date('2026-01-01T00:00:00Z')
    expect(parseHttpDate('Wednesday, 01-Jan-76 00:00:00 GMT', now)).toBe(Date.UTC(2076, 0, 1))
    expect(parseHttpDate('Saturday, 01-Jan-77 00:00:00 GMT', now)).toBe(Date.UTC(1977, 0, 1))
  })

  it('rejects anything that is not an HTTP-date', () => {
    for (const value of [
      '2026-06-01',
      '2026-06-01T00:00:00Z',
      'Sun, 06 Nov 1994 08:49:37 +0000',
      'Sun, 31 Feb 1994 08:49:37 GMT',
      'Sun, 06 Nov 1994 24:00:00 GMT',
      'not-a-date',
    ]) {
      expect(parseHttpDate(value), value).toBeUndefined()
    }
  })
})
