import type { BookMeta } from '@tmo/shared'
import { useEffect, useState } from 'react'
import { Link } from 'wouter'
import { api } from '../lib/api'
import { useFormats, useT } from '../lib/i18n'
import { dropContent, localProgress, recallShelf, rememberShelf } from '../lib/offline'

export const percent = (b: BookMeta) =>
  b.progress?.finishedAt ? 100 : b.charCount ? Math.min(99.9, ((b.progress?.positionChars ?? 0) / b.charCount) * 100) : 0

export function BookRow({ book, children }: { book: BookMeta; children?: React.ReactNode }) {
  const t = useT()
  const formats = useFormats()
  const pct = percent(book)
  return (
    <li className="book" style={{ '--pct': `${pct}%` } as React.CSSProperties}>
      <Link href={`/read/${book.id}`} className="book-link">
        <span className="book-title">{book.title}</span>
        <span className="book-by">
          {[book.author, book.genre].filter(Boolean).join(', ') || t('Unknown author')}
          {!book.mine && ` (${t('shared by {name}', { name: book.ownerName })})`}
        </span>
        {book.summary && <span className="book-summary">{book.summary}</span>}
      </Link>
      <span className="book-pct" aria-label={t('Typed so far')}>
        {book.progress?.finishedAt ? t('Finished') : book.progress ? formats.percent(pct / 100) : t('Not started')}
        <small>
          {formats.compact(book.charCount)} {t('characters')}
        </small>
      </span>
      {children}
    </li>
  )
}

/** What was typed on this device counts immediately, before the server has heard about it. */
function withLocal(b: BookMeta): BookMeta {
  const local = localProgress(b.id)
  return local && local.updatedAt > (b.progress?.updatedAt ?? 0) ? { ...b, progress: local } : b
}

export function Shelf() {
  const t = useT()
  const formats = useFormats()
  const [books, setBooks] = useState<BookMeta[]>(() => recallShelf().map(withLocal))
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const refresh = () =>
    api<BookMeta[]>('/books')
      .then((b) => {
        setBooks(b.map(withLocal))
        rememberShelf(b)
        setError('')
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoaded(true))
  useEffect(() => void refresh(), [])

  const current = books.find((b) => b.progress && !b.progress.finishedAt)
  const act = (p: Promise<unknown>) => p.then(refresh).catch((e) => setError(e.message))

  return (
    <>
      {error && (
        <div className="notice shelf-notice" role="alert">
          <p>{t(error)}</p>
          <button className="btn small" onClick={() => void refresh()}>{t('Reload shelf')}</button>
        </div>
      )}
      {current ? (
        <section className="resume">
          <p className="quiet">{t('You were typing')}</p>
          <h1>{current.title}</h1>
          <div className="rule" style={{ '--pct': `${percent(current)}%` } as React.CSSProperties} />
          <p className="resume-meta">
            {t('Chapter {number}', { number: formats.number(current.progress!.chapter + 1) })} / {formats.number(current.chapterCount)}, {formats.percent(percent(current) / 100)}
          </p>
          <Link href={`/read/${current.id}`} className="btn primary">
            {t('Keep typing')}
          </Link>
        </section>
      ) : (
        <h1>{t('Your shelf')}</h1>
      )}

      {loaded && !error && !books.length && (
        <section className="empty" aria-labelledby="empty-shelf-title">
          <h2 id="empty-shelf-title">{t('Your shelf is empty')}</h2>
          <p>{t('Add a file, paste a passage, or pick a classic from Project Gutenberg.')}</p>
          <Link href="/add" className="btn primary">
            {t('Add a book')}
          </Link>
        </section>
      )}
      {!loaded && !books.length && <p className="quiet" role="status">{t('Loading your shelf')}</p>}
      {books.length > 0 && (
        <ul className="books">
          {books.map((b) => (
            <BookRow key={b.id} book={b}>
              <button className="more" aria-expanded={open === b.id} aria-label={t('Options for {title}', { title: b.title })} onClick={() => setOpen(open === b.id ? null : b.id)}>
                ···
              </button>
              {open === b.id && (
                <div className="book-actions">
                  {b.mine && (
                    <button className="btn" onClick={() => act(api(`/books/${b.id}`, { method: 'PATCH', json: { shared: !b.shared } }))}>
                      {b.shared ? t('Stop sharing') : t('Share with everyone here')}
                    </button>
                  )}
                  {b.mine && b.hasOriginal && (
                    <a className="btn" href={`/api/books/${b.id}/original`}>
                      {t('Download original file')}
                    </a>
                  )}
                  <button
                    className="btn danger"
                    onClick={() => {
                      const msg = b.mine ? t('Remove this book, its file, and your progress in it? This cannot be undone.') : t('Take this book off your shelf? Your progress in it will be removed.')
                      if (confirm(msg)) act(api(`/books/${b.id}`, { method: 'DELETE' }).then(() => dropContent(b.id)))
                    }}
                  >
                    {b.mine ? t('Remove book') : t('Take off my shelf')}
                  </button>
                </div>
              )}
            </BookRow>
          ))}
        </ul>
      )}
    </>
  )
}
