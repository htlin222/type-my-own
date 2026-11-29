import { expect, test } from '@playwright/test'

const TEXT = `Chapter One

The kettle was already whistling. She said, “It can wait.”

Rain again.

Chapter Two

Tea, then.`

test('paste a text, type it through, and see it counted', async ({ page }) => {
  const title = `Kettle ${Date.now()}`
  await page.goto('/add')
  await page.getByRole('tab', { name: /Pasted text|貼上文字/ }).click()
  await page.getByLabel(/^Title|標題/).fill(title)
  await page.getByLabel(/^Text|內文/).fill(TEXT)
  await page.getByRole('button', { name: /Add to shelf|加入書架/ }).click()
  await page.getByRole('link', { name: /Start typing|開始打字/ }).click()

  const active = page.getByTestId('active')
  await expect(active).toContainText('The kettle was already whistling.')
  await expect(page.locator('.where-chapter')).toHaveText('Chapter One')

  // A wrong key is marked and blocks the paragraph from completing until fixed.
  await page.keyboard.type('Thx')
  await expect(active.locator('.bad')).toHaveText('e')
  await page.keyboard.press('Backspace')
  // (Typed at a human pace: the server discards sessions faster than 350 wpm.)
  // Straight quotes stand in for the curly ones in the text.
  await page.keyboard.type('e kettle was already whistling. She said, "It can wait."', { delay: 70 })
  await expect(active).toContainText('Rain again.')
  // A habitual space after the full stop is forgiven, then the chapter rolls over.
  await page.keyboard.type(' Rain again.', { delay: 70 })
  await expect(page.locator('.where-chapter')).toHaveText('Chapter Two')
  await page.keyboard.type('Tea, then.', { delay: 70 })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/You typed the whole book|你打完整本書了/)

  await page.goto('/')
  await expect(page.locator('.book', { hasText: title })).toContainText(/Finished|已完成/)

  await expect
    .poll(async () => (await (await page.request.get('/api/stats')).json()).totals.chars, { timeout: 10_000 })
    .toBeGreaterThanOrEqual(79)
  const stats = await (await page.request.get('/api/stats')).json()
  expect(stats.totals.errors).toBeGreaterThanOrEqual(1)
})

test('the API keeps each person’s books private until shared', async ({ request }) => {
  const form = {
    meta: JSON.stringify({ title: `Private ${Date.now()}`, source: 'paste' }),
    content: JSON.stringify({ chapters: [{ title: 'Only', paragraphs: ['Mine alone.'] }] }),
  }
  const created = await request.post('/api/books', { multipart: form })
  expect(created.status()).toBe(201)
  const book = await created.json()
  expect((await request.get(`/api/books/${book.id}/content`)).headers()['cache-control']).toContain('no-store')

  const stranger = { 'x-dev-user': 'stranger@localhost' }
  expect((await request.get(`/api/books/${book.id}`, { headers: stranger })).status()).toBe(404)
  expect((await request.get(`/api/books/${book.id}/content`, { headers: stranger })).status()).toBe(404)
  expect((await request.delete(`/api/books/${book.id}`, { headers: stranger })).status()).toBe(404)

  await request.patch(`/api/books/${book.id}`, { data: { shared: true } })
  expect((await request.get(`/api/books/${book.id}/content`, { headers: stranger })).status()).toBe(200)
  expect((await request.patch(`/api/books/${book.id}`, { headers: stranger, data: { title: 'Hijacked' } })).status()).toBe(403)

  // Replaying a session from the offline queue must not double-count XP.
  const session = { id: crypto.randomUUID(), bookId: book.id, startedAt: Date.now(), durationMs: 60000, chars: 300, keystrokes: 310, errors: 10, day: '2026-01-02', ngrams: { th: [9, 1, 900] } }
  const first = await (await request.post('/api/sessions', { headers: stranger, data: { sessions: [session] } })).json()
  const again = await (await request.post('/api/sessions', { headers: stranger, data: { sessions: [session] } })).json()
  expect(again.xp).toBe(first.xp)

  const dump = await (await request.get('/api/export')).json()
  expect(dump.books.some((b: { id: string }) => b.id === book.id)).toBe(true)
  expect((await request.delete(`/api/books/${book.id}`)).status()).toBe(200)
})
