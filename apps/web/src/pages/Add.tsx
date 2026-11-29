import type { BookMeta } from '@tmo/shared'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'wouter'
import { api } from '../lib/api'
import { importFile, importPaste, type Imported } from '../lib/epub'
import { useFormats, useT } from '../lib/i18n'
import { cacheContent } from '../lib/offline'
import { useSettings } from '../lib/settings'
import { BookRow } from './Shelf'

const TABS = ['File', 'Pasted text', 'Project Gutenberg', 'Wikipedia', 'Shared shelf'] as const
type Job = { id: string; name: string; state: 'working' | 'done' | 'failed'; message?: string; book?: BookMeta }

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
    <ul className="jobs" aria-live="polite">
      {jobs.map((j) => (
        <li key={j.id} className={j.state}>
          <span>{j.book?.title ?? j.name}</span>
          {j.state === 'working' && <span className="quiet">{t('Importing')}</span>}
          {j.state === 'failed' && <span className="err">{j.message && t(j.message)}</span>}
          {j.book && (
            <Link href={`/read/${j.book.id}`} className="btn primary small">
              {t('Start typing')}
            </Link>
          )}
        </li>
      ))}
    </ul>
  )
}

export function Add() {
  const t = useT()
  const [tab, setTab] = useState<(typeof TABS)[number]>('File')
  const [jobs, setJobs] = useState<Job[]>([])
  const [keep, setKeep] = useState(true)
  const [over, setOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const run: Run = async (name, work) => {
    const id = crypto.randomUUID()
    setJobs((j) => [{ id, name, state: 'working' }, ...j])
    const settle = (patch: Partial<Job>) => setJobs((all) => all.map((x) => (x.id === id ? { ...x, ...patch } : x)))
    try {
      settle({ state: 'done', book: await work() })
      return true
    } catch (e) {
      settle({ state: 'failed', message: (e as Error).message })
      return false
    }
  }
  const addFiles = (files: FileList | null) => {
    for (const f of Array.from(files ?? [])) run(f.name, async () => upload(await importFile(f), keep ? f : undefined))
  }

  return (
    <>
      <h1>{t('Add a book')}</h1>
      <div className="tabs" role="tablist">
        {TABS.map((x) => (
          <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}>
            {t(x)}
          </button>
        ))}
      </div>

      {tab === 'File' && (
        <section>
          <div
            className={`drop${over ? ' over' : ''}`}
            onDragOver={(e) => (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => (e.preventDefault(), setOver(false), addFiles(e.dataTransfer.files))}
          >
            <p>{t('Drop EPUB or TXT files here')}</p>
            <button className="btn primary" onClick={() => fileRef.current?.click()}>
              {t('Choose files')}
            </button>
            <input ref={fileRef} type="file" accept=".epub,.txt,.md,application/epub+zip,text/plain" multiple hidden onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))} />
          </div>
          <label className="check">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
            {t('Keep the original file in my storage so I can download it later')}
          </label>
          <p className="quiet">{t('Files are read in your browser. Only DRM-free books can be imported.')}</p>
        </section>
      )}
      {tab === 'Pasted text' && <Paste run={run} />}
      {tab === 'Project Gutenberg' && <Gutenberg run={run} />}
      {tab === 'Wikipedia' && <Wikipedia run={run} />}
      {tab === 'Shared shelf' && <SharedShelf />}
      {tab !== 'Shared shelf' && <Jobs jobs={jobs} />}
    </>
  )
}

type Run = (name: string, work: () => Promise<BookMeta>) => Promise<boolean>

function Paste({ run }: { run: Run }) {
  const t = useT()
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (submitting) return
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
        {t('Title')}
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        {t('Text')}
        <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} required />
      </label>
      <button className="btn primary" disabled={submitting}>{t('Add to shelf')}</button>
    </form>
  )
}

function useSearch<T>(path: (q: string) => string, deps: unknown[]) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<T[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const search = (e?: React.FormEvent) => {
    e?.preventDefault()
    setBusy(true)
    api<T[]>(path(q))
      .then((r) => (setResults(r), setError('')))
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false))
  }
  useEffect(() => setResults(null), deps) // eslint-disable-line react-hooks/exhaustive-deps
  return { q, setQ, results, error, busy, search }
}

function Gutenberg({ run }: { run: Run }) {
  const t = useT()
  type Hit = { id: number; title: string; author: string; language: string; genre: string; downloads: number }
  const s = useSearch<Hit>((q) => `/catalog/gutenberg?q=${encodeURIComponent(q)}`, [])
  useEffect(() => s.search(), []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section>
      <form className="search" onSubmit={s.search}>
        <input type="search" value={s.q} onChange={(e) => s.setQ(e.target.value)} placeholder={t('Title or author')} aria-label={t('Search Project Gutenberg')} />
        <button className="btn">{t('Search')}</button>
      </form>
      <p className="quiet">{t('More than 70,000 public-domain books. Leave the box empty to see the most downloaded.')}</p>
      {s.error && <p className="notice">{t(s.error)}</p>}
      {s.busy && <p className="quiet">{t('Searching')}</p>}
      {s.results && !s.results.length && <p>{t('No books match that search.')}</p>}
      <ul className="hits">
        {s.results?.map((h) => (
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
  const s = useSearch<Hit>((q) => `/catalog/wikipedia?lang=${lang}&q=${encodeURIComponent(q)}`, [lang])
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
