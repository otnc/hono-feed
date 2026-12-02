/** Normalize a field that takes one value or several (`author`, `enclosure`, `hub`) into a list; unset means an empty one. */
export function toList<T>(value: T | T[] | undefined): T[] {
  if (!value) return []
  return Array.isArray(value) ? value : [value]
}
