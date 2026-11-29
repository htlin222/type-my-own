import { expect, test } from '@playwright/test'

async function addBook(page: import('@playwright/test').Page, title: string, text: string) {
  await page.goto('/add')
  await page.getByRole('tab', { name: /Pasted text|貼上文字/ }).click()
  await page.getByLabel(/^Title|標題/).fill(title)
  await page.getByLabel(/^Text|內文/).fill(text)
  await page.getByRole('button', { name: /Add to shelf|加入書架/ }).click()
  await page.getByRole('link', { name: /Start typing|開始打字/ }).click()
  await page.getByTestId('active').waitFor()
  return page.url().split('/').pop()!
}

test('Chinese is typed through an input method: preview while composing, judged on commit', async ({ page, context }) => {
  await addBook(page, `晨間 ${Date.now()}`, '水壺已經在響了。\n她沒有理會。')
  const ime = await context.newCDPSession(page)
  await page.locator('textarea.capture').focus()
  await ime.send('Input.imeSetComposition', { text: 'ㄕㄨㄟ', selectionStart: 3, selectionEnd: 3 })
  await expect(page.locator('.composing')).toHaveText('ㄕㄨㄟ')
  await expect(page.locator('.page .ok')).toHaveCount(0)
  await ime.send('Input.insertText', { text: '水壺' })
  await expect(page.locator('.composing')).toHaveCount(0)
  await expect(page.locator('.page .ok')).toHaveText('水壺')
  // A half-width full stop is accepted for 。 and the paragraph completes.
  await ime.send('Input.insertText', { text: '已經在響了.' })
  await expect(page.getByTestId('active')).toContainText('她沒有理會。')
})

test('typing offline is kept and reaches the server after reconnecting', async ({ page, context }) => {
  const id = await addBook(page, `Offline ${Date.now()}`, 'The lamp burned all night.\n\nNobody tended it.')
  await context.setOffline(true)
  await page.keyboard.type('The lamp burned all night.', { delay: 70 })
  await expect(page.getByTestId('active')).toContainText('Nobody tended it.')
  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(async () => (await (await context.request.get(`/api/books/${id}`)).json()).progress?.paragraph, { timeout: 10_000 }).toBe(1)
})

test('someone typing shows up live on the People page', async ({ page, browser }) => {
  const id = await addBook(page, `Live ${Date.now()}`, 'A line to share with the room.')
  await page.request.patch(`/api/books/${id}`, { data: { shared: true } })
  await page.goto('/people')
  const other = await browser.newContext({ extraHTTPHeaders: { 'x-dev-user': 'mei@localhost' }, baseURL: 'http://127.0.0.1:5173' })
  const theirs = await other.newPage()
  await theirs.goto(`/read/${id}`)
  await theirs.getByTestId('active').waitFor()
  await theirs.keyboard.type('A li', { delay: 70 })
  await expect(page.locator('.people li', { hasText: 'mei' })).toContainText(/Typing now|正在打/, { timeout: 8_000 })
  await other.close()
})
