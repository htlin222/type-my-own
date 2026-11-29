import type { BookMeta } from '@tmo/shared'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'wouter'
import { api } from '../lib/api'
import { importFile, importPaste, MAX_FILE_BYTES, MAX_PASTE_CHARS, type Imported } from '../lib/epub'
import { useFormats, useT } from '../lib/i18n'
import { cacheContent } from '../lib/offline'
import { useSettings } from '../lib/settings'
import { BookRow } from './Shelf'

const TABS = ['File', 'Pasted text', 'Project Gutenberg', 'Wikipedia', 'Shared shelf'] as const
const IMPORT_STATUS = { queued: 'Queued', reading: 'Reading file', saving: 'Saving to shelf', failed: 'Import failed' } as const
type Job = { id: string; name: string; state: keyof typeof IMPORT_STATUS | 'done'; message?: string; book?: BookMeta }

async function upload(imp: Imported, original?: File): Promise<BookMeta> {
  const form = new FormData()
  form.set('meta', JSON.stringify({ title: imp.title, author: imp.author, language: imp.language, source: imp.source }))
  form.set('content', JSON.stringify(imp.content))
  if (original) form.set('original', original)
  const book = await api<BookMeta>('/books', { method: 'POST', body: form })
  cacheContent(book.id, imp.content)
  return book
}

