import { unzipSync } from 'fflate'
import { Parser } from 'htmlparser2'
import { appendParagraph, cleanParagraph, normalizeContent } from './text'
import type { BookContent, Chapter, HeadingLevel } from './types'

/**
 * EPUB to chapters of plain paragraphs, with no DOM. It runs anywhere JavaScript
 * does (a Web Worker, a Cloudflare Worker, Node), and it never evaluates the book:
 * markup is tokenised by htmlparser2 and only text nodes are kept.
 *
 * An EPUB is an untrusted zip, so decompression is bounded before it starts.
 */
export const EPUB_LIMITS = { fileBytes: 16 * 1024 * 1024, totalBytes: 96 * 1024 * 1024, entries: 20000 }

export interface ParsedBook {
  title: string
  author: string
  language: string
  content: BookContent
}

export class ImportError extends Error {}

const TEXT_FILE = /\.(x?html?|xml|opf|ncx)$/i
const METADATA_TEXT = new Set(['title', 'creator', 'language', 'text', 'a'])
const BLOCK = new Set(
  'p h1 h2 h3 h4 h5 h6 li blockquote pre dd dt td th tr table ul ol dl div section article body header footer main aside figure figcaption address center hr'.split(' '),
)
const SKIP = new Set('script style nav svg head rt rp template noscript iframe object math'.split(' '))
const headingLevel = (tag: string) => /^h[1-6]$/.test(tag) ? Number(tag[1]) as HeadingLevel : undefined

function resolve(base: string, href: string): string {
  const parts = base.split('/').slice(0, -1)
  let path = href.split('#')[0]!
  try {
    path = decodeURIComponent(path)
  } catch {}
  for (const seg of path.split('/')) {
    if (seg === '..') parts.pop()
    else if (seg && seg !== '.') parts.push(seg)
  }
  return parts.join('/')
}

type El = { name: string; attrs: Record<string, string>; text: string }

/** Elements in document order, with text captured only for metadata and labels. */
function elements(xml: string, xmlMode = true): El[] {
  const all: El[] = []
  const open: boolean[] = []
  const capture: El[] = []
  const parser = new Parser(
    {
      onopentag(name, attrs) {
        const el = { name: name.replace(/^.*:/, '').toLowerCase(), attrs, text: '' }
        all.push(el)
        const wantText = METADATA_TEXT.has(el.name)
        open.push(wantText)
        if (wantText) capture.push(el)
      },
      ontext(text) {
        for (const el of capture) el.text += text
      },
      onclosetag() {
        if (open.pop()) capture.pop()
      },
    },
    { xmlMode, decodeEntities: true },
  )
  parser.end(xml)
  return all
}

/** Leaf blocks of a content document in reading order: text is flushed at every block boundary. */
export function blocksOf(html: string): { tag: string; text: string }[] {
  const out: { tag: string; text: string }[] = []
  const stack: string[] = []
  let buf = ''
  let depth = 0
  let skipFrom = 0
  const flush = () => {
    if (!buf) return
    const text = cleanParagraph(buf)
    if (text) out.push({ tag: stack[stack.length - 1] ?? 'p', text })
    buf = ''
  }
  const parser = new Parser(
    {
      onopentag(name, attrs) {
        depth++
        if (skipFrom) return
        if (SKIP.has(name) || 'hidden' in attrs || /\b(footnotes?|endnotes?|pagebreak)\b/.test(attrs['epub:type'] ?? '')) {
          skipFrom = depth
        } else if (name === 'br') {
          buf += ' '
        } else if (BLOCK.has(name)) {
          flush()
          stack.push(name)
        }
      },
      ontext(text) {
        if (!skipFrom) buf += text
      },
      onclosetag(name) {
        if (skipFrom) {
          if (depth === skipFrom) skipFrom = 0
        } else if (BLOCK.has(name)) {
          flush()
          const at = stack.lastIndexOf(name)
          if (at >= 0) stack.length = at
        }
        depth--
      },
    },
    { decodeEntities: true, recognizeSelfClosing: true },
  )
  parser.end(html)
  flush()
  return out
}

