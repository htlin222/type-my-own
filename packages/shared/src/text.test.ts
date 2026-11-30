import { describe, expect, it } from 'vitest'
import { charMatches, charsBefore, cleanParagraph, parseMarkdown, parseTxt, parseWikiExtract, prepareParagraph } from './text'
import { accuracy, levelFor, streak, wpm, xpFor } from './stats'

describe('charMatches', () => {
  it('is exact when strict', () => {
    expect(charMatches('’', "'", false)).toBe(false)
    expect(charMatches('a', 'a', false)).toBe(true)
  })
  it('folds quotes, dashes and full-width forms when forgiving', () => {
    expect(charMatches('’', "'", true)).toBe(true)
    expect(charMatches('“', '"', true)).toBe(true)
    expect(charMatches('—', '-', true)).toBe(true)
    expect(charMatches('，', ',', true)).toBe(true)
    expect(charMatches('。', '.', true)).toBe(true)
    expect(charMatches('a', 'A', true)).toBe(false)
  })
})

describe('paragraph cleaning', () => {
  it('collapses whitespace and expands ligatures', () => {
    expect(cleanParagraph('  The ﬁrst  line\n wraps­ here. ')).toBe('The first line wraps here.')
  })
  it('spells out the ellipsis only for non-CJK text in forgiving mode', () => {
    expect(prepareParagraph('Well… maybe', true)).toBe('Well... maybe')
    expect(prepareParagraph('Well… maybe', false)).toBe('Well… maybe')
    expect(prepareParagraph('嗯……好吧', true)).toBe('嗯……好吧')
  })
})

describe('parseTxt', () => {
  it('rejoins wrapped lines and finds chapters', () => {
    const book = parseTxt(
      'A short preface that runs\nacross two lines.\n\nCHAPTER I\n\nThe kettle was already\nwhistling.\n\nShe ignored it.\n\nChapter Two: After\n\nRain.\n',
      'Sample',
    )
    expect(book.chapters.map((c) => c.title)).toEqual(['Sample', 'CHAPTER I', 'Chapter Two: After'])
    expect(book.chapters[0]!.paragraphs).toEqual(['A short preface that runs across two lines.'])
    expect(book.chapters[1]!.paragraphs).toEqual(['The kettle was already whistling.', 'She ignored it.'])
  })
  it('does not mistake a sentence for a heading', () => {
    const book = parseTxt('Part of me wanted to leave.\n\nI stayed.')
    expect(book.chapters).toHaveLength(1)
    expect(book.chapters[0]!.paragraphs).toHaveLength(2)
  })
  it('treats each line of CJK text as a paragraph', () => {
    const book = parseTxt('第一章 清晨\n　　水壺已經在響了。\n　　她沒有理會。\n第二章 之後\n　　下雨了。')
    expect(book.chapters.map((c) => c.title)).toEqual(['第一章 清晨', '第二章 之後'])
    expect(book.chapters[0]!.paragraphs).toEqual(['水壺已經在響了。', '她沒有理會。'])
  })
  it('strips Project Gutenberg boilerplate', () => {
    const book = parseTxt('License text\n\n*** START OF THE PROJECT GUTENBERG EBOOK SAMPLE ***\n\nBody.\n\n*** END OF THE PROJECT GUTENBERG EBOOK SAMPLE ***\n\nMore license')
    expect(book.chapters[0]!.paragraphs).toEqual(['Body.'])
  })
  it('chunks long books without chapters', () => {
    const book = parseTxt(Array.from({ length: 200 }, (_, i) => `Paragraph ${i}.`).join('\n\n'))
    expect(book.chapters).toHaveLength(4)
    expect(book.chapters[1]!.title).toBe('Part 2')
  })
})

describe('parseWikiExtract', () => {
  it('splits sections and drops reference lists', () => {
    const book = parseWikiExtract('Lead text.\n\n== History ==\nOld.\n=== Detail ===\nFine.\n=== Notes ===\nSkip this.\n==== More notes ====\nSkip this too.\n=== People ===\nNames.\n== References ==\nRef 1', 'Topic')
    expect(book.chapters.map((c) => c.title)).toEqual(['Topic', 'History'])
    expect(book.chapters[1]!.paragraphs).toEqual(['Old.', 'Detail', 'Fine.', 'People', 'Names.'])
    expect(book.chapters[1]!.headings).toEqual({ 1: 3, 3: 3 })
  })
})

describe('parseMarkdown', () => {
  it('preserves heading levels without treating code or hashtags as headings', () => {
    const { chapters } = parseMarkdown('# Title\nBody.\n### C# title ###\n```sh\n# comment\n```\n###### Detail\n#hashtag', 'Notes')
    expect(chapters[0]?.headings).toEqual({ 0: 1, 2: 3, 4: 6 })
    expect(chapters[0]?.paragraphs).toEqual(['Title', 'Body.', 'C# title', '```sh # comment ```', 'Detail', '#hashtag'])
  })
})

describe('progress and scoring', () => {
  it('counts characters before a position', () => {
    const content = { chapters: [{ title: 'a', paragraphs: ['12345', '123'] }, { title: 'b', paragraphs: ['12'] }] }
    expect(charsBefore(content, 0, 1)).toBe(5)
    expect(charsBefore(content, 1, 0)).toBe(8)
    expect(charsBefore(content, 1, 1)).toBe(10)
  })
  it('computes wpm, accuracy, xp and level', () => {
    expect(wpm(300, 60000)).toBe(60)
    expect(wpm(10, 500)).toBe(0)
    expect(accuracy(100, 5)).toBeCloseTo(0.95)
    expect(xpFor(1000, 0.99)).toBe(125)
    expect(xpFor(1000, 0.8)).toBe(75)
    expect(levelFor(0).level).toBe(1)
    expect(levelFor(400)).toEqual({ level: 3, floor: 400, next: 900 })
  })
  it('counts a streak that may not include today yet', () => {
    const today = new Date(2026, 10, 29)
    expect(streak(['2026-11-28', '2026-11-27', '2026-11-25'], today)).toBe(2)
    expect(streak(['2026-11-29', '2026-11-28'], today)).toBe(2)
    expect(streak([], today)).toBe(0)
  })
})
