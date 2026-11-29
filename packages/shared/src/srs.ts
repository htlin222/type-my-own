/**
 * Spaced repetition for saved words. A simplified SM-2 with a two-way grade:
 * a word typed correctly on the first try moves further out; a miss comes back
 * within minutes and its later intervals grow more slowly.
 */
export interface Card {
  reps: number
  intervalDays: number
  ease: number
  lapses: number
  dueAt: number
}

const DAY = 86400000
export const RELEARN_MS = 10 * 60 * 1000
export const KNOWN_AFTER_DAYS = 21

export const newCard = (now: number): Card => ({ reps: 0, intervalDays: 0, ease: 2.3, lapses: 0, dueAt: now })

export function schedule(card: Card, correct: boolean, now: number): Card {
  if (!correct) {
    return { reps: 0, intervalDays: 0, ease: Math.max(1.3, card.ease - 0.2), lapses: card.lapses + 1, dueAt: now + RELEARN_MS }
  }
  const reps = card.reps + 1
  const intervalDays = reps === 1 ? 1 : reps === 2 ? 3 : Math.min(365, Math.round(card.intervalDays * card.ease))
  return { reps, intervalDays, ease: Math.min(2.8, card.ease + 0.05), lapses: card.lapses, dueAt: now + intervalDays * DAY }
}

/** What was selected in the book, reduced to the word or short phrase itself. */
export function cleanWord(selection: string): string {
  return selection
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .slice(0, 60)
}

export const lookupable = (selection: string) => {
  const w = cleanWord(selection)
  return w.length >= 2 && w.split(' ').length <= 3 && /^[\p{Script=Latin}\p{N} '’-]+$/u.test(w)
}

/** The saved sentence with the word cut out, for review. Null if the word is no longer in it. */
export function gapSentence(sentence: string, word: string): { before: string; answer: string; after: string } | null {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').exec(sentence)
  if (!m) return null
  return { before: sentence.slice(0, m.index), answer: m[0], after: sentence.slice(m.index + m[0].length) }
}

export const sameWord = (answer: string, typed: string) => typed.trim().toLowerCase().replace(/’/g, "'") === answer.toLowerCase().replace(/’/g, "'")
