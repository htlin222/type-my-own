import { SESSION_BATCH_SIZE, type BookContent, type BookMeta, type Progress, type SessionRecord } from '@tmo/shared'
import { del, get, set } from 'idb-keyval'
import { api, ApiError } from './api'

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
const volatile = new Map<string, Outbox>()

function cachedAccountId(): string | null {
  try {
    const id: unknown = JSON.parse(localStorage.getItem('tmo.me') ?? 'null')?.id
    return typeof id === 'string' && id ? id : null
  } catch {
    return null
  }
}

function read(account: string): Outbox {
  const pending = volatile.get(account)
  if (pending) return { sessions: [...pending.sessions], progress: { ...pending.progress } }
  try {
    return { sessions: [], progress: {}, ...JSON.parse(localStorage.getItem(`${KEY}.${account}`) ?? '{}') }
  } catch {
    return { sessions: [], progress: {} }
  }
}

function write(account: string, pending: Outbox) {
  try {
    localStorage.setItem(`${KEY}.${account}`, JSON.stringify(pending))
    volatile.delete(account)
  } catch {
    volatile.set(account, pending)
  }
}

// The original queue predates account-specific storage. Attach it to the cached
// profile before the app loads a possibly different signed-in account.
const previousAccount = cachedAccountId()
let activeAccount = previousAccount
export const setOutboxAccount = (account: string | null) => { activeAccount = account }
if (previousAccount) {
  try {
    const legacy = localStorage.getItem(KEY)
    const scoped = `${KEY}.${previousAccount}`
    if (legacy && !localStorage.getItem(scoped)) {
      localStorage.setItem(scoped, legacy)
      localStorage.removeItem(KEY)
    }
  } catch {
    // Preserve the original if the browser cannot persist the copy.
  }
}

export function localProgress(bookId: string): Progress | null {
  try {
    return JSON.parse(localStorage.getItem(`tmo.pos.${bookId}`) ?? 'null')
  } catch {
    return null
  }
}

export function queueProgress(bookId: string, p: Progress, account = activeAccount) {
  try { localStorage.setItem(`tmo.pos.${bookId}`, JSON.stringify(p)) } catch {}
  if (!account) return
  const pending = read(account)
  pending.progress[bookId] = p
  write(account, pending)
}

export function queueSession(s: SessionRecord, account = activeAccount) {
  if (!account) return
  const pending = read(account)
  pending.sessions.push(s)
  write(account, pending)
}

let flushing = false
let flushAgain = false
const xpListeners = new Set<(xp: number) => void>()
export const onXp = (fn: (xp: number) => void) => (xpListeners.add(fn), () => void xpListeners.delete(fn))

async function syncAccount(account: string, keepalive: boolean) {
  const { sessions, progress } = read(account)
  const sent = new Set<string>()
  const headers = { 'x-tmo-account': account }
  const sendSessions = async () => {
    let xp: number | undefined
    const limit = keepalive ? Math.min(sessions.length, SESSION_BATCH_SIZE) : sessions.length
    for (let i = 0; i < limit; i += SESSION_BATCH_SIZE) {
      const batch = sessions.slice(i, Math.min(i + SESSION_BATCH_SIZE, limit))
      try {
        xp = (await api<{ xp: number }>('/sessions', { method: 'POST', json: { sessions: batch }, headers, keepalive })).xp
        for (const session of batch) sent.add(session.id)
      } catch {
        break
      }
    }
    return xp
  }
  const sendProgress = async ([id, position]: [string, Progress]) => {
    try {
      await api(`/books/${id}/progress`, { method: 'PUT', json: position, headers, keepalive })
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 404) return null
    }
    return [id, position] as const
  }
  const [xp, positions] = await Promise.all([sendSessions(), Promise.all(Object.entries(progress).map(sendProgress))])
  if (sent.size || positions.some(Boolean)) {
    const pending = read(account)
    pending.sessions = pending.sessions.filter((session) => !sent.has(session.id))
    for (const position of positions) {
      if (!position) continue
      const [id, sentPosition] = position
      const latest = pending.progress[id]
      if (latest && latest.updatedAt === sentPosition.updatedAt && latest.chapter === sentPosition.chapter &&
        latest.paragraph === sentPosition.paragraph && latest.positionChars === sentPosition.positionChars &&
        latest.finishedAt === sentPosition.finishedAt) delete pending.progress[id]
    }
    write(account, pending)
  }
  if (xp !== undefined && activeAccount === account) xpListeners.forEach((fn) => fn(xp))
}

export async function flushOutbox(keepalive = false): Promise<void> {
  if (flushing) {
    flushAgain ||= !keepalive
    return
  }
  flushing = true
  try {
    flushAgain = false
    if (activeAccount) await syncAccount(activeAccount, keepalive)
    while (flushAgain) {
      flushAgain = false
      if (activeAccount) await syncAccount(activeAccount, false)
    }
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
