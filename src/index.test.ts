import { describe, expect, it } from 'vitest'
import * as honoFeed from './index'

describe('package root', () => {
  it('exports the documented runtime API', () => {
    expect(Object.keys(honoFeed).sort()).toEqual([
      'Feed',
      'feedExtensionMap',
      'feedMiddleware',
      'lintInput',
      'notifyHub',
      'paginate',
      'serveFeed',
      'serveOpml',
      'toAtom',
      'toJSONFeed',
      'toOPML',
      'toRSS',
      'validateInput',
    ])
  })

  it('serializes with the exported functions', () => {
    const input = {
      options: { title: 't', link: 'https://example.com/', author: { name: 'a' } },
      items: [{ title: 'post', link: 'https://example.com/1', content: '<p>body</p>' }],
    }
    expect(honoFeed.toRSS(input)).toContain('<rss version="2.0"')
    expect(honoFeed.toAtom(input)).toContain('xmlns="http://www.w3.org/2005/Atom"')
    expect(JSON.parse(honoFeed.toJSONFeed(input)).version).toBe('https://jsonfeed.org/version/1.1')
  })
})
