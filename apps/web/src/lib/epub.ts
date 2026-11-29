import { parseTxt, type ParsedBook } from '@tmo/shared'
import type { ImportReply } from './import.worker'

export interface Imported extends ParsedBook {
  source: 'epub' | 'txt' | 'paste'
}

export const MAX_FILE_BYTES = 50 * 1024 * 1024
export const MAX_PASTE_CHARS = 5_000_000
const TIMEOUT_MS = 60_000

/** Hands the file to a one-shot Web Worker (see import.worker.ts) and waits for the parsed book. */
export function importFile(file: File): Promise<Imported> {
  if (file.size > MAX_FILE_BYTES) return Promise.reject(new Error('This file is larger than 50 MB, which is more than a text-only book needs.'))
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' })
    const finish = (fn: () => void) => {
      clearTimeout(timer)
      worker.terminate()
      fn()
    }
    const timer = setTimeout(() => finish(() => reject(new Error('This file took too long to read, so the import was stopped.'))), TIMEOUT_MS)
    worker.onmessage = (e: MessageEvent<ImportReply>) =>
      finish(() => (e.data.ok ? resolve({ ...e.data.book, source: e.data.source }) : reject(new Error(e.data.message))))
    worker.onerror = () => finish(() => reject(new Error('This file could not be read as a book.')))
    worker.postMessage(file)
  })
}

export function importPaste(text: string, title: string): Imported {
  if (text.length > MAX_PASTE_CHARS) throw new Error('The pasted text is too long.')
  const content = parseTxt(text, title || 'Pasted text')
  if (!content.chapters.length) throw new Error('Paste some text first.')
  return { title: title || content.chapters[0]!.paragraphs[0]!.slice(0, 60), author: '', language: '', source: 'paste', content }
}
