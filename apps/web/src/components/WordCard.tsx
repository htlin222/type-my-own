import type { SavedWord } from '@tmo/shared'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useT } from '../lib/i18n'
import { useSettings } from '../lib/settings'

/** Shown beside a selected word: looks it up, lets you correct the meaning, and saves it for review. */
export function WordCard({ word, sentence, bookId, x, y, onClose }: { word: string; sentence: string; bookId: string; x: number; y: number; onClose: () => void }) {
  const t = useT()
  const locale = useSettings((s) => s.locale)
  const [meaning, setMeaning] = useState('')
  const [state, setState] = useState<'looking' | 'ready' | 'saved'>('looking')
  const [error, setError] = useState('')
  const touched = useRef(false)

  useEffect(() => {
    let alive = true
    api<{ meaning: string | null }>('/words/lookup', { method: 'POST', json: { word, sentence, lang: locale } })
      .then((r) => alive && !touched.current && r.meaning && setMeaning(r.meaning))
      .catch(() => {})
      .finally(() => alive && setState((s) => (s === 'looking' ? 'ready' : s)))
    return () => void (alive = false)
  }, [word, sentence, locale])

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    api<SavedWord>(`/words/${crypto.randomUUID()}`, { method: 'PUT', json: { word, meaning, sentence, bookId } })
      .then(() => {
        setState('saved')
        setTimeout(onClose, 900)
      })
      .catch((err) => setError(err.message))
  }

  const below = y < window.innerHeight * 0.6
  return (
    <form
      className="word-card"
      role="dialog"
      aria-label={t('Look up: {word}', { word })}
      style={{ left: Math.min(Math.max(x - 170, 12), window.innerWidth - 352), ...(below ? { top: y + 34 } : { bottom: window.innerHeight - y + 10 }) }}
      onSubmit={save}
      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onClose())}
    >
      <strong>{word}</strong>
      <p className="quiet">{sentence}</p>
      <label>
        {state === 'looking' ? t('Looking it up') : t('Meaning')}
        <textarea
          rows={3}
          value={meaning}
          autoFocus
          placeholder={state === 'ready' ? t('No definition found. Write your own.') : ''}
          onChange={(e) => {
            touched.current = true
            setMeaning(e.target.value)
          }}
        />
      </label>
      {error && <p className="notice">{t(error)}</p>}
      <div className="row">
        <button className="btn primary small" disabled={state === 'saved'}>
          {state === 'saved' ? t('Saved for review') : t('Save word')}
        </button>
        <button type="button" className="btn small" onClick={onClose}>
          {t('Close')}
        </button>
      </div>
    </form>
  )
}
