import { gapSentence, sameWord, type SavedWord } from '@tmo/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useT } from '../lib/i18n'

function when(dueAt: number, t: (s: string) => string): string {
  const diff = dueAt - Date.now()
  if (diff <= 0) return t('Due now')
  const days = Math.round(diff / 86400000)
  if (days >= 1) return `${t('In')} ${days} ${t(days === 1 ? 'day' : 'days')}`
  const hours = Math.round(diff / 3600000)
  return hours >= 1 ? `${t('In')} ${hours} h` : `${t('In')} ${Math.max(1, Math.round(diff / 60000))} min`
}

/** One due word: its meaning and its sentence from the book with the word cut out. Typing it is the review. */
function Review({ card, left, onDone }: { card: SavedWord; left: number; onDone: (correct: boolean) => void }) {
  const t = useT()
  const [typed, setTyped] = useState('')
  const [missed, setMissed] = useState(false)
  const [right, setRight] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const gap = useMemo(() => gapSentence(card.sentence, card.word), [card])
  const answer = gap?.answer ?? card.word

  useEffect(() => {
    setTyped('')
    setMissed(false)
    setRight(false)
    input.current?.focus()
  }, [card.id])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (right || !typed.trim()) return
    if (sameWord(answer, typed)) {
      setRight(true)
      setTimeout(() => onDone(!missed), 600)
    } else {
      // A miss shows the answer; typing it out once is what moves the review on.
      setMissed(true)
      setTyped('')
    }
  }

  return (
    <form className="review" onSubmit={submit}>
      <p className="quiet">
        {left} {t('to review')}
      </p>
      <p className="review-meaning">{card.meaning || t('No meaning saved. Recall the word from its sentence.')}</p>
      <p className="review-sentence" lang="en">
        {gap ? (
          <>
            {gap.before}
            <span className={`review-gap${right ? ' right' : ''}`}>{right ? gap.answer : answer[0] + '_'.repeat(Math.max(2, answer.length - 1))}</span>
            {gap.after}
          </>
        ) : (
          card.sentence
        )}
      </p>
      {missed && !right && (
        <p className="review-answer" role="status">
          {t('The word is')} <strong>{answer}</strong>. {t('Type it once to continue.')}
        </p>
      )}
      <div className="search">
        <input
          ref={input}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          aria-label={t('Type the missing word')}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
        />
        <button className="btn primary">{t('Check')}</button>
      </div>
    </form>
  )
}

export function Words() {
  const t = useT()
  const [words, setWords] = useState<SavedWord[] | null>(null)
  const [error, setError] = useState('')
  const [, tick] = useState(0)

  useEffect(() => {
    api<SavedWord[]>('/words').then(setWords).catch((e) => setError(e.message))
  }, [])

  const due = (words ?? []).filter((w) => w.dueAt <= Date.now()).sort((a, b) => a.dueAt - b.dueAt)
  const current = due[0]

  const done = (correct: boolean) => {
    if (!current) return
    api<SavedWord>(`/words/${current.id}/review`, { method: 'POST', json: { correct } })
      .then((next) => setWords((all) => (all ?? []).map((w) => (w.id === next.id ? next : w))))
      .catch((e) => setError(e.message))
      .finally(() => tick((n) => n + 1))
  }
  const remove = (w: SavedWord) => {
    setWords((all) => (all ?? []).filter((x) => x.id !== w.id))
    api(`/words/${w.id}`, { method: 'DELETE' }).catch((e) => setError(e.message))
  }

  return (
    <>
      <h1>{t('Words')}</h1>
      {error && <p className="notice">{error}</p>}
      {words && !words.length && <p>{t('No saved words yet. In a book, double-click a word you are not typing and choose Look up.')}</p>}
      {current && <Review card={current} left={due.length} onDone={done} />}
      {words && words.length > 0 && !current && <p className="review-clear">{t('Nothing is due. Saved words come back here when it is time to recall them.')}</p>}
      {words && words.length > 0 && (
        <section>
          <h2>
            {t('Your list')} <small>{words.length}</small>
          </h2>
          <table className="wide words">
            <tbody>
              {[...words]
                .sort((a, b) => a.word.localeCompare(b.word))
                .map((w) => (
                  <tr key={w.id}>
                    <th>{w.word}</th>
                    <td>{w.meaning}</td>
                    <td className="quiet">{when(w.dueAt, t)}</td>
                    <td>
                      <button className="btn small danger" onClick={() => remove(w)} aria-label={`${t('Remove')} ${w.word}`}>
                        {t('Remove')}
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  )
}
