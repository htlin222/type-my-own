import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { SESSION_BATCH_SIZE, type SessionRecord } from '@tmo/shared'
import { api, ApiError } from './api'
import { flushOutbox, queueProgress, queueSession, setOutboxAccount } from './offline'

vi.mock('./api', async (original) => ({ ...await original<typeof import('./api')>(), api: vi.fn() }))

const request = vi.mocked(api)
const session = (i: number): SessionRecord => ({
  id: `session-${i}`, bookId: 'book', startedAt: 1, durationMs: 1000,
  chars: 4, keystrokes: 4, errors: 0, day: '2026-11-30', ngrams: {},
})

beforeEach(() => {
  const stored = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  })
  request.mockReset()
  request.mockResolvedValue({ xp: 0 })
  setOutboxAccount('alice')
})
afterEach(() => vi.unstubAllGlobals())

describe('offline sync', () => {
  it('acknowledges successful batches and retains the rest after a failure', async () => {
    for (let i = 0; i < SESSION_BATCH_SIZE * 2 + 5; i++) queueSession(session(i))
    request.mockResolvedValueOnce({ xp: 1 }).mockRejectedValueOnce(new ApiError(0, 'offline'))
    await flushOutbox()
    expect(request.mock.calls.map(([, options]) => (options?.json as { sessions: SessionRecord[] }).sessions.length)).toEqual([100, 100])
    request.mockClear()
    await flushOutbox()
    const retried = request.mock.calls.flatMap(([, options]) => (options?.json as { sessions: SessionRecord[] }).sessions)
    expect(retried.map((s) => s.id)).toEqual(Array.from({ length: 105 }, (_, i) => session(i + SESSION_BATCH_SIZE).id))
    request.mockClear()
    await flushOutbox()
    expect(request).not.toHaveBeenCalled()
  })

  it('syncs a newer position queued during an in-flight request', async () => {
    let release!: (result: { xp: number }) => void
    request.mockImplementationOnce(() => new Promise((resolve) => { release = resolve }))
    const position = { chapter: 0, paragraph: 0, positionChars: 0, updatedAt: 1, finishedAt: null }
    queueProgress('book', position)
    const first = flushOutbox()
    queueProgress('book', { ...position, paragraph: 1 })
    void flushOutbox()
    release({ xp: 0 })
    await first
    expect(request.mock.calls.map(([, options]) => (options?.json as typeof position).paragraph)).toEqual([0, 1])
  })

  it('only sends queued work with its own account ID', async () => {
    queueSession(session(1))
    setOutboxAccount('bob')
    queueSession(session(2))
    await flushOutbox()
    setOutboxAccount('alice')
    await flushOutbox()
    expect(request.mock.calls.map(([, options]) => [
      options?.headers,
      (options?.json as { sessions: SessionRecord[] }).sessions.map((s) => s.id),
    ])).toEqual([
      [{ 'x-tmo-account': 'bob' }, [session(2).id]],
      [{ 'x-tmo-account': 'alice' }, [session(1).id]],
    ])
  })
})
