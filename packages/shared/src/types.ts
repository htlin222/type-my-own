export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6

export interface Chapter {
  title: string
  titleLevel?: HeadingLevel
  paragraphs: string[]
  /** Source heading levels, keyed by paragraph index. */
  headings?: Record<number, HeadingLevel>
}

export interface BookContent {
  chapters: Chapter[]
}

export type BookSource = 'epub' | 'txt' | 'paste' | 'gutenberg' | 'wikipedia'

export interface Progress {
  chapter: number
  paragraph: number
  /** Characters that sit before the current position. Drives the percentage. */
  positionChars: number
  updatedAt: number
  finishedAt: number | null
}

export interface BookMeta {
  id: string
  title: string
  author: string
  language: string
  source: BookSource
  sourceRef: string | null
  genre: string | null
  summary: string | null
  charCount: number
  chapterCount: number
  hasOriginal: boolean
  shared: boolean
  mine: boolean
  ownerName: string
  createdAt: number
  typists?: number
  progress: Progress | null
}

/** gram -> [times typed, times mistyped, total milliseconds] */
export type NgramMap = Record<string, [number, number, number]>

export interface SessionRecord {
  id: string
  bookId: string
  startedAt: number
  durationMs: number
  chars: number
  keystrokes: number
  errors: number
  /** Local calendar day, YYYY-MM-DD, so the heat map follows the typist's clock. */
  day: string
  ngrams: NgramMap
}

export interface Highlight {
  id: string
  bookId: string
  chapter: number
  paragraph: number
  start: number
  end: number
  quote: string
  note: string
  createdAt: number
}

export interface Me {
  id: string
  email: string
  name: string
  xp: number
  isPublic: boolean
  settings: Record<string, unknown>
  ai: boolean
}

export interface Person {
  id: string
  name: string
  xp: number
  weekXp: number
  currentTitle: string | null
  lastActive: number | null
  following: boolean
  me: boolean
}

export interface Stats {
  totals: { sessions: number; chars: number; keystrokes: number; errors: number; ms: number; bestWpm: number }
  daily: { day: string; chars: number; ms: number; keystrokes: number; errors: number; xp: number }[]
  ngrams: { gram: string; count: number; errors: number; ms: number }[]
  books: { bookId: string; title: string; chars: number; ms: number }[]
  cloze: { tests: number; correct: number; total: number }
  words: { total: number; due: number; known: number }
}

export interface SavedWord {
  id: string
  word: string
  meaning: string
  sentence: string
  bookId: string | null
  reps: number
  intervalDays: number
  lapses: number
  dueAt: number
  createdAt: number
}