function Jobs({ jobs }: { jobs: Job[] }) {
  const t = useT()
  if (!jobs.length) return null
  return (
    <section className="imports" aria-labelledby="import-results">
      <h2 id="import-results">{t('Imports')}</h2>
      <ul className="jobs" aria-live="polite">
        {jobs.map((j) => (
          <li key={j.id} className={j.state}>
            <div className="job-detail">
              <strong>{j.book?.title ?? j.name}</strong>
              {j.message && <span className="err">{t(j.message)}</span>}
              {j.book && <small>{t(j.book.hasOriginal ? 'Text and original file saved' : 'Text saved')}</small>}
            </div>
            <div className="job-action">
              {j.book ? (
                <Link href={`/read/${j.book.id}`} className="btn small">
                  {t('Start typing')}
                </Link>
              ) : j.state !== 'done' && (
                <span className="quiet">{t(IMPORT_STATUS[j.state])}</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Add() {
  const t = useT()
  const formats = useFormats()
  const [tab, setTab] = useState<(typeof TABS)[number]>('File')
  const [jobs, setJobs] = useState<Job[]>([])
  const [keep, setKeep] = useState(true)
  const [over, setOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const fileQueue = useRef(Promise.resolve())

  const run: Run = async (name, work, queued = false) => {
    const id = crypto.randomUUID()
    setJobs((j) => [{ id, name, state: queued ? 'queued' : 'saving' }, ...j])
    const settle = (patch: Partial<Job>) => setJobs((all) => all.map((x) => (x.id === id ? { ...x, ...patch } : x)))
    const execute = async () => {
      if (queued) settle({ state: 'reading' })
      try {
        settle({ state: 'done', book: await work(() => settle({ state: 'saving' })) })
        return true
      } catch (e) {
        settle({ state: 'failed', message: (e as Error).message })
        return false
      }
    }
    if (!queued) return execute()
    const next = fileQueue.current.then(execute)
    fileQueue.current = next.then(() => undefined)
    return next
  }
  const addFiles = (files: FileList | null) => {
    for (const file of Array.from(files ?? [])) {
      void run(file.name, async (saving) => {
        const imported = await importFile(file)
        saving()
        return upload(imported, keep ? file : undefined)
      }, true)
    }
  }

  const panels = {
    File: (
      <section className="import-file">
        <div
          className={`drop${over ? ' over' : ''}`}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes('Files')) return
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={(e) => {
            if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setOver(false)
          }}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            addFiles(e.dataTransfer.files)
          }}
        >
          <div>
            <p className="drop-title">{t('Drop your files here')}</p>
            <p className="quiet" id="import-file-limits">
              {t('DRM-free EPUB, TXT, or Markdown. Up to {size} MB per file.', { size: formats.number(MAX_FILE_BYTES / 1024 ** 2) })}
            </p>
          </div>
          <button className="btn primary" aria-describedby="import-file-limits" onClick={() => fileRef.current?.click()}>
            {t('Choose files')}
          </button>
          <input ref={fileRef} type="file" accept=".epub,.txt,.md,application/epub+zip,text/plain" multiple hidden onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))} />
        </div>
        <label className="check import-original">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} aria-labelledby="import-original-label" aria-describedby="import-storage" />
          <span>
            <span id="import-original-label">{t('Keep the original file')}</span>
            <small id="import-storage">{t('The extracted text is saved to your shelf. Keep the original to download it later.')}</small>
          </span>
        </label>
      </section>
    ),
    'Pasted text': <Paste run={run} />,
    'Project Gutenberg': <Gutenberg run={run} />,
    Wikipedia: <Wikipedia run={run} />,
    'Shared shelf': <SharedShelf />,
  }

  return (
    <>
      <h1 id="add-book-heading">{t('Add a book')}</h1>
      <div className="tabs import-tabs" role="tablist" aria-labelledby="add-book-heading">
        {TABS.map((name, index) => (
          <button
            key={name}
            id={`import-tab-${index}`}
            role="tab"
            aria-controls={`import-panel-${index}`}
            aria-selected={tab === name}
            tabIndex={tab === name ? 0 : -1}
            onClick={() => setTab(name)}
            onKeyDown={(e) => {
              const destinations: Record<string, number> = {
                ArrowLeft: (index + TABS.length - 1) % TABS.length,
                ArrowRight: (index + 1) % TABS.length,
                Home: 0,
                End: TABS.length - 1,
              }
              const next = destinations[e.key]
              if (typeof next !== 'number') return
              e.preventDefault()
              setTab(TABS[next]!)
              e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#import-tab-${next}`)?.focus()
            }}
          >
            {t(name)}
          </button>
        ))}
      </div>
      {TABS.map((name, index) => (
        <div key={name} id={`import-panel-${index}`} role="tabpanel" aria-labelledby={`import-tab-${index}`} hidden={tab !== name} tabIndex={0}>
          {(tab === name || name === 'Pasted text') && panels[name]}
        </div>
      ))}
      <Jobs jobs={jobs} />
    </>
  )
}

type Run = (name: string, work: (saving: () => void) => Promise<BookMeta>, queued?: boolean) => Promise<boolean>

function Paste({ run }: { run: Run }) {
  const t = useT()
  const formats = useFormats()
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const tooLong = text.length > MAX_PASTE_CHARS
  return (
    <form
      className="stack paste-form"
      onSubmit={async (e) => {
        e.preventDefault()
        if (submitting || tooLong || !text.trim()) return
        setSubmitting(true)
        const added = await run(title || t('Pasted text'), async () => upload(importPaste(text, title)))
        setSubmitting(false)
        if (added) {
          setText((current) => current === text ? '' : current)
          setTitle((current) => current === title ? '' : current)
        }
      }}
    >
      <label>
        <span>{t('Title')} <small>{t('(optional)')}</small></span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        {t('Text')}
        <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={tooLong || undefined} aria-describedby="pasted-text-count" required />
      </label>
      <div className="paste-footer">
        <small id="pasted-text-count" className={tooLong ? 'err' : undefined}>
          {tooLong
            ? t('Shorten the text to {limit} characters.', { limit: formats.number(MAX_PASTE_CHARS) })
            : t(text.length === 1 ? '{count} character' : '{count} characters', { count: formats.number(text.length) })}
        </small>
        <button className="btn primary" disabled={submitting || tooLong || !text.trim()}>{t(submitting ? 'Saving to shelf' : 'Add to shelf')}</button>
      </div>
    </form>
  )
}

function useSearch<T>(path: (q: string) => string, deps: unknown[]) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef<AbortController | null>(null)
  const search = (e?: React.FormEvent) => {
    e?.preventDefault()
    active.current?.abort()
    const request = new AbortController()
    active.current = request
    setBusy(true)
    setError('')
    setResults(null)
    api<T>(path(q), { signal: request.signal })
      .then((r) => { if (!request.signal.aborted) setResults(r) })
      .catch((err) => { if (!request.signal.aborted) setError(err.message) })
      .finally(() => { if (!request.signal.aborted) setBusy(false) })
  }
  useEffect(() => {
    setResults(null)
    setError('')
    setBusy(false)
    return () => active.current?.abort()
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  return { q, setQ, results, error, busy, search }
}

function Gutenberg({ run }: { run: Run }) {
  const t = useT()
  type Hit = { id: number; title: string; author: string; language: string; genre: string; downloads: number }
  const s = useSearch<{ results: Hit[]; featured: boolean }>((q) => `/catalog/gutenberg?details=1&q=${encodeURIComponent(q)}`, [])
  useEffect(() => s.search(), []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section>
      <form className="search" onSubmit={s.search}>
        <input type="search" value={s.q} onChange={(e) => s.setQ(e.target.value)} placeholder={t('Title, author, book link, or ID')} aria-label={t('Search Project Gutenberg')} />
        <button className="btn">{t('Search')}</button>
      </form>
      <p className="quiet">{t('Search the catalog or enter a Project Gutenberg book link or ID.')}</p>
      {s.error && <p className="notice">{t(s.error)}</p>}
      {s.busy && <p className="quiet">{t('Searching')}</p>}
      {s.results?.featured && <p className="quiet" role="status">{t('The full catalog is temporarily unavailable. Search featured books below or enter a book link or ID.')}</p>}
      {s.results && !s.results.results.length && <p>{t('No books match that search.')}</p>}
      <ul className="hits">
        {s.results?.results.map((h) => (
          <li key={h.id}>
            <div>
              <strong>{h.title}</strong>
              <span className="quiet">{[h.author, h.genre, h.language.toUpperCase()].filter(Boolean).join(', ')}</span>
            </div>
            <button className="btn small" onClick={() => run(h.title, () => api<BookMeta>('/import/gutenberg', { method: 'POST', json: { id: h.id } }))}>
              {t('Add to shelf')}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Wikipedia({ run }: { run: Run }) {
  const t = useT()
  const formats = useFormats()
  const locale = useSettings((s) => s.locale)
  const [lang, setLang] = useState(locale === 'zh-TW' ? 'zh' : 'en')
  type Hit = { title: string; snippet: string; words: number }
  const s = useSearch<Hit[]>((q) => `/catalog/wikipedia?lang=${lang}&q=${encodeURIComponent(q)}`, [lang])
  return (
    <section>
      <form className="search" onSubmit={s.search}>
        <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('Language')}>
          {['en', 'zh', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'pt', 'nl'].map((l) => (
            <option key={l} value={l}>{formats.language.of(l)}</option>
          ))}
        </select>
        <input type="search" value={s.q} onChange={(e) => s.setQ(e.target.value)} placeholder={t('Any topic')} aria-label={t('Search Wikipedia')} required />
        <button className="btn">{t('Search')}</button>
      </form>
      <p className="quiet">{t('Articles make good short sessions.')}</p>
      {s.error && <p className="notice">{t(s.error)}</p>}
      {s.busy && <p className="quiet">{t('Searching')}</p>}
      {s.results && !s.results.length && <p>{t('No articles match that search.')}</p>}
      <ul className="hits">
        {s.results?.map((h) => (
          <li key={h.title}>
            <div>
              <strong>{h.title}</strong>
              <span className="quiet">
                {formats.number(h.words)} {t('words')}. <span lang={lang}>{h.snippet}</span>
              </span>
            </div>
            <button className="btn small" onClick={() => run(h.title, () => api<BookMeta>('/import/wikipedia', { method: 'POST', json: { title: h.title, lang } }))}>
              {t('Add to shelf')}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function SharedShelf() {
  const t = useT()
  const [books, setBooks] = useState<BookMeta[] | null>(null)
  const [sort, setSort] = useState<'popular' | 'new'>('popular')
  const [error, setError] = useState('')
  useEffect(() => {
    api<BookMeta[]>('/books?shelf=shared').then(setBooks).catch((e) => setError(e.message))
  }, [])
  const sorted = books && [...books].sort((a, b) => (sort === 'new' ? b.createdAt - a.createdAt : (b.typists ?? 0) - (a.typists ?? 0)))
  return (
    <section>
      <p className="quiet">{t('Books that people in this library chose to share. Opening one puts it on your shelf.')}</p>
      <div className="tabs minor">
        <button aria-pressed={sort === 'popular'} onClick={() => setSort('popular')}>
          {t('Most typed')}
        </button>
        <button aria-pressed={sort === 'new'} onClick={() => setSort('new')}>
          {t('Newest')}
        </button>
      </div>
      {error && <p className="notice">{t(error)}</p>}
      {sorted && !sorted.length && <p>{t('Nobody has shared a book yet. Share one of yours from its options on the shelf.')}</p>}
      <ul className="books">{sorted?.map((b) => <BookRow key={b.id} book={b} />)}</ul>
    </section>
  )
}
