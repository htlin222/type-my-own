import type { BookContent, Chapter } from './types'

const CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/

export function isCjk(ch: string | undefined): boolean {
  return !!ch && CJK.test(ch)
}

export function cjkRatio(text: string): number {
  const sample = text.slice(0, 4000).replace(/\s/g, '')
  if (!sample) return 0
  let n = 0
  for (const ch of sample) if (CJK.test(ch)) n++
  return n / sample.length
}

const LIGATURES: Record<string, string> = { ﬀ: 'ff', ﬁ: 'fi', ﬂ: 'fl', ﬃ: 'ffi', ﬄ: 'ffl', ﬅ: 'st', ﬆ: 'st' }

/** Applied once at import: the stored text is what the typist sees. */
export function cleanParagraph(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[­​-‍⁠﻿]/g, '')
    .replace(/[ﬀ-ﬆ]/g, (m) => LIGATURES[m] ?? m)
    .replace(/[\s  -   ]+/g, ' ')
    .replace(/^[ 　]+|[ 　]+$/g, '')
}

/** Applied at display time. Forgiving mode spells out characters most keyboards cannot type directly. */
export function prepareParagraph(text: string, forgiving: boolean): string {
  if (!forgiving || CJK.test(text)) return text
  return text.replace(/…/g, '...')
}

function fold(ch: string): string {
  const code = ch.charCodeAt(0)
  if (code < 0x80) return ch
  if ('“”„‟«»″'.includes(ch)) return '"'
  if ('‘’‚‛′´`'.includes(ch)) return "'"
  if ('‐‑‒–—―−'.includes(ch)) return '-'
  if (ch === ' ' || ch === '　' || (code >= 0x2000 && code <= 0x200a)) return ' '
  if (ch === '。') return '.'
  if (ch === '、') return ','
  if (code >= 0xff01 && code <= 0xff5e) return String.fromCharCode(code - 0xfee0)
  return ch
}

/**
 * Does the typed character count as the expected one?
 * Forgiving mode treats curly and straight quotes, every kind of dash, and
 * full-width and half-width punctuation as the same key.
 */
export function charMatches(expected: string, typed: string, forgiving: boolean): boolean {
  if (expected === typed) return true
  if (!forgiving) return false
  const a = fold(expected)
  const b = fold(typed)
  return a === b || (a === "'" && b === '`')
}

export function countChars(content: BookContent): number {
  let n = 0
  for (const c of content.chapters) for (const p of c.paragraphs) n += p.length
  return n
}

/** Characters before a position, used for the progress percentage. */
export function charsBefore(content: BookContent, chapter: number, paragraph: number): number {
  let n = 0
  for (let c = 0; c < content.chapters.length && c <= chapter; c++) {
    const ps = content.chapters[c]!.paragraphs
    const end = c < chapter ? ps.length : Math.min(paragraph, ps.length)
    for (let p = 0; p < end; p++) n += ps[p]!.length
  }
  return n
}

const NUM_WORD =
  '(?:(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|first|second|third|fourth|fifth|last|the first|the second|the third|the last)'
const HEADING = new RegExp(
  '^(?:' +
    `(?:chapter|book|part|volume|canto|act|scene|letter|stave|section)\\s+(?:\\d+|[ivxlcdm]+|${NUM_WORD})\\b[^,;]{0,60}` +
    '|(?:prologue|epilogue|preface|introduction|foreword|afterword|interlude)' +
    '|第\\s*[0-9０-９零〇一二三四五六七八九十百千兩两]+\\s*[章回卷節节部篇集幕話话].{0,30}' +
    '|(?:序|序章|序言|楔子|前言|引子|後記|后记|尾聲|尾声|番外.{0,20})' +
    ')$',
  'i',
)

export function looksLikeHeading(block: string): boolean {
  return block.length <= 80 && (HEADING.test(block) || /^[IVXLCDM]{1,7}\.?$/.test(block))
}

function joinLines(lines: string[]): string {
  let out = ''
  for (const line of lines) {
    const t = line.trim()
    if (!t) continue
    if (!out) out = t
    else out += isCjk(out[out.length - 1]) && isCjk(t[0]) ? t : ' ' + t
  }
  return out
}

function stripGutenberg(text: string): string {
  const start = text.match(/\*\*\* ?START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i)
  if (start) text = text.slice(start.index! + start[0].length)
  const end = text.search(/\*\*\* ?END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK/i)
  if (end >= 0) text = text.slice(0, end)
  return text
}

/** Break up a book that has no detectable chapters so progress has landmarks. */
export function chunkChapter(ch: Chapter, size = 50): Chapter[] {
  if (ch.paragraphs.length <= size * 1.5) return [ch]
  const out: Chapter[] = []
  for (let i = 0; i < ch.paragraphs.length; i += size) {
    out.push({ title: `Part ${out.length + 1}`, paragraphs: ch.paragraphs.slice(i, i + size) })
  }
  return out
}

/**
 * Plain text to chapters. Latin text is split on blank lines with hard-wrapped
 * lines rejoined; CJK text, which is usually one paragraph per line, is split on
 * every line.
 */
export function parseTxt(raw: string, fallbackTitle = 'Text'): BookContent {
  const text = stripGutenberg(raw.replace(/\r\n?/g, '\n').replace(/^﻿/, ''))
  const blocks =
    cjkRatio(text) > 0.3
      ? text.split('\n').map((l) => cleanParagraph(l))
      : text.split(/\n[ \t]*\n+/).map((b) => cleanParagraph(joinLines(b.split('\n'))))

  const chapters: Chapter[] = []
  let current: Chapter = { title: fallbackTitle, paragraphs: [] }
  for (const block of blocks) {
    if (!block) continue
    if (looksLikeHeading(block)) {
      if (current.paragraphs.length) chapters.push(current)
      current = { title: block, paragraphs: [] }
    } else if (!/^[\s*_=~·•.-]+$/.test(block)) {
      current.paragraphs.push(block)
    }
  }
  if (current.paragraphs.length) chapters.push(current)
  if (chapters.length === 1) return { chapters: chunkChapter(chapters[0]!) }
  return { chapters }
}

/** Wikipedia plain-text extracts mark sections as "== Title ==". */
export function parseWikiExtract(extract: string, title: string): BookContent {
  const skip = /^(see also|references|external links|further reading|notes|citations|bibliography|sources|參見|参见|參考文獻|参考文献|外部連結|外部链接|注釋|注释|延伸閱讀)$/i
  const chapters: Chapter[] = []
  let current: Chapter | null = { title, paragraphs: [] }
  for (const line of extract.split('\n')) {
    const h = line.match(/^(={2,})\s*(.+?)\s*\1$/)
    if (h) {
      if (h[1]!.length === 2) {
        if (current?.paragraphs.length) chapters.push(current)
        current = skip.test(h[2]!) ? null : { title: h[2]!, paragraphs: [] }
      }
      continue
    }
    const p = cleanParagraph(line)
    if (p && current) current.paragraphs.push(p)
  }
  if (current?.paragraphs.length) chapters.push(current)
  return { chapters }
}

export function validContent(value: unknown): value is BookContent {
  const c = value as BookContent
  return (
    !!c &&
    Array.isArray(c.chapters) &&
    c.chapters.length > 0 &&
    c.chapters.every(
      (ch) =>
        typeof ch?.title === 'string' && Array.isArray(ch.paragraphs) && ch.paragraphs.every((p) => typeof p === 'string' && p.length > 0),
    )
  )
}
