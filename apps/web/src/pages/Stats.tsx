import { accuracy, levelFor, localDay, pickDrillSentences, streak, weakGrams, wpm, type BookMeta, type Stats } from '@tmo/shared'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { api } from '../lib/api'
import { useFormats, useT } from '../lib/i18n'
import { useMe } from '../lib/me'
import { loadContent } from '../lib/offline'
import { useSettings } from '../lib/settings'

function Heatmap({ daily }: { daily: Stats['daily'] }) {
  const t = useT()
  const formats = useFormats()
  const byDay = new Map(daily.map((d) => [d.day, d.chars]))
  const max = Math.max(1, ...daily.map((d) => d.chars))
  const start = new Date()
  start.setDate(start.getDate() - 52 * 7 - start.getDay())
  const cells: React.ReactNode[] = []
  const today = localDay()
  for (let i = 0; i < 53 * 7; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    const day = localDay(d)
    if (day > today) break
    const chars = byDay.get(day) ?? 0
    const level = chars ? Math.min(4, 1 + Math.floor((chars / max) * 3.999)) : 0
    cells.push(
      <rect key={day} x={Math.floor(i / 7) * 13} y={(i % 7) * 13} width="10" height="10" rx="2" className={`heat l${level}`}>
        <title>{`${formats.day(day)}: ${formats.number(chars)} ${t('characters')}`}</title>
      </rect>,
    )
  }
  return (
    <svg viewBox="0 0 689 91" className="heatmap" role="img" aria-label={t('Characters typed each day over the past year')}>
      {cells}
    </svg>
  )
}

