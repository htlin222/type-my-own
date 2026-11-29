import { useEffect } from 'react'
import { Link, Route, Switch, useLocation } from 'wouter'
import { useT } from './lib/i18n'
import { useMe } from './lib/me'
import { flushOutbox } from './lib/offline'
import { isLocale, pickSettings, useSettings } from './lib/settings'
import { applyTheme, resolveTheme } from './lib/themes'
import { Add } from './pages/Add'
import { People } from './pages/People'
import { Reader } from './pages/Reader'
import { SettingsPage } from './pages/Settings'
import { Shelf } from './pages/Shelf'
import { StatsPage } from './pages/Stats'
import { Words } from './pages/Words'

const NAV = [
  ['/', 'Shelf'],
  ['/add', 'Add a book'],
  ['/words', 'Words'],
  ['/stats', 'Progress'],
  ['/people', 'People'],
  ['/settings', 'Settings'],
] as const

export function App() {
  const s = useSettings()
  const { me, signedOut, load, patch } = useMe()
  const [path] = useLocation()
  const t = useT()

  useEffect(() => {
    void load().then(() => flushOutbox())
  }, [load])

  useEffect(() => {
    applyTheme(resolveTheme(s.theme, s.customTheme))
  }, [s.theme, s.customTheme])

  useEffect(() => {
    document.documentElement.lang = s.locale
  }, [s.locale])

  // Settings follow you between devices: whichever copy was changed last wins.
  useEffect(() => {
    if (!me) return
    const remote = Number(me.settings.touched ?? 0)
    if (remote > s.touched) useSettings.setState({
      ...me.settings,
      locale: isLocale(me.settings.locale) ? me.settings.locale : s.locale,
    })
    else if (s.touched > remote) {
      const timer = setTimeout(() => patch({ settings: { ...pickSettings(s), touched: s.touched } }).catch(() => {}), 1200)
      return () => clearTimeout(timer)
    }
  }, [me?.id, me?.settings.touched, s.touched]) // eslint-disable-line react-hooks/exhaustive-deps

  if (signedOut) {
    return (
      <main className="gate">
        <h1>{t('Sign in to open your shelf')}</h1>
        <p>{t('This library is private. Sign in with an email address on its guest list.')}</p>
        <a className="btn primary" href="/">
          {t('Sign in')}
        </a>
      </main>
    )
  }

  if (path.startsWith('/read/')) return <Route path="/read/:id">{(p) => <Reader key={p.id} id={p.id} />}</Route>

  return (
    <div className="shell">
      <nav className="rail" aria-label={t('Main')}>
        <Link href="/" className="wordmark">
          Type My Own
        </Link>
        <ul>
          {NAV.map(([href, label]) => (
            <li key={href}>
              <Link href={href} aria-current={path === href ? 'page' : undefined}>
                {t(label)}
              </Link>
            </li>
          ))}
        </ul>
        {me && <p className="rail-me">{me.name}</p>}
      </nav>
      <main className="main">
        <Switch>
          <Route path="/" component={Shelf} />
          <Route path="/add" component={Add} />
          <Route path="/words" component={Words} />
          <Route path="/stats" component={StatsPage} />
          <Route path="/people" component={People} />
          <Route path="/settings" component={SettingsPage} />
          <Route>
            <h1>{t('Nothing at this address')}</h1>
            <Link href="/">{t('Back to your shelf')}</Link>
          </Route>
        </Switch>
      </main>
    </div>
  )
}
