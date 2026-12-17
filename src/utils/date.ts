import type { FeedItem } from '../types'

/** Throw a `TypeError` naming `label` unless `d` is unset or a valid `Date`. */
export function assertValidDate(d: Date | undefined, label: string): void {
  if (d === undefined) return
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) {
    throw new TypeError(`hono-feed: ${label} must be a valid Date`)
  }
}

/** RFC822 for RSS. `toUTCString()` yields GMT with a 4-digit year. */
export function rfc822(date: Date): string {
  return date.toUTCString()
}

/** RFC3339 for Atom / JSON. */
export function rfc3339(date: Date): string {
  return date.toISOString()
}

/** Latest date across items (updated/published); used to backfill lastModified. */
export function latestDate(items: FeedItem[]): Date | undefined {
  let max: Date | undefined
  for (const item of items) {
    max = laterOf(max, item.updated)
    max = laterOf(max, item.published)
  }
  return max
}

// The candidate wins only when it's a valid Date newer than the current best.
function laterOf(best: Date | undefined, candidate: Date | undefined): Date | undefined {
  if (!(candidate instanceof Date) || Number.isNaN(candidate.getTime())) return best
  return !best || candidate > best ? candidate : best
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH = MONTHS.join('|')
const DAY = '(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)'
const TIME = '(\\d{2}):(\\d{2}):(\\d{2})'
const IMF_FIXDATE = new RegExp(`^${DAY}, (\\d{2}) (${MONTH}) (\\d{4}) ${TIME} GMT$`)
const RFC850_DATE = new RegExp(
  `^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\\d{2})-(${MONTH})-(\\d{2}) ${TIME} GMT$`,
)
const ASCTIME_DATE = new RegExp(`^${DAY} (${MONTH}) ( \\d|\\d{2}) ${TIME} (\\d{4})$`)

/**
 * Milliseconds for an HTTP-date (RFC 9110 §5.6.7): IMF-fixdate, or the obsolete RFC 850 and asctime forms a recipient must still accept, all in GMT. `undefined` for anything else, including dates `Date.parse` would read, such as ISO 8601. `now` anchors RFC 850's two-digit year.
 */
export function parseHttpDate(value: string, now = new Date()): number | undefined {
  const imf = IMF_FIXDATE.exec(value)
  if (imf) return utc(Number(imf[3]), imf[2], imf[1], imf[4], imf[5], imf[6])

  const rfc850 = RFC850_DATE.exec(value)
  if (rfc850) {
    // §5.6.7: a two-digit year more than 50 years ahead is the most recent past year with those digits.
    const thisYear = now.getUTCFullYear()
    const sameCentury = thisYear - (thisYear % 100) + Number(rfc850[3])
    const year = sameCentury > thisYear + 50 ? sameCentury - 100 : sameCentury
    return utc(year, rfc850[2], rfc850[1], rfc850[4], rfc850[5], rfc850[6])
  }

  const asctime = ASCTIME_DATE.exec(value)
  if (asctime)
    return utc(Number(asctime[6]), asctime[1], asctime[2], asctime[3], asctime[4], asctime[5])
  return undefined
}

// Date.UTC rolls an out-of-range field over into the next one (31 Feb becomes 3 Mar), so the result is only kept when every field comes back unchanged.
function utc(
  year: number,
  monthName: string,
  day: string,
  hour: string,
  minute: string,
  second: string,
): number | undefined {
  const month = MONTHS.indexOf(monthName)
  const ms = Date.UTC(year, month, Number(day), Number(hour), Number(minute), Number(second))
  const d = new Date(ms)
  const unchanged =
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month &&
    d.getUTCDate() === Number(day) &&
    d.getUTCHours() === Number(hour) &&
    d.getUTCMinutes() === Number(minute) &&
    d.getUTCSeconds() === Number(second)
  return unchanged ? ms : undefined
}
