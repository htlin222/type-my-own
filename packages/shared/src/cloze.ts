import { cjkRatio } from './text'

/**
 * "Complete the Words", the first Reading task of the TOEFL iBT format used since
 * January 2026: a paragraph of roughly 70 to 100 words whose first sentence is left
 * whole; after it, the second half of every second word is removed until there are
 * ten gaps, and the test-taker types the missing letters.
 *
 * The gaps are cut here by rule, never by a language model, so the answer key is
 * always exactly the text that was removed.
 */
export const CLOZE = { gaps: 10, minWords: 55, maxWords: 130, targetWords: 90, contextChars: 3000 }

export type ClozePart = { text: string } | { shown: string; hidden: string }
export interface Cloze {
  parts: ClozePart[]
  gaps: number
}

const SENTENCE = /[^.!?]+[.!?]+["'”’)]*\s*|[^.!?]+$/g
export const sentencesOf = (text: string): string[] => (text.match(SENTENCE) ?? []).map((s) => s.trim()).filter(Boolean)
const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length

/** Returns null when the passage cannot carry a full set of gaps (too short, one sentence, not English). */
export function makeCloze(passage: string, gaps = CLOZE.gaps): Cloze | null {
  const text = passage.replace(/\s+/g, ' ').trim()
  if (cjkRatio(text) > 0.2) return null
  const sentences = sentencesOf(text)
  if (sentences.length < 2) return null
  const first = sentences[0]!
  const rest = text.slice(text.indexOf(first) + first.length)

  const parts: ClozePart[] = [{ text: first }]
  const push = (t: string) => {
    const last = parts[parts.length - 1]!
    if ('text' in last) last.text += t
    else parts.push({ text: t })
  }
  let made = 0
  let nth = 0
  // Split into words and the spaces or punctuation between them, keeping both.
  for (const piece of rest.split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/)) {
    const isWord = /^[A-Za-z]/.test(piece)
    if (!isWord) {
      push(piece)
      continue
    }
    nth++
    // Every second word, skipping ones that cannot be halved fairly: single letters and compounds.
    if (made < gaps && nth % 2 === 0 && /^[A-Za-z]{2,}$/.test(piece)) {
      const keep = Math.floor(piece.length / 2) // the larger half is removed when the length is odd
      parts.push({ shown: piece.slice(0, keep), hidden: piece.slice(keep) })
      made++
    } else {
      if (made < gaps && nth % 2 === 0) nth-- // let the next word take this one's turn
      push(piece)
    }
  }
  return made === gaps ? { parts, gaps: made } : null
}

/** Cuts a test-sized excerpt straight from the book, starting at a sentence boundary. */
export function excerptForCloze(paragraphs: string[], target = CLOZE.targetWords): string | null {
  const sentences = paragraphs.flatMap((p) => sentencesOf(p))
  for (let start = 0; start < sentences.length; start++) {
    let out = ''
    for (let i = start; i < sentences.length && wordCount(out) < target; i++) out += (out ? ' ' : '') + sentences[i]
    if (wordCount(out) >= CLOZE.minWords && wordCount(out) <= CLOZE.maxWords && makeCloze(out)) return out
  }
  return null
}

/** Is a model-written passage fit to become a test? */
export function usablePassage(passage: string): boolean {
  const n = wordCount(passage)
  return n >= CLOZE.minWords && n <= CLOZE.maxWords && !/[\u0000-\u001F<>{}[\]]/.test(passage) && makeCloze(passage) !== null
}

/** Exact spelling, as on the test; capitalisation is not penalised. */
export const gapCorrect = (hidden: string, answer: string) => answer.trim().toLowerCase() === hidden.toLowerCase()
