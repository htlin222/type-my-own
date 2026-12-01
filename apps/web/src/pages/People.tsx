import { levelFor, type Person } from '@tmo/shared'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useFormats, useT } from '../lib/i18n'
import { useRoster } from '../lib/live'

export function People() {
  const t = useT()
  const formats = useFormats()
  const [people, setPeople] = useState<Person[] | null>(null)
  const [period, setPeriod] = useState<'all' | 'week'>('all')
  const [only, setOnly] = useState(false)
  const [error, setError] = useState('')
  const roster = useRoster()

  const load = () => api<Person[]>('/people').then(setPeople).catch((e) => setError(e.message))
  useEffect(() => void load(), [])
  // Someone who joined after this page opened is in the live roster but not yet in the list: fetch them.
  const strangers = people ? roster.filter((r) => !people.some((p) => p.id === r.id)).length : 0
  useEffect(() => {
    if (strangers) load()
  }, [strangers])

  const score = (p: Person) => (period === 'week' ? p.weekXp : p.xp)
  const rows = (people ?? []).filter((p) => !only || p.following || p.me).sort((a, b) => score(b) - score(a))
  const follow = (p: Person) => api(`/follows/${p.id}`, { method: p.following ? 'DELETE' : 'PUT' }).then(load).catch((e) => setError(e.message))

  return (
    <>
      <h1>{t('People')}</h1>
      <div className="row">
        <div className="tabs minor">
          <button aria-pressed={period === 'all'} onClick={() => setPeriod('all')}>
            {t('All time')}
          </button>
          <button aria-pressed={period === 'week'} onClick={() => setPeriod('week')}>
            {t('Last 7 days')}
          </button>
        </div>
        <label className="check">
          <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />
          {t('Only people I follow')}
        </label>
      </div>
      {error && <p className="notice">{t(error)}</p>}
      {people && rows.length <= 1 && <p className="quiet">{t('You are the only one here so far. Add someone to the Cloudflare Access guest list and they will appear after their first visit.')}</p>}
      <ol className="people">
        {rows.map((p, i) => {
          const seat = roster.find((r) => r.id === p.id)
          return (
            <li key={p.id} className={p.me ? 'me' : ''}>
              <span className="rank">{formats.number(i + 1)}</span>
              <div>
                <strong>
                  {p.name}
                  {p.me && ` (${t('you')})`}
                </strong>
                <span className="quiet">
                  {seat?.book ? (
                    <>
                      <i className="live" /> {t('Typing now: {title}', { title: seat.book })}
                      {seat.wpm > 0 && `, ${formats.number(seat.wpm)} wpm`}
                    </>
                  ) : p.currentTitle ? (
                    t('Last typed: {title}', { title: p.currentTitle })
                  ) : (
                    t('Has not started a book')
                  )}
                </span>
              </div>
              <span className="xp">
                {formats.number(score(p))} XP
                <small>
                  {t('level {number}', { number: formats.number(levelFor(p.xp).level) })}
                </small>
              </span>
              {!p.me && (
                <button className="btn small" aria-pressed={p.following} onClick={() => follow(p)}>
                  {p.following ? t('Following') : t('Follow')}
                </button>
              )}
            </li>
          )
        })}
      </ol>
    </>
  )
}
