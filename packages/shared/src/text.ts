import type { BookContent, Chapter, HeadingLevel } from './types'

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
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F­​-‍⁠﻿]/g
const NEEDS_CLEANUP = /^ | $| {2}|[^\S ]|[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F­​-‍⁠﻿ﬀ-ﬆ]/

/** Applied once at import: the stored text is what the typist sees. */
export function cleanParagraph(raw: string): string {
  const normalized = raw.normalize('NFC')
  if (!NEEDS_CLEANUP.test(normalized)) return normalized
  return normalized
    // Control characters, soft hyphens and zero-width marks: invisible, untypeable, and unwanted in storage.
    .replace(INVISIBLE, '')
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

function isHeadingLevel(value: unknown): value is HeadingLevel {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 6
}

export function appendParagraph(chapter: Chapter, text: string, level?: HeadingLevel) {
  if (level) (chapter.headings ??= {})[chapter.paragraphs.length] = level
  chapter.paragraphs.push(text)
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
    const part: Chapter = { title: `Part ${out.length + 1}`, paragraphs: ch.paragraphs.slice(i, i + size) }
    if (ch.headings) {
      for (let j = 0; j < part.paragraphs.length; j++) {
        const level = ch.headings[i + j]
        if (level) (part.headings ??= {})[j] = level
      }
    }
    out.push(part)
  }
  return out
}

function proseBlocks(text: string, cjk: boolean): string[] {
  return cjk
    ? text.split('\n').map(cleanParagraph)
    : text.split(/\n[ \t]*\n+/).map((b) => cleanParagraph(joinLines(b.split('\n'))))
}

/**
 * Plain text to chapters. Latin text is split on blank lines with hard-wrapped
 * lines rejoined; CJK text, which is usually one paragraph per line, is split on
 * every line.
 */
export function parseTxt(raw: string, fallbackTitle = 'Text'): BookContent {
  const text = stripGutenberg(raw.replace(/\r\n?/g, '\n').replace(/^﻿/, ''))
  const blocks = proseBlocks(text, cjkRatio(text) > 0.3)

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
  if (chapters.length === 1) return normalizeContent({ chapters: chunkChapter(chapters[0]!) })
  return normalizeContent({ chapters })
}

