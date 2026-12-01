type EnglishEntry = { meanings?: { partOfSpeech?: string; definitions?: { definition?: string }[] }[] }
type Translation = { responseStatus?: number; responseData?: { translatedText?: string } }

export async function lookupPublicDictionary(word: string, chinese: boolean) {
  try {
    const signal = AbortSignal.timeout(3500)
    if (chinese) {
      // Send only the selected word or phrase. Context stays with Workers AI.
      const query = new URLSearchParams({ q: word, langpair: 'en|zh-TW' })
      const response = await fetch(`https://api.mymemory.translated.net/get?${query}`, { signal })
      if (!response.ok) return null
      const result = await response.json() as Translation
      const meaning = result.responseData?.translatedText
      if (result.responseStatus === 200 && typeof meaning === 'string' && /\p{Script=Han}/u.test(meaning)) {
        return { meaning, source: 'translation' }
      }
    } else if (!word.includes(' ')) {
      const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`, { signal })
      if (!response.ok) return null
      const entries = await response.json() as EnglishEntry[]
      const sense = entries[0]?.meanings?.[0]
      const definition = sense?.definitions?.[0]?.definition
      if (definition) return { meaning: sense.partOfSpeech ? `${sense.partOfSpeech}. ${definition}` : definition, source: 'dictionary' }
    }
  } catch {
    // A public service outage still leaves the meaning field available for manual entry.
  }
  return null
}