function Trend({ points, unit }: { points: { day: string; speed: number; acc: number }[]; unit: string }) {
  const t = useT()
  const formats = useFormats()
  if (points.length < 2) return <p className="quiet">{t('Type on two different days to see a trend.')}</p>
  const W = 680
  const H = 180
  const max = Math.max(...points.map((p) => p.speed)) * 1.1
  const min = Math.min(...points.map((p) => p.speed)) * 0.9
  const x = (i: number) => 4 + (i / (points.length - 1)) * (W - 8)
  const y = (v: number) => H - 4 - ((v - min) / (max - min || 1)) * (H - 8)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.speed).toFixed(1)}`).join('')
  return (
    <figure className="trend">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('Speed on each day you typed')}>
        <path d={`${line}L${x(points.length - 1)},${H}L${x(0)},${H}Z`} className="area" />
        <path d={line} className="line" />
        {points.map((p, i) => (
          <circle key={p.day} cx={x(i)} cy={y(p.speed)} r="3.5">
            <title>{`${formats.day(p.day)}: ${formats.number(Math.round(p.speed))} ${unit}, ${formats.percent(p.acc)}`}</title>
          </circle>
        ))}
      </svg>
      <figcaption>
        <span>{formats.day(points[0]!.day)}</span>
        <span>
          {t('{min} to {max} {unit}', { min: formats.number(Math.round(min)), max: formats.number(Math.round(max)), unit })}
        </span>
        <span>{formats.day(points[points.length - 1]!.day)}</span>
      </figcaption>
    </figure>
  )
}

export function StatsPage() {
  const t = useT()
  const formats = useFormats()
  const me = useMe((m) => m.me)
  const unit = useSettings((s) => s.unit)
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState('')
  const [size, setSize] = useState<2 | 3>(2)
  const [drillNote, setDrillNote] = useState('')
  const [, navigate] = useLocation()

  // Builds a drill from the book being typed: its own sentences, picked for the weakest letter combinations.
  const startDrill = async () => {
    if (!stats) return
    setDrillNote('Choosing sentences')
    try {
      const shelf = await api<BookMeta[]>('/books')
      const grams = weakGrams(stats.ngrams)
      for (const book of shelf.filter((b) => b.progress).concat(shelf.filter((b) => !b.progress)).slice(0, 3)) {
        const content = await loadContent(book.id)
        const from = book.progress?.finishedAt ? 0 : (book.progress?.chapter ?? 0)
        const chapters = [...content.chapters.slice(from), ...content.chapters.slice(0, from)]
        const picked = pickDrillSentences(chapters.flatMap((c) => c.paragraphs).slice(0, 4000), grams)
        if (picked.length >= 3) {
          sessionStorage.setItem('tmo.drill', JSON.stringify({ title: `${t('Drill')}: ${grams.join(' ')}`, sourceBookId: book.id, content: { chapters: [{ title: `${t('From')} ${book.title}`, paragraphs: picked }] } }))
          return navigate('/read/drill')
        }
      }
      setDrillNote('Your recent books have too few English sentences with these combinations. Type a little more and try again.')
    } catch (e) {
      setDrillNote((e as Error).message)
    }
  }
  useEffect(() => {
    api<Stats>('/stats').then(setStats).catch((e) => setError(e.message))
  }, [])

  const k = unit === 'cpm' ? 5 : 1
  const grams = useMemo(() => {
    const pool = (stats?.ngrams ?? []).filter((g) => g.gram.length === size && g.count >= 8)
    const missed = [...pool].filter((g) => g.errors > 0).sort((a, b) => b.errors / b.count - a.errors / a.count).slice(0, 10)
    const slow = [...pool].sort((a, b) => b.ms / b.count - a.ms / a.count).slice(0, 10)
    return { missed, slow }
  }, [stats, size])

  if (error) return <p className="notice">{t(error)}</p>
  if (!stats) return <p className="quiet">{t('Adding things up')}</p>
  const { totals } = stats
  const lv = levelFor(me?.xp ?? 0)
  if (!totals.sessions) {
    return (
      <>
        <h1>{t('Progress')}</h1>
        <p>{t('Nothing to show yet. Type a few paragraphs and your speed, accuracy and weak letter pairs will appear here.')}</p>
      </>
    )
  }
  const trend = stats.daily.filter((d) => d.chars >= 100).slice(-60).map((d) => ({ day: d.day, speed: wpm(d.chars, d.ms) * k, acc: accuracy(d.keystrokes, d.errors) }))
  const maxBook = Math.max(1, ...stats.books.map((b) => b.ms))

  return (
    <>
      <h1>{t('Progress')}</h1>
      <dl className="figures">
        <div>
          <dt>{t('Average speed')}</dt>
          <dd>
            {formats.number(Math.round(wpm(totals.chars, totals.ms) * k))} <small>{unit}</small>
          </dd>
        </div>
        <div>
          <dt>{t('Best session')}</dt>
          <dd>
            {formats.number(Math.round(totals.bestWpm * k))} <small>{unit}</small>
          </dd>
        </div>
        <div>
          <dt>{t('Accuracy')}</dt>
          <dd>{formats.percent(accuracy(totals.keystrokes, totals.errors))}</dd>
        </div>
        <div>
          <dt>{t('Typing time')}</dt>
          <dd>{formats.duration(totals.ms)}</dd>
        </div>
        <div>
          <dt>{t('Characters')}</dt>
          <dd>{formats.number(totals.chars)}</dd>
        </div>
        <div>
          <dt>{t('Day streak')}</dt>
          <dd>{formats.number(streak(stats.daily.map((d) => d.day)))}</dd>
        </div>
        {stats.words?.total > 0 && (
          <div>
            <dt>{t('Words saved')}</dt>
            <dd>
              {formats.number(stats.words.total)}{' '}
              <small>
                <Link href="/words">
                  {t('{count} due', { count: formats.number(stats.words.due) })}
                </Link>
              </small>
            </dd>
          </div>
        )}
        {stats.cloze?.tests > 0 && (
          <div>
            <dt>{t('Word tests')}</dt>
            <dd>
              {formats.percent(stats.cloze.correct / stats.cloze.total)} <small>{t('{count} taken', { count: formats.number(stats.cloze.tests) })}</small>
            </dd>
          </div>
        )}
      </dl>

      <section>
        <h2>
          {t('Level {number}', { number: formats.number(lv.level) })}
        </h2>
        <div className="rule" style={{ '--pct': `${(((me?.xp ?? 0) - lv.floor) / (lv.next - lv.floor)) * 100}%` } as React.CSSProperties} />
        <p className="quiet">
          {t('{xp} XP. {remaining} to the next level.', { xp: formats.number(me?.xp ?? 0), remaining: formats.number(lv.next - (me?.xp ?? 0)) })}
        </p>
      </section>

      <section>
        <h2>{t('The past year')}</h2>
        <Heatmap daily={stats.daily} />
      </section>

      <section>
        <h2>{t('Speed by day')}</h2>
        <Trend points={trend} unit={unit} />
      </section>

      <section>
        <h2>{t('Letter combinations to practise')}</h2>
        <div className="tabs minor">
          <button aria-pressed={size === 2} onClick={() => setSize(2)}>
            {t('Pairs')}
          </button>
          <button aria-pressed={size === 3} onClick={() => setSize(3)}>
            {t('Triples')}
          </button>
        </div>
        {grams.slow.length > 0 && (
          <div className="row">
            <button className="btn primary" onClick={startDrill}>
              {t('Drill these in sentences from my book')}
            </button>
            {drillNote && <span className="quiet" role="status">{t(drillNote)}</span>}
          </div>
        )}
        {!grams.slow.length ? (
          <p className="quiet">{t('Keep typing: a combination needs to come up eight times before it is measured.')}</p>
        ) : (
          <div className="grams">
            <table>
              <caption>{t('Most often mistyped')}</caption>
              <tbody>
                {grams.missed.map((g) => (
                  <tr key={g.gram}>
                    <th>{g.gram}</th>
                    <td className="bar" style={{ '--pct': `${(g.errors / g.count / (grams.missed[0]!.errors / grams.missed[0]!.count)) * 100}%`, '--bar': 'var(--error)' } as React.CSSProperties}>
                      {((g.errors / g.count) * 100).toFixed(0)}% <small>{t('of')} {g.count}</small>
                    </td>
                  </tr>
                ))}
                {!grams.missed.length && (
                  <tr>
                    <td>{t('No mistakes recorded yet.')}</td>
                  </tr>
                )}
              </tbody>
            </table>
            <table>
              <caption>{t('Slowest')}</caption>
              <tbody>
                {grams.slow.map((g) => (
                  <tr key={g.gram}>
                    <th>{g.gram}</th>
                    <td className="bar" style={{ '--pct': `${(g.ms / g.count / (grams.slow[0]!.ms / grams.slow[0]!.count)) * 100}%` } as React.CSSProperties}>
                      {Math.round(g.ms / g.count)} ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2>{t('Time in each book')}</h2>
        <table className="wide">
          <tbody>
            {stats.books.map((b) => (
              <tr key={b.bookId}>
                <th>{b.title}</th>
                <td className="bar" style={{ '--pct': `${(b.ms / maxBook) * 100}%` } as React.CSSProperties}>
                  {formats.duration(b.ms)} <small>{formats.number(Math.round(wpm(b.chars, b.ms) * k))} {unit}</small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}
