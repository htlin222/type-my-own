export const SESSION_BATCH_SIZE = 100

/** Standard words per minute: five characters count as one word. */
export function wpm(chars: number, ms: number): number {
  if (ms < 1000 || chars <= 0) return 0
  return chars / 5 / (ms / 60000)
}

export function accuracy(keystrokes: number, errors: number): number {
  if (keystrokes <= 0) return 1
  return Math.max(0, (keystrokes - errors) / keystrokes)
}

/** One XP per ten correct characters, scaled so careful typing pays more than fast, sloppy typing. */
export function xpFor(chars: number, acc: number): number {
  const mult = acc >= 0.98 ? 1.25 : acc >= 0.95 ? 1.1 : acc >= 0.9 ? 1 : 0.75
  return Math.floor((chars / 10) * mult)
}

export function levelFor(xp: number): { level: number; floor: number; next: number } {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1
  return { level, floor: (level - 1) ** 2 * 100, next: level ** 2 * 100 }
}

export function localDay(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Consecutive days with typing, counting back from today (or yesterday if today is still empty). */
export function streak(days: Iterable<string>, today = new Date()): number {
  const set = new Set(days)
  const d = new Date(today)
  if (!set.has(localDay(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (set.has(localDay(d))) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}
