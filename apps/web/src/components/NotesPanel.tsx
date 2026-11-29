import type { BookContent, BookMeta, Highlight } from '@tmo/shared'
import { useState } from 'react'
import { api } from '../lib/api'
import { useT } from '../lib/i18n'

export function NotesPanel({
  book,
  content,
  highlights,
  setHighlights,
}: {
  book: BookMeta
  content: BookContent
  highlights: Highlight[]
  setHighlights: React.Dispatch<React.SetStateAction<Highlight[]>>
}) {
  const t = useT()
  const [copied, setCopied] = useState(false)

  const saveNote = (h: Highlight, note: string) => {
    if (note === h.note) return
    setHighlights((all) => all.map((x) => (x.id === h.id ? { ...x, note } : x)))
    api(`/highlights/${h.id}`, { method: 'PUT', json: { ...h, note } }).catch(() => {})
  }
  const remove = (h: Highlight) => {
    setHighlights((all) => all.filter((x) => x.id !== h.id))
    api(`/highlights/${h.id}`, { method: 'DELETE' }).catch(() => {})
  }
  const markdown = () =>
    `# ${book.title}\n\n` +
    highlights
      .map((h) => `> ${h.quote}\n>\n> ${content.chapters[h.chapter]?.title ?? ''}${h.note ? `\n\n${h.note}` : ''}`)
      .join('\n\n')

  if (!highlights.length) return <p className="quiet">{t('Select any passage you are not typing right now and choose Highlight. Your highlights and notes collect here.')}</p>

  return (
    <div className="notes">
      <button
        className="btn small"
        onClick={() => navigator.clipboard.writeText(markdown()).then(() => (setCopied(true), setTimeout(() => setCopied(false), 2000)))}
      >
        {copied ? t('Copied') : t('Copy all as Markdown')}
      </button>
      <ul>
        {highlights.map((h) => (
          <li key={h.id}>
            <blockquote>{h.quote}</blockquote>
            <p className="quiet">{content.chapters[h.chapter]?.title}</p>
            <textarea defaultValue={h.note} placeholder={t('Add a note')} aria-label={t('Note')} rows={2} onBlur={(e) => saveNote(h, e.target.value)} />
            <button className="btn small danger" onClick={() => remove(h)}>
              {t('Remove highlight')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
