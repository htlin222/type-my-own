import { describe, expect, it } from 'vitest'
import { makeFormats, translate } from './i18n'
import { isLocale, preferredLocale } from './settings'

describe('interface localization', () => {
  it('uses the browser’s highest-ranked supported language', () => {
    expect(preferredLocale(['fr-FR', 'zh-Hant-HK', 'en'])).toBe('zh-TW')
    expect(preferredLocale(['en-GB', 'zh-TW'])).toBe('en')
    expect(preferredLocale(['ja-JP'])).toBe('en')
    expect(isLocale('zh-TW')).toBe(true)
    expect(isLocale('constructor')).toBe(false)
  })

  it('translates whole messages and preserves inserted text', () => {
    expect(translate('en', 'Options for {title}', { title: 'My Book' })).toBe('Options for My Book')
    expect(translate('zh-TW', 'Options for {title}', { title: 'My {book}' })).toBe('My {book}的選項')
    expect(translate('zh-TW', 'Unrecognized message')).toBe('Unrecognized message')
    expect(translate('zh-TW', 'constructor')).toBe('constructor')
  })

  it('localizes errors returned with an embedded value', () => {
    expect(translate('zh-TW', 'The server answered 503.')).toBe('伺服器回傳狀態碼 503。')
    expect(translate('zh-TW', 'en.wikipedia.org did not answer. Try again in a moment.')).toBe('en.wikipedia.org 沒有回應，請稍後再試。')
  })

  it('formats review intervals, counts, and calendar dates in the selected locale', () => {
    const en = makeFormats('en')
    const zh = makeFormats('zh-TW')
    expect(en.until(60000)).toBe('in 1 minute')
    expect(zh.until(60000)).toBe('1 分鐘後')
    expect(en.compact(12000)).toBe('12K')
    expect(zh.compact(12000)).toBe('1.2萬')
    expect(en.day('2026-11-29')).toBe('Nov 29, 2026')
    expect(zh.day('2026-11-29')).toBe('2026年11月29日')
  })
})
