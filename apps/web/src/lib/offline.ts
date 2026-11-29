import type { BookContent, BookMeta, Progress, SessionRecord } from '@tmo/shared'
import { del, get, set } from 'idb-keyval'
import { api } from './api'

// Book text is cached on the device so a book can be typed with no connection.
export async function loadContent(id: string): Promise<BookContent> {
  const cached = await get<BookContent>(`content:${id}`).catch(() => undefined)
  if (cached) return cached
  const content = await api<BookContent>(`/books/${id}/content`)
  set(`content:${id}`, content).catch(() => {})
  return content
}
export const cacheContent = (id: string, content: BookContent) => set(`content:${id}`, content).catch(() => {})
export const dropContent = (id: string) => del(`content:${id}`).catch(() => {})

// Shelf metadata is remembered too, so the shelf and reader open offline.
export function rememberShelf(books: BookMeta[]) {
  try {
    localStorage.setItem('tmo.shelf', JSON.stringify(books))
  } catch {}
}
export function recallShelf(): BookMeta[] {
  try {
    return JSON.parse(localStorage.getItem('tmo.shelf') ?? '[]')
  } catch {
    return []
  }
}

// Outbox: everything typed is written here first and sent when the network allows.
type Outbox = { sessions: SessionRecord[]; progress: Record<string, Progress> }
const KEY = 'tmo.outbox'

function read(): Outbox {
  try {
    return { sessions: [], progress: {}, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return { sessions: [], progress: {} }
  }
}
const write = (o: Outbox) => localStorage.setItem(KEY, JSON.stringify(o))

export function localProgress(bookId: string): Progress | null {
  try {
    return JSON.parse(localStorage.getItem(`tmo.pos.${bookId}`) ?? 'null')
  } catch {
    return null
  }
}

export function queueProgress(bookId: string, p: Progress) {
  localStorage.setItem(`tmo.pos.${bookId}`, JSON.stringify(p))
  const o = read()
  o.progress[bookId] = p
  write(o)
}

export function queueSession(s: SessionRecord) {
  const o = read()
  o.sessions.push(s)
  write(o)
}

let flushing = false
const xpListeners = new Set<(xp: number) => void>()
export const onXp = (fn: (xp: number) => void) => (xpListeners.add(fn), () => void xpListeners.delete(fn))

export async function flushOutbox(keepalive = false): Promise<void> {
  if (flushing) return
  flushing = true
  try {
    const o = read()
    // Sent side by side, not one after another: when the page is closing only requests already started survive.
    const sendSessions = async () => {
      if (!o.sessions.length) return
      const { xp } = await api<{ xp: number }>('/sessions', { method: 'POST', json: { sessions: o.sessions }, keepalive })
      const sent = new Set(o.sessions.map((s) => s.id))
      const now = read()
      write({ ...now, sessions: now.sessions.filter((s) => !sent.has(s.id)) })
      xpListeners.forEach((fn) => fn(xp))
    }
    const sendProgress = async ([bookId, p]: [string, Progress]) => {
      await api(`/books/${bookId}/progress`, { method: 'PUT', json: p, keepalive }).catch((err) => {
        if (err.status !== 404) throw err // a deleted book has nothing left to sync
      })
      const now = read()
      if (now.progress[bookId]?.updatedAt === p.updatedAt) {
        delete now.progress[bookId]
        write(now)
      }
    }
    const results = await Promise.allSettled([sendSessions(), ...Object.entries(o.progress).map(sendProgress)])
    if (results.some((r) => r.status === 'rejected')) throw new Error('retry later')
  } catch {
    // Still offline or signed out: the outbox keeps everything for the next attempt.
  } finally {
    flushing = false
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
export function flushSoon(ms = 1500) {
  clearTimeout(timer)
  timer = setTimeout(() => flushOutbox(), ms)
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => flushOutbox())
  window.addEventListener('pagehide', () => flushOutbox(true))
}
