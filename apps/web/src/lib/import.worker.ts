/// <reference lib="webworker" />
import { ImportError, parseEpub, parseMarkdown, parseTxt, type ParsedBook } from '@tmo/shared'

// Parsing runs here, off the main thread: a large or hostile file can stall or
// crash this worker, but never the page, and it is thrown away after one file.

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

export type ImportReply = { ok: true; book: ParsedBook; source: 'epub' | 'txt' } | { ok: false; message: string }

self.onmessage = async (e: MessageEvent<File>) => {
  const file = e.data
  let reply: ImportReply
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (/\.epub$/i.test(file.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
      reply = { ok: true, source: 'epub', book: parseEpub(bytes, file.name) }
    } else {
      const title = file.name.replace(/\.(txt|md|text)$/i, '')
      const read = /\.md$/i.test(file.name) ? parseMarkdown : parseTxt
      const content = read(decodeText(bytes), title)
      if (!content.chapters.length) throw new ImportError('This file has no text in it.')
      reply = { ok: true, source: 'txt', book: { title, author: '', language: '', content } }
    }
  } catch (err) {
    reply = { ok: false, message: err instanceof ImportError ? err.message : 'This file could not be read as a book.' }
  }
  self.postMessage(reply)
}
