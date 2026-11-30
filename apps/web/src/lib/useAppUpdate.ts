import { useEffect, useState } from 'react'

export const BEFORE_APP_RELOAD = 'tmo:before-app-reload'
const CHECK_INTERVAL = 5 * 60 * 1000

export function useAppUpdate() {
  const [availableBuild, setAvailableBuild] = useState<string | null>(null)
  const [dismissedBuild, setDismissedBuild] = useState<string | null>(null)

  useEffect(() => {
    if (!__APP_BUILD_ID__) return
    let pending: AbortController | null = null
    const check = async () => {
      if (pending || document.hidden || !navigator.onLine) return
      const request = new AbortController()
      pending = request
      const timeout = window.setTimeout(() => request.abort(), 10_000)
      try {
        const response = await fetch('/version.json', { cache: 'no-store', signal: request.signal })
        if (!response.ok) return
        const version = await response.json() as { buildId?: unknown } | null
        const id = version?.buildId
        if (!request.signal.aborted && typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id)) {
          setAvailableBuild(id === __APP_BUILD_ID__ ? null : id)
        }
      } catch {
        // An offline or invalid response can be retried at the next check.
      } finally {
        window.clearTimeout(timeout)
        pending = null
      }
    }

    void check()
    const interval = window.setInterval(check, CHECK_INTERVAL)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      pending?.abort()
      window.clearInterval(interval)
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  return {
    updateAvailable: availableBuild !== null && availableBuild !== dismissedBuild,
    dismiss: () => setDismissedBuild(availableBuild),
    refresh: () => {
      window.dispatchEvent(new Event(BEFORE_APP_RELOAD))
      window.location.reload()
    },
  }
}
