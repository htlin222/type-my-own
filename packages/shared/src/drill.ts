import { sentencesOf } from './cloze'
import { cjkRatio } from './text'

type Gram = { gram: string; count: number; errors: number; ms: number }

/** The letter combinations worth drilling: the most often mistyped, then the slowest. */
export function weakGrams(ngrams: Gram[], each = 5): string[] {
  const pool = ngrams.filter((g) => g.count >= 8)
  const missed = pool.filter((g) => g.errors > 0).sort((a, b) => b.errors / b.count - a.errors / a.count).slice(0, each)
  const slow = [...pool].sort((a, b) => b.ms / b.count - a.ms / a.count).slice(0, each)
  return [...new Set([...missed, ...slow].map((g) => g.gram))]
}

/**
 * Real sentences from a book, chosen because they are dense in the given letter
 * combinations. Practising on prose keeps the drill readable, unlike generated
 * pseudo-words.
 */
export function pickDrillSentences(paragraphs: string[], grams: string[], count = 8): string[] {
  if (!grams.length) return []
  const scored: { s: string; score: number }[] = []
  const seen = new Set<string>()
  for (const p of paragraphs) {
    if (cjkRatio(p) > 0.2) continue
    for (const s of sentencesOf(p)) {
      if (s.length < 40 || s.length > 180 || seen.has(s)) continue
      seen.add(s)
      const lower = s.toLowerCase()
      let hits = 0
      for (const g of grams) for (let i = lower.indexOf(g); i >= 0; i = lower.indexOf(g, i + 1)) hits++
      if (hits >= 2) scored.push({ s, score: (hits / s.length) * 100 })
    }
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, count).map((x) => x.s)
}
