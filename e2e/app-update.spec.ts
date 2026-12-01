import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'block', extraHTTPHeaders: { 'x-dev-user': 'app-update@localhost' } })

test('a new build offers a dismissible refresh and queues the current typing session before reload', async ({ page, request }) => {
  const current: { buildId: string } = await (await request.get('/version.json')).json()
  const firstRelease = { buildId: crypto.randomUUID() }
  const secondRelease = { buildId: crypto.randomUUID() }
  let deployed = current
  await page.route('**/version.json', (route) => route.fulfill({ json: deployed }))

  const response = await request.post('/api/books', { multipart: {
    meta: JSON.stringify({ title: 'Update check', source: 'paste' }),
    content: JSON.stringify({ chapters: [{ title: 'One', paragraphs: ['A book for testing an update.'] }] }),
  } })
  expect(response.status()).toBe(201)
  const { id } = await response.json()
  const stats = async () => (await (await request.get('/api/stats')).json()).totals.sessions
  const before = await stats()
  await page.goto(`/read/${id}`)
  await expect(page.getByTestId('active')).toBeVisible()
  await page.locator('textarea.capture').focus()
  await page.keyboard.type('A')

  const prompt = page.locator('.update-prompt')
  const check = async (version: typeof current) => {
    deployed = version
    const [response] = await Promise.all([
      page.waitForResponse((response) => response.url().endsWith('/version.json') && response.ok()),
      page.evaluate(() => dispatchEvent(new Event('focus'))),
    ])
    await response.finished()
  }
  await expect(prompt).toHaveCount(0)
  await check(firstRelease)
  await expect(prompt).toBeVisible()
  await expect(page.locator('textarea.capture')).toBeFocused()

  await prompt.getByRole('button', { name: /Later|稍後/ }).click()
  await check(firstRelease)
  await expect(prompt).toHaveCount(0)
  await check(secondRelease)
  await expect(prompt).toBeVisible()

  deployed = current
  await Promise.all([
    page.waitForEvent('framenavigated', { predicate: (frame) => frame === page.mainFrame() }),
    prompt.getByRole('button', { name: /Refresh page|重新整理頁面/ }).click(),
  ])
  await expect(page.getByTestId('active')).toBeVisible()
  await expect(prompt).toHaveCount(0)
  await expect.poll(stats).toBe(before + 1)
})
