import { CLOZE, cjkRatio, excerptForCloze, gapCorrect, makeCloze, type BookMeta, type Cloze } from '@tmo/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useFormats, useT } from '../lib/i18n'

type Test = { cloze: Cloze; source: 'ai' | 'book' }

/**
 * "Complete the Words", after the TOEFL iBT reading task: the first sentence is whole,
 * then ten words are missing their second half. The passage comes from the pages being
 * typed, rewritten by Workers AI when it is available and quoted directly when it is not.
 */
export function ClozeTest({ book, paragraphs, onClose }: { book: BookMeta; paragraphs: string[]; onClose: () => void }) {
  const t = useT()
  const formats = useFormats()
  const [round, setRound] = useState(0)
  const [test, setTest] = useState<Test | null | 'none'>(null)
  const [answers, setAnswers] = useState<string[]>([])
  const [checked, setChecked] = useState(false)
  const inputs = useRef<(HTMLInputElement | null)[]>([])

  const load = useCallback(
    async (signal: AbortSignal) => {
      // Each round starts a little further into the surrounding pages, so "another passage" really is another.
      const window = paragraphs.slice(paragraphs.length ? round % paragraphs.length : 0)
      const context = window.join(' ').slice(0, CLOZE.contextChars)
      if (cjkRatio(context) > 0.2) return 'none' as const
      let passage: string | null = null
      try {
        const timeout = AbortSignal.timeout(25000)
        passage = (await api<{ passage: string | null }>('/cloze', { method: 'POST', json: { context }, signal: AbortSignal.any([signal, timeout]) })).passage
      } catch {
        // Offline, or the model is unavailable: the book's own words make the test instead.
      }
      const fromAi = passage ? makeCloze(passage) : null
      if (fromAi) return { cloze: fromAi, source: 'ai' as const }
      const excerpt = excerptForCloze(window) ?? excerptForCloze(paragraphs)
      const fromBook = excerpt ? makeCloze(excerpt) : null
      return fromBook ? { cloze: fromBook, source: 'book' as const } : ('none' as const)
    },
    [paragraphs, round],
  )

  useEffect(() => {
    const ctl = new AbortController()
    setTest(null)
    setChecked(false)
    load(ctl.signal).then((next) => {
      if (ctl.signal.aborted) return
      setTest(next)
      setAnswers(next === 'none' ? [] : Array(next.cloze.gaps).fill(''))
      requestAnimationFrame(() => inputs.current[0]?.focus())
    })
    return () => ctl.abort()
  }, [load])

  const gaps = test && test !== 'none' ? (test.cloze.parts.filter((p) => 'hidden' in p) as { shown: string; hidden: string }[]) : []
  const score = gaps.filter((g, i) => gapCorrect(g.hidden, answers[i] ?? '')).length

  const check = () => {
    if (!test || test === 'none' || checked) return
    setChecked(true)
    api('/cloze/attempts', { method: 'POST', json: { id: crypto.randomUUID(), bookId: book.id, correct: score, total: gaps.length, source: test.source } }).catch(() => {})
  }

  let n = -1
  return (
    <div className="cloze" role="dialog" aria-modal="true" aria-label={t('Complete the words')}>
      <header>
        <div>
          <h2>{t('Complete the words')}</h2>
          <p className="quiet">{t('Type the missing letters. The first sentence is complete; after it, ten words have lost their second half.')}</p>
        </div>
        <button className="btn small" onClick={onClose}>
          {t('Back to typing')}
        </button>
      </header>

      {test === null && <p className="quiet" role="status">{t('Writing a passage from these pages')}</p>}
      {test === 'none' && <p>{t('These pages cannot make a test. It needs a few sentences of English text; try again further into the book.')}</p>}
      {test && test !== 'none' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            check()
          }}
        >
          <p className="cloze-text" lang="en">
            {test.cloze.parts.map((part, k) => {
              if ('text' in part) return <span key={k}>{part.text}</span>
              const i = ++n
              const right = gapCorrect(part.hidden, answers[i] ?? '')
              return (
                <span key={k} className={`gap${checked ? (right ? ' right' : ' wrong') : ''}`}>
                  {part.shown}
                  <input
                    ref={(el) => void (inputs.current[i] = el)}
                    value={answers[i] ?? ''}
                    readOnly={checked}
                    maxLength={part.hidden.length}
                    style={{ width: `${part.hidden.length + 0.6}ch` }}
                    aria-label={t('Missing letters of word {number}: {word}…', { number: formats.number(i + 1), word: part.shown })}
                    autoCapitalize="off"
                    autoCorrect="off"
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => {
                      const v = e.target.value.replace(/[^A-Za-z]/g, '')
                      setAnswers((a) => a.map((x, j) => (j === i ? v : x)))
                      if (v.length === part.hidden.length) inputs.current[i + 1]?.focus()
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !answers[i] && i > 0) inputs.current[i - 1]?.focus()
                    }}
                  />
                  {checked && !right && <ins>{part.hidden}</ins>}
                </span>
              )
            })}
          </p>
          <p className="quiet">{test.source === 'ai' ? t('Rewritten from the pages you are typing by Workers AI. The gaps follow a fixed rule, so the answers are exact.') : t('Quoted directly from the pages you are typing.')}</p>
          <div className="row">
            {checked ? (
              <>
                <strong className="cloze-score" role="status">
                  {score} / {gaps.length}
                </strong>
                <button type="button" className="btn primary" onClick={() => setRound((r) => r + 1)}>
                  {t('Another passage')}
                </button>
              </>
            ) : (
              <button className="btn primary">{t('Check answers')}</button>
            )}
          </div>
        </form>
      )}
    </div>
  )
}