function unzip(bytes: Uint8Array): Record<string, Uint8Array> {
  let entries = 0
  let total = 0
  try {
    return unzipSync(bytes, {
      filter(f) {
        if (++entries > EPUB_LIMITS.entries) throw new ImportError('This EPUB has too many files inside to be a book.')
        if (!TEXT_FILE.test(f.name)) return false // images, fonts, audio and styles are never unpacked
        total += f.originalSize
        if (f.originalSize > EPUB_LIMITS.fileBytes || total > EPUB_LIMITS.totalBytes)
          throw new ImportError('This EPUB unpacks to more text than any book contains, so it was not opened.')
        return true
      },
    })
  } catch (err) {
    if (err instanceof ImportError) throw err
    throw new ImportError('This file is not a valid EPUB. If it came from a store, it may be DRM-protected.')
  }
}

export function parseEpub(bytes: Uint8Array, fileName = 'Untitled'): ParsedBook {
  const files = unzip(bytes)
  const dec = new TextDecoder()
  const read = (path: string) => (Object.hasOwn(files, path) ? dec.decode(files[path]) : null)

  const encryption = read('META-INF/encryption.xml')
  if (encryption && elements(encryption).some((e) => e.name === 'cipherreference' && TEXT_FILE.test(e.attrs.URI ?? '')))
    throw new ImportError('This EPUB is DRM-protected. Only DRM-free files can be imported.')

  const container = read('META-INF/container.xml')
  const opfPath = container && elements(container).find((e) => e.name === 'rootfile')?.attrs['full-path']
  const opfText = opfPath && read(opfPath)
  if (!opfPath || !opfText) throw new ImportError('This EPUB is missing its table of contents file, so it cannot be read.')

  const opf = elements(opfText)
  const meta = (name: string) => cleanParagraph(opf.find((e) => e.name === name)?.text ?? '')
  const manifest = new Map<string, { href: string; type: string; props: string }>()
  for (const item of opf.filter((e) => e.name === 'item')) {
    manifest.set(item.attrs.id ?? '', { href: resolve(opfPath, item.attrs.href ?? ''), type: item.attrs['media-type'] ?? '', props: item.attrs.properties ?? '' })
  }

  // Chapter names from the EPUB 3 nav document, or the EPUB 2 NCX.
  const labels = new Map<string, string>()
  const label = (file: string, href: string | undefined, text: string) => {
    const key = href && resolve(file, href)
    if (!key || labels.has(key)) return
    const cleaned = cleanParagraph(text)
    if (cleaned) labels.set(key, cleaned)
  }
  const items = [...manifest.values()]
  const nav = items.find((m) => m.props.split(' ').includes('nav'))
  const ncx = items.find((m) => m.type === 'application/x-dtbncx+xml')
  const navText = nav && read(nav.href)
  const ncxText = ncx && read(ncx.href)
  if (nav && navText) {
    for (const a of elements(navText, false)) if (a.name === 'a') label(nav.href, a.attrs.href, a.text)
  } else if (ncx && ncxText) {
    let pending = ''
    for (const e of elements(ncxText)) {
      if (e.name === 'text') pending = e.text
      else if (e.name === 'content') label(ncx.href, e.attrs.src, pending)
    }
  }

  const chapters: Chapter[] = []
  for (const ref of opf.filter((e) => e.name === 'itemref')) {
    const item = manifest.get(ref.attrs.idref ?? '')
    const text = item && item !== nav && read(item.href)
    if (!item || !text) continue
    const blocks = blocksOf(text)
    if (!blocks.length) continue
    let title = labels.get(item.href)
    // A leading heading names the chapter; it is not typed again as body text.
    const titleLevel = headingLevel(blocks[0]!.tag)
    if (titleLevel) {
      const heading = blocks.shift()!.text
      title ||= heading
    }
    if (!blocks.length) continue
    // Spine files with no name of their own continue the previous chapter.
    const previous = chapters[chapters.length - 1]
    const chapter = !title && previous ? previous : { title: title || `Section ${chapters.length + 1}`, paragraphs: [] }
    if (chapter !== previous) {
      if (titleLevel) chapter.titleLevel = titleLevel
      chapters.push(chapter)
    }
    for (const { tag, text } of blocks) appendParagraph(chapter, text, headingLevel(tag))
  }
  const content = normalizeContent({ chapters })
  if (!content.chapters.length) throw new ImportError('No readable text was found in this EPUB. It may contain only images.')

  return {
    title: meta('title') || fileName.replace(/\.epub$/i, ''),
    author: opf.filter((e) => e.name === 'creator').map((e) => cleanParagraph(e.text)).filter(Boolean).join(', '),
    language: meta('language'),
    content,
  }
}
