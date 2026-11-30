import {
  accuracy,
  charMatches,
  cleanWord,
  countChars,
  levelFor,
  localDay,
  lookupable,
  prepareParagraph,
  sentencesOf,
  wpm,
  xpFor,
  type BookContent,
  type BookMeta,
  type Highlight,
  type NgramMap,
} from '@tmo/shared'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'wouter'
import { ClozeTest } from '../components/ClozeTest'
import { NotesPanel } from '../components/NotesPanel'
import { WordCard } from '../components/WordCard'
import { Appearance, SoundSettings, TypingSettings } from '../components/SettingsSections'
import { api, ApiError } from '../lib/api'
import { useFormats, useT } from '../lib/i18n'
import { announce } from '../lib/live'
import { useMe } from '../lib/me'
import { flushSoon, loadContent, localProgress, queueProgress, queueSession, recallShelf } from '../lib/offline'
import { useSettings, type Widget } from '../lib/settings'
import { errorSound, keySound, prepareTypingSounds, setAmbient, warmTypingAudio } from '../lib/sound'
import { BEFORE_APP_RELOAD } from '../lib/useAppUpdate'

type Pos = { chapter: number; paragraph: number }
const newSession = () => ({ id: crypto.randomUUID(), startedAt: 0, ms: 0, chars: 0, keystrokes: 0, errors: 0, ngrams: {} as NgramMap })
const IDLE_MS = 5000
const fmtTime = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
const PARAGRAPH_TAGS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const

function indexCharacters(content: BookContent) {
  let total = 0
  return content.chapters.map(({ paragraphs }) => {
    const offsets = new Uint32Array(paragraphs.length + 1)
    for (let i = 0; i < paragraphs.length; i++) {
      offsets[i] = total
      total += paragraphs[i]!.length
    }
    offsets[paragraphs.length] = total
    return offsets
  })
}

/** The sentence of a paragraph that contains the character at `start`. */
function sentenceAt(text: string, start: number): string {
  let at = 0
  for (const s of sentencesOf(text)) {
    const i = text.indexOf(s, at)
    if (i < 0) continue
    if (start < i + s.length) return s
    at = i + s.length
  }
  return text.slice(0, 300)
}

type Drill = { title: string; sourceBookId: string; content: BookContent }
function readDrill(): Drill | null {
  try {
    return JSON.parse(sessionStorage.getItem('tmo.drill') ?? 'null')
  } catch {
    return null
  }
}

function Marked({ text, marks, onPick }: { text: string; marks: Highlight[]; onPick: (id: string) => void }) {
  if (!marks.length) return <>{text}</>
  const out: React.ReactNode[] = []
  let at = 0
  for (const h of marks) {
    // Offsets can drift if the text was re-prepared; fall back to finding the quote.
    let start = text.slice(h.start, h.end) === h.quote ? h.start : text.indexOf(h.quote)
    if (start < at) start = text.indexOf(h.quote, at)
    if (start < 0) continue
    out.push(text.slice(at, start))
    out.push(
      <mark key={h.id} title={h.note || undefined} onClick={() => onPick(h.id)}>
        {h.quote}
      </mark>,
    )
    at = start + h.quote.length
  }
  out.push(text.slice(at))
  return <>{out}</>
}

