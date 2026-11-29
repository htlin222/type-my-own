import { describe, expect, it } from 'vitest'
import { excerptForCloze, gapCorrect, makeCloze, usablePassage } from './cloze'

const PASSAGE =
  'Tidal pools form where the sea retreats from uneven rock. Each pool holds a small community that must survive hours of exposure before the water returns. Temperatures inside can rise quickly on a sunny afternoon, and the salt becomes more concentrated as moisture evaporates. Animals such as limpets clamp tightly against the stone to keep from drying out, while small fish hide beneath loose weed. When the tide comes back, it brings food and cooler water, and the residents resume feeding almost at once.'

describe('makeCloze', () => {
  const cloze = makeCloze(PASSAGE)!
  const gaps = cloze.parts.filter((p) => 'hidden' in p) as { shown: string; hidden: string }[]

  it('leaves the first sentence whole and cuts exactly ten gaps after it', () => {
    expect(cloze.parts[0]).toEqual({ text: 'Tidal pools form where the sea retreats from uneven rock. Each ' })
    expect(gaps).toHaveLength(10)
  })
  it('removes the second half of every second word, the larger half when the length is odd', () => {
    // Second sentence: Each [pool] holds [a → skipped, single letter] [small] community [that] ...
    expect(gaps.slice(0, 4)).toEqual([
      { shown: 'po', hidden: 'ol' },
      { shown: 'sm', hidden: 'all' },
      { shown: 'th', hidden: 'at' },
      { shown: 'sur', hidden: 'vive' },
    ])
  })
  it('reassembles into the original passage, so the answer key is the text itself', () => {
    expect(cloze.parts.map((p) => ('text' in p ? p.text : p.shown + p.hidden)).join('')).toBe(PASSAGE)
  })
  it('refuses passages that cannot carry ten gaps', () => {
    expect(makeCloze('One sentence only, however long it happens to run on for.')).toBeNull()
    expect(makeCloze('Short. Too short to test.')).toBeNull()
    expect(makeCloze('水壺已經在響了。她沒有理會。下雨了。')).toBeNull()
  })
})

describe('passage selection', () => {
  it('cuts a test-sized excerpt from book paragraphs at sentence boundaries', () => {
    const paragraphs = PASSAGE.split('. ').map((s) => (s.endsWith('.') ? s : s + '.'))
    const excerpt = excerptForCloze([paragraphs.slice(0, 3).join(' '), paragraphs.slice(3).join(' ')])!
    expect(excerpt.startsWith('Tidal pools')).toBe(true)
    expect(excerpt.split(' ').length).toBeGreaterThanOrEqual(55)
    expect(excerptForCloze(['Too little here.'])).toBeNull()
  })
  it('accepts only clean, right-sized model output', () => {
    expect(usablePassage(PASSAGE)).toBe(true)
    expect(usablePassage('Here is the paragraph:\n' + PASSAGE)).toBe(false)
    expect(usablePassage(PASSAGE + ' <script>')).toBe(false)
    expect(usablePassage('Too short. Really.')).toBe(false)
  })
  it('marks answers by exact spelling, ignoring case and stray spaces', () => {
    expect(gapCorrect('vive', ' VIVE ')).toBe(true)
    expect(gapCorrect('vive', 'vife')).toBe(false)
  })
})
