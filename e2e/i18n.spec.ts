import { expect, test } from '@playwright/test'

test.use({ locale: 'en-US', extraHTTPHeaders: { 'x-dev-user': 'i18n@localhost' } })

test('a language change updates the interface and follows the account to a new context', async ({ page, browser }) => {
  await page.goto('/settings')
  const language = page.getByRole('combobox', { name: /Interface language|介面語言/ })
  await expect(language).toHaveValue('en')
  await language.selectOption('zh-TW')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW')
  await expect(page.getByRole('heading', { name: '設定' })).toBeVisible()
  await expect(page.getByRole('link', { name: '書架', exact: true })).toBeVisible()
  await expect.poll(async () => (await (await page.request.get('/api/me')).json()).settings.locale).toBe('zh-TW')

  const other = await browser.newContext({ locale: 'en-US', extraHTTPHeaders: { 'x-dev-user': 'i18n@localhost' }, baseURL: 'http://127.0.0.1:5173' })
  try {
    const shelf = await other.newPage()
    await shelf.goto('/')
    await expect(shelf.getByRole('heading', { name: '你的書架' })).toBeVisible()
    await expect(shelf.locator('html')).toHaveAttribute('lang', 'zh-TW')
  } finally {
    await other.close()
    await language.selectOption('en')
    await expect.poll(async () => (await (await page.request.get('/api/me')).json()).settings.locale).toBe('en')
  }
})