export function Reader({ id }: { id: string }) {
  const t = useT()
  const formats = useFormats()
  const s = useSettings()
  const me = useMe((m) => m.me)
  const [book, setBook] = useState<BookMeta | null>(() => recallShelf().find((b) => b.id === id) ?? null)
  const [content, setContent] = useState<BookContent | null>(null)
  const [error, setError] = useState('')
  const [pos, setPos] = useState<Pos>({ chapter: 0, paragraph: 0 })
  const [typed, setTyped] = useState('')
  const [composing, setComposing] = useState('')
  const [focused, setFocused] = useState(false)
  const [zen, setZen] = useState(false)
  const [panel, setPanel] = useState<null | 'chapters' | 'notes' | 'look' | 'test'>(null)
  const [finished, setFinished] = useState(false)
  const [highlights, setHighlights] = useState<Highlight[]>([])
  const [pick, setPick] = useState<{ x: number; y: number; h: Omit<Highlight, 'id' | 'createdAt' | 'note'> } | null>(null)
  const [lookup, setLookup] = useState<{ x: number; y: number; word: string; sentence: string } | null>(null)
  // A drill is a throwaway book kept in this tab: it is typed like any other, but has no saved position or notes.
  const drill = useMemo(() => (id === 'drill' ? readDrill() : null), [id])
  const isDrill = id === 'drill'
  const [visit, setVisit] = useState({ chars: 0, keystrokes: 0, errors: 0, ms: 0 })
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const pageRef = useRef<HTMLElement>(null)
  const caretRef = useRef<HTMLDivElement>(null)
  const markRef = useRef<HTMLSpanElement>(null)
  const nextRef = useRef<HTMLSpanElement>(null)
  const sess = useRef<ReturnType<typeof newSession>>(null!)
  sess.current ??= newSession()
  const tally = useRef({ chars: 0, keystrokes: 0, errors: 0, ms: 0 })
  const lastKey = useRef(0)
  const soundedKey = useRef<{ key: string; at: number } | null>(null)
  const watermark = useRef(0)
  const isComposing = useRef(false)
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const lastAnnounce = useRef(-Infinity)
  const lastCaretTop = useRef(-1)
  const baseXp = useRef<number | null>(null)
  if (baseXp.current === null && me) baseXp.current = me.xp

  const chapter = content?.chapters[pos.chapter]
  const offsets = useMemo(() => content ? indexCharacters(content) : [], [content])
  const target = useMemo(() => (chapter ? prepareParagraph(chapter.paragraphs[pos.paragraph] ?? '', s.forgiving) : ''), [chapter, pos.paragraph, s.forgiving])

  // ── Loading ────────────────────────────────────────────────────────────────
  useEffect(() => {
    let alive = true
    if (isDrill) {
      if (!drill) return setError('This drill has expired. Start a new one from the Progress page.')
      const c = drill.content
      setBook({ id, title: drill.title, author: '', language: 'en', source: 'paste', sourceRef: null, genre: null, summary: null, charCount: countChars(c), chapterCount: c.chapters.length, hasOriginal: false, shared: false, mine: true, ownerName: '', createdAt: 0, progress: null })
      setContent(c)
      return
    }
    const metadata = api<BookMeta>(`/books/${id}`).catch((err) => {
      if (book && err instanceof ApiError && err.status === 0) return book
      throw err
    })
    Promise.all([metadata, loadContent(id)])
      .then(([b, c]) => {
        if (!alive) return
        const local = localProgress(id)
        const p = local && local.updatedAt > (b.progress?.updatedAt ?? 0) ? local : b.progress
        if (b.shared && !b.mine && !p) void api(`/books/${id}/shelf`, { method: 'POST' }).catch(() => {})
        const ch = Math.min(p?.chapter ?? 0, c.chapters.length - 1)
        setBook(b)
        setContent(c)
        setPos({ chapter: ch, paragraph: Math.min(p?.paragraph ?? 0, c.chapters[ch]!.paragraphs.length - 1) })
        setFinished(!!p?.finishedAt)
      })
      .catch((e) => alive && setError(e.message))
    api<Highlight[]>(`/books/${id}/highlights`).then((h) => alive && setHighlights(h)).catch(() => {})
    return () => void (alive = false)
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Saving ─────────────────────────────────────────────────────────────────
  const flushSession = useCallback(() => {
    const x = sess.current
    if (x.chars > 0) {
      queueSession({ id: x.id, bookId: drill?.sourceBookId ?? id, startedAt: x.startedAt, durationMs: x.ms, chars: x.chars, keystrokes: x.keystrokes, errors: x.errors, day: localDay(new Date(x.startedAt)), ngrams: x.ngrams }, me?.id)
      flushSoon(300)
    }
    sess.current = newSession()
    lastKey.current = 0
  }, [id, drill, me?.id])

  const saveProgress = useCallback(
    (p: Pos, done = false) => {
      if (!offsets[p.chapter] || isDrill) return
      queueProgress(id, { ...p, positionChars: offsets[p.chapter]![p.paragraph]!, updatedAt: Date.now(), finishedAt: done ? Date.now() : null }, me?.id)
      flushSoon(done ? 300 : 4000)
    },
    [offsets, id, isDrill, me?.id],
  )

  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flushSession()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener(BEFORE_APP_RELOAD, flushSession)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener(BEFORE_APP_RELOAD, flushSession)
      clearTimeout(idleTimer.current)
      flushSession()
      announce(null)
      setAmbient('off', 0)
    }
  }, [flushSession])

  useEffect(() => {
    if (s.keyVolume <= 0 || (s.keySound === 'off' && !s.errorSound)) return
    prepareTypingSounds(s.keySound, s.errorSound)
    const listeners = new AbortController()
    const unlock = (event?: Event) => {
      if (event && !event.isTrusted) return
      if (event instanceof PointerEvent && event.type === 'pointerdown' && event.pointerType !== 'mouse') return
      warmTypingAudio()
      if (event) listeners.abort()
    }
    const options = { capture: true, signal: listeners.signal }
    window.addEventListener('pointerdown', unlock, options)
    window.addEventListener('pointerup', unlock, options)
    window.addEventListener('keydown', unlock, options)
    if (navigator.userActivation?.isActive) unlock()
    return () => listeners.abort()
  }, [s.keySound, s.keyVolume, s.errorSound])

  const goTo = useCallback(
    (p: Pos, save = true) => {
      setPos(p)
      setTyped('')
      setComposing('')
      watermark.current = 0
      if (inputRef.current) inputRef.current.value = ''
      if (save) saveProgress(p)
    },
    [saveProgress],
  )

  const step = useCallback(
    (dir: 1 | -1) => {
      if (!content) return
      let { chapter: c, paragraph: p } = pos
      p += dir
      if (p < 0) {
        if (c === 0) return
        c--
        p = content.chapters[c]!.paragraphs.length - 1
      } else if (p >= content.chapters[c]!.paragraphs.length) {
        if (c === content.chapters.length - 1) {
          flushSession()
          saveProgress(pos, true)
          setFinished(true)
          return
        }
        c++
        p = 0
        window.scrollTo({ top: 0 })
        lastCaretTop.current = -1
      }
      goTo({ chapter: c, paragraph: p })
    },
    [content, pos, goTo, flushSession, saveProgress],
  )

  // ── Typing ─────────────────────────────────────────────────────────────────
  const process = (raw: string, alreadySounded = false) => {
    const el = inputRef.current!
    let next = raw.replace(/\n/g, ' ')
    // Forgive the space or Enter people press out of habit after finishing a paragraph.
    if (target[0] !== ' ') next = next.replace(/^ +/, '')
    if (next.length > target.length) next = next.slice(0, target.length)

    let k = 0
    while (k < typed.length && k < next.length && typed[k] === next[k]) k++
    const added = next.slice(k)
    if (added) {
      const now = performance.now()
      if (!alreadySounded) keySound(s.keySound, s.keyVolume)
      const gap = lastKey.current ? now - lastKey.current : 0
      const active = gap > IDLE_MS ? 0 : gap
      lastKey.current = now
      const x = sess.current
      if (!x.startedAt) x.startedAt = Date.now() - active
      x.ms += active
      tally.current.ms += active

      let soundedError = false
      for (let j = 0; j < added.length; j++) {
        const i = k + j
        const ok = charMatches(target[i]!, added[j]!, s.forgiving)
        x.keystrokes++
        tally.current.keystrokes++
        if (!ok) {
          x.errors++
          tally.current.errors++
          if (s.errorSound && !soundedError) {
            errorSound(s.keyVolume)
            soundedError = true
          }
        } else if (i >= watermark.current) {
          // Each character earns credit once, so retyping a line cannot inflate the numbers.
          watermark.current = i + 1
          x.chars++
          tally.current.chars++
        }
        // Letter-pair timing only makes sense for single keystrokes of Latin text.
        if (added.length === 1 && active > 0 && active < 2000) {
          for (const n of [2, 3]) {
            const gram = target.slice(i - n + 1, i + 1).toLowerCase()
            if (gram.length === n && /^[a-z]+$/.test(gram)) {
              const g = (x.ngrams[gram] ??= [0, 0, 0])
              g[0]++
              if (!ok) g[1]++
              g[2] += Math.round(active)
            }
          }
        }
        if (!ok && s.mode === 'stop') {
          next = next.slice(0, i)
          break
        }
      }
      if (s.ambient !== 'off') setAmbient(s.ambient, s.ambientVolume)
      setVisit({ ...tally.current })

      clearTimeout(idleTimer.current)
      idleTimer.current = setTimeout(() => {
        flushSession()
        announce(null)
      }, 30000)
      if (now - lastAnnounce.current > 10000 && book && !isDrill) {
        lastAnnounce.current = now
        announce(book.title, wpm(tally.current.chars, tally.current.ms))
      }
    }

    if (el.value !== next) el.value = next
    setTyped(next)
    setComposing('')
    if (next.length === target.length) {
      let clean = true
      if (s.mode !== 'flow') for (let i = 0; i < next.length; i++) if (!charMatches(target[i]!, next[i]!, s.forgiving)) clean = false
      if (clean) step(1)
    }
  }

  const onInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget
    const input = e.nativeEvent as InputEvent
    const sounded = soundedKey.current
    soundedKey.current = null
    if (isComposing.current || input.isComposing) {
      setComposing(el.value.slice(typed.length))
      return
    }
    // Hardware keys already played at keydown. Soft keyboards and IMEs play on commit.
    const alreadySounded = !!sounded && input.inputType === 'insertText' && input.data === sounded.key && Math.abs(input.timeStamp - sounded.at) < 100
    process(el.value, alreadySounded)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    soundedKey.current = null
    if (isComposing.current || e.nativeEvent.isComposing || e.keyCode === 229) return
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
      e.preventDefault() // the caret always sits at the end of what has been typed
    } else if (e.key === 'Tab') {
      e.preventDefault()
      step(e.shiftKey ? -1 : 1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
    } else if (e.key === 'Escape') {
      if (zen) setZen(false)
      else e.currentTarget.blur()
    } else if (e.altKey && ['KeyZ', 'KeyC', 'KeyN'].includes(e.code)) {
      e.preventDefault()
      if (e.code === 'KeyZ') setZen((z) => !z)
      else setPanel(e.code === 'KeyC' ? 'chapters' : 'notes')
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.key === ' ' && !typed && target[0] !== ' ')) {
      if (keySound(s.keySound, s.keyVolume)) soundedKey.current = { key: e.key, at: e.nativeEvent.timeStamp }
    }
  }

  // Any printable key picks typing back up, wherever focus was left.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && panel) return setPanel(null)
      const el = document.activeElement
      if (panel || lookup || finished || e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || el instanceof HTMLButtonElement) return
      inputRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [panel, lookup, finished])

  useEffect(() => {
    if (content && !panel && !finished) inputRef.current?.focus({ preventScroll: true })
  }, [content, panel, finished, pos.chapter])

  // ── Caret and typewriter scrolling ─────────────────────────────────────────
  const placeCaret = useCallback(() => {
    const mark = markRef.current
    const page = pageRef.current
    const caret = caretRef.current
    const input = inputRef.current
    if (!mark || !page || !caret || !input) return
    const m = mark.getBoundingClientRect()
    const p = page.getBoundingClientRect()
    const n = nextRef.current?.getBoundingClientRect()
    const x = `${m.left - p.left}px`
    const y = `${m.top - p.top}px`
    caret.style.transform = `translate(${x}, ${y})`
    caret.style.height = `${m.height}px`
    caret.style.setProperty('--caret-width', `${n && n.width > 0 && n.top === m.top ? n.width : m.height * 0.45}px`)
    caret.style.visibility = 'visible'
    input.style.left = x
    input.style.top = y
    input.style.height = `${m.height || 24}px`
    if (Math.abs(m.top - lastCaretTop.current) > 2) {
      const first = lastCaretTop.current < 0
      lastCaretTop.current = m.top
      const off = m.top - window.innerHeight * 0.38
      if (first || Math.abs(off) > m.height * 0.9) {
        const calm = first || matchMedia('(prefers-reduced-motion: reduce)').matches
        window.scrollBy({ top: off, behavior: calm ? 'auto' : 'smooth' })
        lastCaretTop.current = m.top - off
      }
    }
  }, [])
  // Measure before paint without a second React render for the caret.
  // https://react.dev/reference/react/useLayoutEffect#measuring-layout-before-the-browser-repaints-the-screen
  useLayoutEffect(placeCaret, [placeCaret, typed, composing, pos, content, s.font, s.fontSize, s.lineWidth, zen, finished])
  useEffect(() => {
    window.addEventListener('resize', placeCaret)
    document.fonts?.addEventListener('loadingdone', placeCaret)
    return () => {
      window.removeEventListener('resize', placeCaret)
      document.fonts?.removeEventListener('loadingdone', placeCaret)
    }
  }, [placeCaret])

  // ── Highlights ─────────────────────────────────────────────────────────────
  const onMouseUp = () => {
    const sel = getSelection()
    if (isDrill || !sel || sel.isCollapsed || !sel.rangeCount) {
      setPick(null)
      if (!panel) inputRef.current?.focus({ preventScroll: true })
      return
    }
    const range = sel.getRangeAt(0)
    const within = (n: Node) => (n instanceof Element ? n : n.parentElement)?.closest<HTMLElement>('[data-p]')
    const el = within(range.startContainer)
    if (!el || el !== within(range.endContainer)) return setPick(null)
    const pre = document.createRange()
    pre.selectNodeContents(el)
    pre.setEnd(range.startContainer, range.startOffset)
    const quote = range.toString()
    const start = pre.toString().length
    const r = range.getBoundingClientRect()
    if (quote.trim()) setPick({ x: r.left + r.width / 2, y: r.top, h: { bookId: id, chapter: pos.chapter, paragraph: Number(el.dataset.p), start, end: start + quote.length, quote } })
  }

  const openLookup = () => {
    if (!pick || !chapter) return
    const text = prepareParagraph(chapter.paragraphs[pick.h.paragraph] ?? '', s.forgiving)
    setLookup({ x: pick.x, y: pick.y, word: cleanWord(pick.h.quote), sentence: sentenceAt(text, pick.h.start) })
    getSelection()?.removeAllRanges()
    setPick(null)
  }

  const addHighlight = () => {
    if (!pick) return
    const h: Highlight = { ...pick.h, id: crypto.randomUUID(), note: '', createdAt: Date.now() }
    setHighlights((all) => [...all, h].sort((a, b) => a.chapter - b.chapter || a.paragraph - b.paragraph || a.start - b.start))
    api(`/highlights/${h.id}`, { method: 'PUT', json: h }).catch((e) => setError(e.message))
    getSelection()?.removeAllRanges()
    setPick(null)
    inputRef.current?.focus({ preventScroll: true })
  }

  const surrounding = useMemo(() => {
    const before: React.ReactNode[] = []
    const after: React.ReactNode[] = []
    if (!chapter) return { before, after, folded: false }
    const marksByParagraph = new Map<number, Highlight[]>()
    for (const h of highlights) {
      if (h.chapter !== pos.chapter) continue
      const marks = marksByParagraph.get(h.paragraph) ?? []
      marks.push(h)
      marksByParagraph.set(h.paragraph, marks)
    }
    const from = Math.max(0, pos.paragraph - 30)
    const to = Math.min(chapter.paragraphs.length, pos.paragraph + 50)
    for (let i = from; i < to; i++) {
      if (i === pos.paragraph) continue
      const previous = i < pos.paragraph
      const rows = previous ? before : after
      const text = prepareParagraph(chapter.paragraphs[i]!, s.forgiving)
      const Tag = PARAGRAPH_TAGS[chapter.headings?.[i] ?? 0]
      const state = previous ? 'done' : 'todo'
      rows.push(
        <Tag key={i} className={Tag === 'p' ? state : `${state} typing-heading`}>
          <button className="gutter" onClick={() => goTo({ chapter: pos.chapter, paragraph: i })} title={t('Type from here')} aria-label={t('Type from paragraph {number}', { number: formats.number(i + 1) })}>
            {i + 1}
          </button>
          <span data-p={i}>
            <Marked text={text} marks={marksByParagraph.get(i) ?? []} onPick={() => setPanel('notes')} />
          </span>
        </Tag>,
      )
    }
    return { before, after, folded: from > 0 }
  }, [chapter, pos, highlights, s.forgiving, goTo, t, formats])

  // ── Render ─────────────────────────────────────────────────────────────────
  if (error && !content) {
    return (
      <main className="gate">
        <h1>{t('This book could not be opened')}</h1>
        <p>{t(error)}</p>
        <Link href="/" className="btn primary">
          {t('Back to your shelf')}
        </Link>
      </main>
    )
  }
  if (!content || !chapter || !book) return <main className="gate quiet">{t('Opening the book')}</main>

  const ChapterTitle = PARAGRAPH_TAGS[chapter.titleLevel ?? 2]
  const Active = PARAGRAPH_TAGS[chapter.headings?.[pos.paragraph] ?? 0]

  const acc = accuracy(visit.keystrokes, visit.errors)
  const speed = wpm(visit.chars, visit.ms)
  const total = book.charCount || 1
  const done = finished ? total : offsets[pos.chapter]![pos.paragraph]! + Math.min(typed.length, target.length)
  const pct = Math.min(100, (done / total) * 100)
  const xp = (baseXp.current ?? 0) + xpFor(visit.chars, acc)
  const widgets: Record<Widget, [string, string]> = {
    wpm: [formats.number(Math.round(speed * (s.unit === 'cpm' ? 5 : 1))), s.unit],
    accuracy: [formats.percent(acc), t('accuracy')],
    progress: [formats.percent(pct / 100), t('of the book')],
    xp: [formats.number(xp), `XP, ${t('level {number}', { number: formats.number(levelFor(xp).level) })}`],
    time: [fmtTime(visit.ms), t('typing time')],
  }
  const statsEl = (
    <dl className="stats" data-testid="stats">
      {s.widgets.map((w) => (
        <div key={w}>
          <dt>{widgets[w][1]}</dt>
          <dd data-testid={`stat-${w}`}>{widgets[w][0]}</dd>
        </div>
      ))}
    </dl>
  )

  const runs: { ok: boolean; text: string }[] = []
  for (let i = 0; i < typed.length; i++) {
    const ok = charMatches(target[i]!, typed[i]!, s.forgiving)
    const last = runs[runs.length - 1]
    if (last && last.ok === ok) last.text += target[i]
    else runs.push({ ok, text: target[i]! })
  }

  return (
    <div className={`reader${zen ? ' zen' : ''}`} style={{ '--read-font': `var(--font-${s.font})`, '--read-size': `${s.fontSize}px`, '--read-width': `${s.lineWidth}ch` } as React.CSSProperties}>
      <div className="hairline" style={{ '--pct': `${pct}%` } as React.CSSProperties} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={t('Typed so far')} />
      <header className="running-head">
        <Link href={isDrill ? '/stats' : '/'} className="back" aria-label={t(isDrill ? 'Back to progress' : 'Back to your shelf')}>
          ←
        </Link>
        <button className="where" onClick={() => setPanel('chapters')} title="Alt+C">
          <span className="where-book">{book.title}</span>
          <span className="where-chapter">{chapter.title}</span>
        </button>
        {s.statsAt === 'top' && statsEl}
        <div className="tools">
          {!isDrill && (
            <button onClick={() => setPanel('notes')} title="Alt+N">
              {t('Notes')}
              {highlights.length > 0 && ` ${highlights.length}`}
            </button>
          )}
          {!isDrill && <button onClick={() => setPanel('test')}>{t('Word test')}</button>}
          <button onClick={() => setPanel('look')}>{t('Look and sound')}</button>
          <button onClick={() => setZen(true)} title="Alt+Z">
            {t('Zen')}
          </button>
        </div>
      </header>

      {finished ? (
        <main className="gate">
          <h1>{t(isDrill ? 'Drill done' : 'You typed the whole book')}</h1>
          <p>
            {book.title}, {formats.number(total)} {t('characters')}.
          </p>
          <div className="row">
            <Link href={isDrill ? '/stats' : '/'} className="btn primary">
              {t(isDrill ? 'Back to progress' : 'Back to your shelf')}
            </Link>
            <button
              className="btn"
              onClick={() => {
                setFinished(false)
                goTo({ chapter: 0, paragraph: 0 })
              }}
            >
              {t('Type it again')}
            </button>
          </div>
        </main>
      ) : (
        <main className="page" ref={pageRef} onMouseUp={onMouseUp} lang={book.language || undefined}>
          <ChapterTitle className="chapter-title">{chapter.title}</ChapterTitle>
          {surrounding.folded && <p className="quiet elided">{t('Earlier paragraphs are folded away.')}</p>}
          {surrounding.before}
          <Active className={Active === 'p' ? 'active' : 'active typing-heading'} data-testid="active">
            <span className="gutter here" aria-hidden>{pos.paragraph + 1}</span>
            {runs.map((r, n) => (
              <span key={n} className={r.ok ? 'ok' : 'bad'}>{r.text}</span>
            ))}
            {composing && <span className="composing">{composing}</span>}
            <span ref={markRef} className="mark">{'⁠'}</span>
            <span ref={nextRef} className="rest" data-testid="rest">{target[typed.length] ?? ''}</span>
            <span className="rest">{target.slice(typed.length + 1)}</span>
          </Active>
          {surrounding.after}
          <div
            ref={caretRef}
            className={`caret ${s.caret}${s.smoothCaret ? ' smooth' : ''}${focused ? '' : ' idle'}`}
          />
          <textarea
            ref={inputRef}
            className="capture"
            aria-label={t('Type the highlighted paragraph')}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            onInput={onInput}
            onKeyDown={onKeyDown}
            onPaste={(e) => e.preventDefault()}
            onCompositionStart={() => (isComposing.current = true)}
            onCompositionEnd={(e) => {
              isComposing.current = false
              process(e.currentTarget.value)
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />
          {!focused && !panel && !lookup && (
            <p className="nudge" role="status">
              {t('Press any key to keep typing')}
            </p>
          )}
        </main>
      )}

      {s.statsAt === 'bottom' && !finished && <footer className="running-foot">{statsEl}</footer>}
      {zen && (
        <button className="zen-exit" onClick={() => setZen(false)}>
          {t('Leave zen')} (Esc)
        </button>
      )}
      {pick && (
        <div className="pick" style={{ left: pick.x, top: pick.y }} onMouseDown={(e) => e.preventDefault()}>
          {lookupable(pick.h.quote) && <button onClick={openLookup}>{t('Look up')}</button>}
          <button onClick={addHighlight}>{t('Highlight')}</button>
        </div>
      )}
      {lookup && (
        <WordCard
          key={JSON.stringify([lookup.word, lookup.sentence, s.locale])}
          {...lookup}
          bookId={id}
          onClose={() => {
            setLookup(null)
            inputRef.current?.focus({ preventScroll: true })
          }}
        />
      )}

      {panel === 'test' && (
        <ClozeTest book={book} paragraphs={chapter.paragraphs.slice(Math.max(0, pos.paragraph - 6), pos.paragraph + 8)} onClose={() => setPanel(null)} />
      )}
      {panel && panel !== 'test' && (
        <aside className="panel" role="dialog" aria-label={t(panel === 'chapters' ? 'Chapters' : panel === 'notes' ? 'Notes' : 'Look and sound')}>
          <header>
            <h2>{t(panel === 'chapters' ? 'Chapters' : panel === 'notes' ? 'Notes' : 'Look and sound')}</h2>
            <button className="btn small" onClick={() => setPanel(null)} autoFocus>
              {t('Close')}
            </button>
          </header>
          {panel === 'chapters' && (
            <ol className="chapters">
              {content.chapters.map((ch, i) => (
                <li key={i}>
                  <button
                    aria-current={i === pos.chapter ? 'true' : undefined}
                    className={i < pos.chapter ? 'past' : ''}
                    onClick={() => {
                      setFinished(false)
                      lastCaretTop.current = -1
                      goTo({ chapter: i, paragraph: 0 })
                      setPanel(null)
                    }}
                  >
                    <span>{ch.title}</span>
                    <small>{formats.compact(offsets[i]![ch.paragraphs.length]! - offsets[i]![0]!)}</small>
                  </button>
                </li>
              ))}
            </ol>
          )}
          {panel === 'notes' && <NotesPanel book={book} content={content} highlights={highlights} setHighlights={setHighlights} />}
          {panel === 'look' && (
            <div className="stack">
              <Appearance compact />
              <TypingSettings />
              <SoundSettings />
            </div>
          )}
        </aside>
      )}
      {panel && panel !== 'test' && <div className="scrim" onClick={() => setPanel(null)} />}
    </div>
  )
}