/** Preserve hash-prefixed Markdown headings and keep the rest as typable text. */
export function parseMarkdown(raw: string, title: string): BookContent {
  const text = raw.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '')
  const chapter: Chapter = { title, paragraphs: [] }
  const cjk = cjkRatio(text) > 0.3
  let pending: string[] = []
  let fence = ''
  const flush = () => {
    for (const paragraph of proseBlocks(pending.join('\n'), cjk)) if (paragraph) chapter.paragraphs.push(paragraph)
    pending = []
  }
  for (const line of text.split('\n')) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence) {
      if (marker && marker[1]!.startsWith(fence) && !marker[2]!.trim()) fence = ''
    } else if (marker) {
      fence = marker[1]!
    } else {
      const heading = /^ {0,3}(#{1,6})(?=[ \t]|$)(.*)$/.exec(line)
      if (heading) {
        flush()
        const label = cleanParagraph(heading[2]!.replace(/[ \t]+#+[ \t]*$/, ''))
        if (label) appendParagraph(chapter, label, heading[1]!.length as HeadingLevel)
        continue
      }
    }
    pending.push(line)
  }
  flush()
  return normalizeContent({ chapters: chunkChapter(chapter) })
}

/** Wikipedia plain-text extracts mark sections as "== Title ==". */
export function parseWikiExtract(extract: string, title: string): BookContent {
  const skip = /^(see also|references|external links|further reading|notes|citations|bibliography|sources|參見|参见|參考文獻|参考文献|外部連結|外部链接|注釋|注释|延伸閱讀)$/i
  const chapters: Chapter[] = []
  let current: Chapter | null = { title, titleLevel: 1, paragraphs: [] }
  let skippedLevel = 0
  for (const line of extract.split('\n')) {
    const h = line.match(/^(={2,6})\s*([^=].*?)\s*\1$/)
    if (h) {
      const level = h[1]!.length as HeadingLevel
      const heading = h[2]!
      if (level === 2) {
        if (current?.paragraphs.length) chapters.push(current)
        current = skip.test(heading) ? null : { title: heading, titleLevel: level, paragraphs: [] }
      }
      if (skippedLevel && level > skippedLevel) continue
      skippedLevel = skip.test(heading) ? level : 0
      if (current && level > 2 && !skippedLevel) appendParagraph(current, heading, level)
      continue
    }
    const p = cleanParagraph(line)
    if (p && current && !skippedLevel) current.paragraphs.push(p)
  }
  if (current?.paragraphs.length) chapters.push(current)
  return normalizeContent({ chapters })
}

export const CONTENT_LIMITS = { chapters: 5000, paragraphs: 400000, paragraphChars: 5000, titleChars: 300, splitAt: 2000 }

/** A paragraph too long to type comfortably is cut at sentence ends. */
export function splitLong(p: string, max = CONTENT_LIMITS.splitAt): string[] {
  if (p.length <= max) return [p]
  const sentences = p.match(/[^.!?\u3002\uFF01\uFF1F]+[.!?\u3002\uFF01\uFF1F]*["'\u201D\u2019\u300D\u300F)\uFF09]*\s*/g) ?? [p]
  const out: string[] = []
  let cur = ''
  const push = () => {
    const t = cur.trim()
    if (t) out.push(t)
    cur = ''
  }
  for (let s of sentences) {
    if (cur.length + s.length > max) push()
    // One endless sentence: cut at the last space before the limit, or flat at the limit for unspaced scripts.
    while (s.length > max) {
      const cut = s.lastIndexOf(' ', max)
      const at = cut > max / 2 ? cut : max
      out.push(s.slice(0, at).trim())
      s = s.slice(at)
    }
    cur += s
  }
  push()
  return out
}

/** Every parser finishes here, so stored books always satisfy checkContent. */
export function normalizeContent(content: BookContent): BookContent {
  const chapters: Chapter[] = []
  for (const ch of content.chapters.slice(0, CONTENT_LIMITS.chapters)) {
    const chapter: Chapter = {
      title: cleanParagraph(ch.title).slice(0, CONTENT_LIMITS.titleChars) || `Section ${chapters.length + 1}`,
      paragraphs: [],
    }
    if (ch.titleLevel) chapter.titleLevel = ch.titleLevel
    for (let i = 0; i < ch.paragraphs.length; i++) {
      const text = cleanParagraph(ch.paragraphs[i]!)
      if (!text) continue
      const level = ch.headings?.[i]
      if (text.length <= CONTENT_LIMITS.splitAt) appendParagraph(chapter, text, level)
      else {
        let first = true
        for (const part of splitLong(text)) {
          if (!part) continue
          appendParagraph(chapter, part, first ? level : undefined)
          first = false
        }
      }
    }
    if (chapter.paragraphs.length) chapters.push(chapter)
  }
  return { chapters }
}

/**
 * The server's gate for text parsed elsewhere. It only inspects, in one cheap pass,
 * so it fits a Worker's CPU budget; it returns what is wrong, or null.
 */
export function checkContent(value: unknown): string | null {
  const c = value as BookContent
  if (!c || !Array.isArray(c.chapters) || !c.chapters.length) return 'No readable text was found in that file.'
  if (c.chapters.length > CONTENT_LIMITS.chapters) return 'That book has more chapters than this library accepts.'
  const control = /[\u0000-\u001F\u007F]/
  let paragraphs = 0
  for (const ch of c.chapters) {
    if (typeof ch?.title !== 'string' || ch.title.length > CONTENT_LIMITS.titleChars || control.test(ch.title)) return 'A chapter title in that book is malformed.'
    if (!Array.isArray(ch.paragraphs) || !ch.paragraphs.length) return 'A chapter in that book is empty.'
    if (ch.titleLevel !== undefined && !isHeadingLevel(ch.titleLevel)) return 'A chapter title in that book is malformed.'
    paragraphs += ch.paragraphs.length
    if (paragraphs > CONTENT_LIMITS.paragraphs) return 'That book has more paragraphs than this library accepts.'
    if (ch.headings !== undefined) {
      if (!ch.headings || typeof ch.headings !== 'object' || Array.isArray(ch.headings)) return 'A chapter heading in that book is malformed.'
      for (const [index, level] of Object.entries(ch.headings)) {
        if (!/^(0|[1-9]\d*)$/.test(index) || Number(index) >= ch.paragraphs.length || !isHeadingLevel(level)) return 'A chapter heading in that book is malformed.'
      }
    }
    for (const p of ch.paragraphs) {
      if (typeof p !== 'string' || !p.length || p.length > CONTENT_LIMITS.paragraphChars || control.test(p)) return 'A paragraph in that book is malformed.'
    }
  }
  return null
}
