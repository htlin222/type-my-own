import { describe, expect, it } from 'vitest'
import { pickDrillSentences, weakGrams } from './drill'
import { cleanWord, gapSentence, lookupable, newCard, RELEARN_MS, sameWord, schedule } from './srs'

const DAY = 86400000

describe('schedule', () => {
  it('spaces correct answers further apart each time', () => {
    let c = newCard(0)
    const days: number[] = []
    for (let i = 0; i < 5; i++) {
      c = schedule(c, true, 0)
      days.push(c.intervalDays)
    }
    expect(days.slice(0, 2)).toEqual([1, 3])
    expect(days[2]).toBeGreaterThan(3)
    expect(days[4]).toBeGreaterThan(days[3]!)
    expect(c.dueAt).toBe(days[4]! * DAY)
  })
  it('brings a missed word back within minutes and slows its growth', () => {
    const learned = schedule(schedule(schedule(newCard(0), true, 0), true, 0), true, 0)
    const missed = schedule(learned, false, 1000)
    expect(missed.dueAt).toBe(1000 + RELEARN_MS)
    expect(missed.reps).toBe(0)
    expect(missed.lapses).toBe(1)
    expect(missed.ease).toBeLessThan(learned.ease)
    expect(schedule(missed, true, 0).intervalDays).toBe(1)
  })
  it('never lets ease fall below the floor or the interval exceed a year', () => {
    let c = newCard(0)
    for (let i = 0; i < 20; i++) c = schedule(c, false, 0)
    expect(c.ease).toBe(1.3)
    for (let i = 0; i < 40; i++) c = schedule(c, true, 0)
    expect(c.intervalDays).toBeLessThanOrEqual(365)
  })
})

describe('words', () => {
  it('cleans a selection down to the word', () => {
    expect(cleanWord(' “harbour,” ')).toBe('harbour')
    expect(lookupable('harbour')).toBe(true)
    expect(lookupable('set out')).toBe(true)
    expect(lookupable('a')).toBe(false)
    expect(lookupable('one two three four')).toBe(false)
    expect(lookupable('水壺')).toBe(false)
  })
  it('cuts the word out of its sentence on a word boundary', () => {
    expect(gapSentence('The Lamp lit the lamplighter.', 'lamp')).toEqual({ before: 'The ', answer: 'Lamp', after: ' lit the lamplighter.' })
    expect(gapSentence('No such word here.', 'quay')).toBeNull()
    expect(gapSentence('What (if anything) is a c++ fan?', 'c++')).toEqual({ before: 'What (if anything) is a ', answer: 'c++', after: ' fan?' })
  })
  it('compares answers without case or apostrophe style', () => {
    expect(sameWord('Don’t', "don't ")).toBe(true)
    expect(sameWord('quay', 'key')).toBe(false)
  })
})

describe('drills', () => {
  const grams = [
    { gram: 'th', count: 50, errors: 1, ms: 5000 },
    { gram: 'qu', count: 10, errors: 4, ms: 3000 },
    { gram: 'ou', count: 20, errors: 0, ms: 9000 },
    { gram: 'zz', count: 3, errors: 3, ms: 9000 },
  ]
  it('ranks combinations by error rate and by slowness, ignoring rare ones', () => {
    expect(weakGrams(grams, 1)).toEqual(['qu', 'ou'])
    expect(weakGrams(grams)).not.toContain('zz')
  })
  it('picks real sentences dense in those combinations', () => {
    const paragraphs = [
      'The quay was quiet and the queue for the ferry was quite short. Nothing else happened on that long and uneventful morning at all.',
      'Short one. 水壺已經在響了，她沒有理會，繼續打字，直到雨停下來為止，然後才起身去關火。',
    ]
    const picked = pickDrillSentences(paragraphs, ['qu'])
    expect(picked).toEqual(['The quay was quiet and the queue for the ferry was quite short.'])
    expect(pickDrillSentences(paragraphs, [])).toEqual([])
  })
})
