import { useT } from '../lib/i18n'
import { useAppUpdate } from '../lib/useAppUpdate'

export function AppUpdatePrompt() {
  const t = useT()
  const { updateAvailable, refresh, dismiss } = useAppUpdate()
  return (
    <div className={updateAvailable ? 'update-prompt' : undefined}>
      <div role="status">{updateAvailable && t('A new version is available.')}</div>
      {updateAvailable && (
        <div className="update-actions">
          <button type="button" className="btn primary small" onClick={refresh}>{t('Refresh page')}</button>
          <button type="button" className="btn small" onClick={dismiss}>{t('Later')}</button>
        </div>
      )}
    </div>
  )
}
