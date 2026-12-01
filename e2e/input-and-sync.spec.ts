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

test('key sounds start on keydown and IME audio plays once on commit', async ({ page, context }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tmo.settings', JSON.stringify({ state: { keySound: 'soft', keyVolume: 0.5 }, version: 0 }))
    const record = (event: string) => {
      const root = document.documentElement
      if (root) root.dataset.audioTrace = `${root.dataset.audioTrace ?? ''}${event} `
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.context instanceof AudioContext) record('sound')
      return start.apply(this, args)
    }
    addEventListener('keydown', (event) => {
      if (event.key === 'a' && event.target instanceof HTMLTextAreaElement && event.target.matches('.capture')) record('keydown')
    }, true)
    addEventListener('input', (event) => {
      if (event instanceof InputEvent && event.data === 'a' && event.target instanceof HTMLTextAreaElement && event.target.matches('.capture')) record('input')
    }, true)
  })
  await addBook(page, `Audio ${Date.now()}`, 'a水壺。')
  await page.locator('textarea.capture').focus()
  await page.keyboard.press('a')
  await expect(page.locator('html')).toHaveAttribute('data-audio-trace', 'keydown sound input ')

  const ime = await context.newCDPSession(page)
  await ime.send('Input.imeSetComposition', { text: 'ㄕㄨㄟ', selectionStart: 3, selectionEnd: 3 })
  await expect(page.locator('.composing')).toHaveText('ㄕㄨㄟ')
  await expect(page.locator('html')).toHaveAttribute('data-audio-trace', 'keydown sound input ')
  await ime.send('Input.insertText', { text: '水' })
  await expect(page.locator('html')).toHaveAttribute('data-audio-trace', 'keydown sound input sound ')
  await expect(page.locator('.page .ok')).toHaveText('a水')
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

test('the API rejects a session queue for a different account or an oversized batch', async ({ request }) => {
  const mismatched = await request.post('/api/sessions', { headers: { 'x-tmo-account': 'another-account' }, data: { sessions: [] } })
  expect(mismatched.status()).toBe(409)
  const oversized = await request.post('/api/sessions', { data: { sessions: Array(101).fill(null) } })
  expect(oversized.status()).toBe(400)
})

test('the API records typing sessions measured with fractional milliseconds', async ({ request }) => {
  const count = async () => (await (await request.get('/api/stats')).json()).totals.sessions
  const before = await count()
  const response = await request.post('/api/sessions', { data: { sessions: [{
    id: crypto.randomUUID(), bookId: 'session-timing', startedAt: Date.now() - 1000.25,
    durationMs: 1000.25, chars: 5, keystrokes: 5, errors: 0, day: new Date().toISOString().slice(0, 10), ngrams: {},
  }] } })
  expect(response.ok()).toBe(true)
  expect(await count()).toBe(before + 1)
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
