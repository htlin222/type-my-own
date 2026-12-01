import { useState } from 'react'
import { Appearance, SoundSettings, TypingSettings } from '../components/SettingsSections'
import { api } from '../lib/api'
import { useT } from '../lib/i18n'
import { useMe } from '../lib/me'
import { isLocale, LOCALES, useSettings } from '../lib/settings'

export function SettingsPage() {
  const t = useT()
  const s = useSettings()
  const { me, patch } = useMe()
  const [name, setName] = useState(me?.name ?? '')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const wipe = async () => {
    if (prompt(t('This removes your books, files, progress, notes and account from this library. Type DELETE to confirm.')) !== 'DELETE') return
    try {
      await api('/me', { method: 'DELETE' })
      localStorage.clear()
      indexedDB.deleteDatabase('keyval-store')
      location.href = '/'
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div className="settings">
      <h1>{t('Settings')}</h1>
      {error && <p className="notice">{t(error)}</p>}
      <Appearance />
      <TypingSettings />
      <SoundSettings />

      <section className="stack">
        <h2>{t('Language')}</h2>
        <label>
          {t('Interface language')}
          <select value={s.locale} onChange={(e) => {
            const locale = e.target.value
            if (isLocale(locale)) s.set({ locale })
          }}>
            {Object.entries(LOCALES).map(([locale, name]) => <option key={locale} value={locale} lang={locale}>{name}</option>)}
          </select>
        </label>
      </section>

      <section className="stack">
        <h2>{t('Profile')}</h2>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault()
            patch({ name }).then(() => setSaved(true)).catch((err) => setError(err.message))
          }}
        >
          <label className="grow">
            {t('Name shown to others')}
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
          </label>
          <button className="btn">{t('Save name')}</button>
        </form>
        {saved && <p className="quiet" role="status">{t('Name saved')}</p>}
        <label className="check">
          <input type="checkbox" checked={me?.isPublic ?? true} onChange={(e) => patch({ isPublic: e.target.checked }).catch((err) => setError(err.message))} />
          <span>
            {t('Show me on the People page')}
            <small>{t('Others in this library see your name, XP and the title you are typing. Turn this off to type unseen.')}</small>
          </span>
        </label>
        <p className="quiet">{me?.email}</p>
      </section>

      <section className="stack">
        <h2>{t('Your data')}</h2>
        <p>{t('Book text and files are stored in R2, and account data in D1. Workers AI may process short excerpts. Vocabulary lookup may send the selected word or phrase to a public dictionary or translation service.')}</p>
        <div className="row">
          <a className="btn" href="/api/export">
            {t('Download everything as JSON')}
          </a>
          <button className="btn danger" onClick={wipe}>
            {t('Delete my account and data')}
          </button>
        </div>
      </section>
    </div>
  )
}
