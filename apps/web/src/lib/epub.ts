import { cleanParagraph, parseTxt, type BookContent, type Chapter } from '@tmo/shared'
import { unzipSync } from 'fflate'

export interface Imported {
  title: string
  author: string
  language: string
  source: 'epub' | 'txt' | 'paste'
  content: BookContent
}

const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, li, blockquote, pre, dd, dt, td, div'
const SKIP = 'script, style, nav, svg, head, aside[epub\\:type~="footnote"], [hidden]'

function resolve(base: string, href: string): string {
  const parts = base.split('/').slice(0, -1)
  for (const seg of decodeURIComponent(href.split('#')[0]!).split('/')) {
    if (seg === '..') parts.pop()
    else if (seg && seg !== '.') parts.push(seg)
  }
  return parts.join('/')
}

function parseXml(text: string, html = false): Document {
  const parser = new DOMParser()
  if (!html) {
    const doc = parser.parseFromString(text, 'application/xhtml+xml')
    if (!doc.querySelector('parsererror') && doc.documentElement) return doc
  }
  return parser.parseFromString(text, 'text/html')
}

const byTag = (root: Document | Element, name: string) =>
  Array.from(root.getElementsByTagName('*')).filter((el) => el.localName === name)

/** Text of each leaf block, in reading order. A block that contains other blocks is skipped in favour of its children. */
function blocksOf(doc: Document): { tag: string; text: string }[] {
  const body = doc.body ?? byTag(doc, 'body')[0] ?? doc.documentElement
  body.querySelectorAll(SKIP).forEach((el) => el.remove())
  body.querySelectorAll('br').forEach((br) => br.replaceWith(' '))
  body.querySelectorAll('rt, rp').forEach((el) => el.remove())
  const out: { tag: string; text: string }[] = []
  for (const el of Array.from(body.querySelectorAll(BLOCKS))) {
    if (el.querySelector(BLOCKS)) continue
    const text = cleanParagraph(el.textContent ?? '')
    if (text) out.push({ tag: el.localName, text })
  }
  if (!out.length) {
    const text = cleanParagraph(body.textContent ?? '')
    if (text) out.push({ tag: 'p', text })
  }
  return out
}

export function parseEpub(bytes: Uint8Array, fileName = 'Untitled'): Imported {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes, { filter: (f) => !/\.(jpe?g|png|gif|webp|svg|ttf|otf|woff2?|mp3|mp4|css)$/i.test(f.name) })
  } catch {
    throw new Error('This file is not a valid EPUB. If it came from a store, it may be DRM-protected.')
  }
  const dec = new TextDecoder()
  const read = (path: string) => (files[path] ? dec.decode(files[path]) : null)

  const container = read('META-INF/container.xml')
  const opfPath = container && byTag(parseXml(container), 'rootfile')[0]?.getAttribute('full-path')
  const opfText = opfPath && read(opfPath)
  if (!opfPath || !opfText) throw new Error('This EPUB is missing its table of contents file, so it cannot be read.')
  if (files['META-INF/encryption.xml'] && /EncryptedData/.test(read('META-INF/encryption.xml') ?? '') && !/font/i.test(read('META-INF/encryption.xml') ?? ''))
    throw new Error('This EPUB is DRM-protected. Only DRM-free files can be imported.')

  const opf = parseXml(opfText)
  const meta = (name: string) => cleanParagraph(byTag(opf, name)[0]?.textContent ?? '')
  const manifest = new Map<string, { href: string; type: string; props: string }>()
  for (const item of byTag(opf, 'item')) {
    manifest.set(item.getAttribute('id') ?? '', {
      href: resolve(opfPath, item.getAttribute('href') ?? ''),
      type: item.getAttribute('media-type') ?? '',
      props: item.getAttribute('properties') ?? '',
    })
  }

  // Chapter names from the EPUB 3 nav document, or the EPUB 2 NCX.
  const labels = new Map<string, string>()
  const nav = [...manifest.values()].find((m) => m.props.split(' ').includes('nav'))
  const ncx = [...manifest.values()].find((m) => m.type === 'application/x-dtbncx+xml')
  if (nav && read(nav.href)) {
    for (const a of byTag(parseXml(read(nav.href)!), 'a')) {
      const href = a.getAttribute('href')
      if (href && !labels.has(resolve(nav.href, href))) labels.set(resolve(nav.href, href), cleanParagraph(a.textContent ?? ''))
    }
  } else if (ncx && read(ncx.href)) {
    for (const point of byTag(parseXml(read(ncx.href)!), 'navPoint')) {
      const src = byTag(point, 'content')[0]?.getAttribute('src')
      const label = cleanParagraph(byTag(point, 'text')[0]?.textContent ?? '')
      if (src && label && !labels.has(resolve(ncx.href, src))) labels.set(resolve(ncx.href, src), label)
    }
  }

  const chapters: Chapter[] = []
  for (const ref of byTag(opf, 'itemref')) {
    const item = manifest.get(ref.getAttribute('idref') ?? '')
    const text = item && item !== nav && read(item.href)
    if (!item || !text) continue
    const blocks = blocksOf(parseXml(text, item.type === 'text/html'))
    if (!blocks.length) continue
    let title = labels.get(item.href)
    // A leading heading names the chapter; it is not typed again as body text.
    if (/^h[1-6]$/.test(blocks[0]!.tag)) {
      const heading = blocks.shift()!.text
      title ||= heading
      if (blocks[0] && /^h[1-6]$/.test(blocks[0].tag) && title && !title.includes(blocks[0].text)) title += `: ${blocks.shift()!.text}`
    }
    const paragraphs = blocks.map((b) => b.text)
    if (!paragraphs.length) continue
    // Spine files with no name of their own continue the previous chapter.
    if (!title && chapters.length) chapters[chapters.length - 1]!.paragraphs.push(...paragraphs)
    else chapters.push({ title: title || `Section ${chapters.length + 1}`, paragraphs })
  }
  if (!chapters.length) throw new Error('No readable text was found in this EPUB. It may contain only images.')

  return {
    title: meta('title') || fileName.replace(/\.epub$/i, ''),
    author: byTag(opf, 'creator').map((el) => cleanParagraph(el.textContent ?? '')).filter(Boolean).join(', '),
    language: meta('language'),
    source: 'epub',
    content: { chapters },
  }
}

function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    // Older Chinese text files are rarely UTF-8. Big5 covers Traditional; GB18030 covers Simplified.
    for (const enc of navigator.language.endsWith('CN') ? ['gb18030', 'big5'] : ['big5', 'gb18030']) {
      try {
        return new TextDecoder(enc, { fatal: true }).decode(bytes)
      } catch {}
    }
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export async function importFile(file: File): Promise<Imported> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (/\.epub$/i.test(file.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) return parseEpub(bytes, file.name)
  const title = file.name.replace(/\.(txt|md|text)$/i, '')
  const content = parseTxt(decodeText(bytes), title)
  if (!content.chapters.length) throw new Error('This file has no text in it.')
  return { title, author: '', language: '', source: 'txt', content }
}

export function importPaste(text: string, title: string): Imported {
  const content = parseTxt(text, title || 'Pasted text')
  if (!content.chapters.length) throw new Error('Paste some text first.')
  return { title: title || content.chapters[0]!.paragraphs[0]!.slice(0, 60), author: '', language: '', source: 'paste', content }
}
