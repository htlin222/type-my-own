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

test('a word is looked up in the book, saved, and comes back as a typed review', async ({ page }) => {
  await addBook(page, `Lights ${Date.now()}`, 'The lamp burned.\n\nHarbour lights guided the quiet boats home. Nobody watched.')
  // Double-click the first word of the paragraph that is not being typed.
  await page.locator('.todo [data-p]').first().dblclick({ position: { x: 14, y: 14 } })
  await page.getByRole('button', { name: /^Look up|^查詢/ }).click()
  const card = page.locator('.word-card')
  await expect(card.locator('strong')).toHaveText('Harbour')
  await expect(card).toContainText('Harbour lights guided the quiet boats home.')
  await card.locator('textarea').fill('a sheltered place for boats')
  await card.getByRole('button', { name: /Save word|儲存單字/ }).click()
  await expect(card).toBeHidden()
  // Typing carries on where it was.
  await page.keyboard.type('The', { delay: 70 })
  await expect(page.locator('.page .ok')).toHaveText('The')

  await page.goto('/words')
  const review = page.locator('.review')
  await expect(review.locator('.review-meaning')).toHaveText('a sheltered place for boats')
  await expect(review.locator('.review-sentence')).toContainText('H______ lights guided the quiet boats home.')
  const input = review.getByRole('textbox')
  await input.fill('harbor')
  await input.press('Enter')
  await expect(review.locator('.review-answer')).toContainText('Harbour')
  await input.fill('harbour')
  await input.press('Enter')
  await expect(page.locator('.review-clear')).toBeVisible()
  // A missed word is due again within minutes, not days.
  await expect(page.locator('table.words tr', { hasText: 'harbour' })).toContainText(/min/)

  const stats = await (await page.request.get('/api/stats')).json()
  expect(stats.words.total).toBeGreaterThanOrEqual(1)
})

test('a drill is built from the book out of the weakest letter pairs', async ({ page }) => {
  const title = `Quay ${Date.now()}`
  const id = await addBook(
    page,
    title,
    [
      'Morning came slowly over the water and nothing moved at all.',
      'The quay was quiet and the queue for the ferry was quite short.',
      'A quick question about the quarry required a quiet, unhurried answer.',
      'Quentin quoted the price of quinces without quite believing it himself.',
    ].join('\n\n'),
  )
  // Seed the measurements: "qu" is typed often, slowly and badly.
  await page.request.post('/api/sessions', {
    data: { sessions: [{ id: crypto.randomUUID(), bookId: id, startedAt: Date.now() - 120000, durationMs: 60000, chars: 300, keystrokes: 320, errors: 20, day: new Date().toISOString().slice(0, 10), ngrams: { qu: [40, 12, 30000] } }] },
  })
  await page.request.put(`/api/books/${id}/progress`, { data: { chapter: 0, paragraph: 0, positionChars: 0, updatedAt: Date.now() + 1000, finishedAt: null } })

  await page.goto('/stats')
  await page.getByRole('button', { name: /Drill these|用我書裡的句子/ }).click()
  await expect(page).toHaveURL(/\/read\/drill$/)
  await expect(page.locator('.where-chapter')).toContainText(title)
  const sentence = (await page.getByTestId('active').textContent())!.replace(/⁠/g, '').replace(/^\d+/, '')
  expect(sentence.toLowerCase().split('qu').length - 1).toBeGreaterThanOrEqual(3)
  expect(sentence).not.toContain('Morning came slowly')

  // What is typed in a drill is credited to the book it came from, and feeds the same measurements.
  const before = (await (await page.request.get('/api/stats')).json()).books.find((b: { bookId: string }) => b.bookId === id).chars
  await page.keyboard.type(sentence, { delay: 70 })
  await page.goto('/stats')
  await expect.poll(async () => (await (await page.request.get('/api/stats')).json()).books.find((b: { bookId: string }) => b.bookId === id).chars, { timeout: 10_000 }).toBeGreaterThan(before)
  // The drill left the book's own position alone.
  expect((await (await page.request.get(`/api/books/${id}`)).json()).progress.paragraph).toBe(0)
})
