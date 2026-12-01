import { afterEach, expect, it, vi } from 'vitest'
import { lookupPublicDictionary } from './dictionary'

afterEach(() => vi.unstubAllGlobals())

it('uses the Taiwan Traditional Chinese pair for an English phrase', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ responseStatus: 200, responseData: { translatedText: '出發' } }))
  vi.stubGlobal('fetch', fetch)
  expect(await lookupPublicDictionary('set out', true)).toEqual({ meaning: '出發', source: 'translation' })
  const url = new URL(String(fetch.mock.calls[0]?.[0]))
  expect(url.searchParams.get('langpair')).toBe('en|zh-TW')
  expect(url.searchParams.get('q')).toBe('set out')
})

it('ignores an untranslated fallback in Chinese mode', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ responseStatus: 200, responseData: { translatedText: 'set out' } })))
  expect(await lookupPublicDictionary('set out', true)).toBeNull()
})

it('provides an English definition in English mode', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([{ meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'A place where ships can shelter.' }] }] }])))
  expect(await lookupPublicDictionary('harbour', false)).toEqual({ meaning: 'noun. A place where ships can shelter.', source: 'dictionary' })
})
