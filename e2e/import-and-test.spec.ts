import { expect, test } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'

const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body>${body}</body></html>`

function epub(title: string) {
  return Buffer.from(
    zipSync({
      mimetype: strToU8('application/epub+zip'),
      'META-INF/container.xml': strToU8('<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
      'content.opf': strToU8(
        `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${title}</dc:title><dc:creator>E. Tester</dc:creator></metadata><manifest><item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>`,
      ),
      'c1.xhtml': strToU8(xhtml('<h1>Low Tide</h1><p>Gulls &amp; salt.</p><h3>Rock pools</h3><script>document.title = "pwned"</script><p>Second line.</p>')),
    }),
  )
}

const PASSAGE =
  'Tidal pools form where the sea retreats from uneven rock. Each pool holds a small community that must survive hours of exposure before the water returns. Temperatures inside can rise quickly on a sunny afternoon, and the salt becomes more concentrated as moisture evaporates. Animals such as limpets clamp tightly against the stone to keep from drying out, while small fish hide beneath loose weed. When the tide comes back, it brings food and cooler water, and the residents resume feeding almost at once.'

test('an EPUB is parsed in a Web Worker, uploaded, and opens ready to type', async ({ page }) => {
  const title = `Shoreline ${Date.now()}`
  const original = epub(title)
  await page.goto('/add')
  await page.locator('input[type=file]').setInputFiles({ name: 'shoreline.epub', mimeType: 'application/epub+zip', buffer: original })
  await page.getByRole('link', { name: /Start typing|開始打字/ }).click()
  await expect(page.locator('.where-book')).toHaveText(title)
  await expect(page.locator('.where-chapter')).toHaveText('Low Tide')
  await expect(page.locator('h1.chapter-title')).toHaveText('Low Tide')
  await expect(page.locator('h3.typing-heading')).toContainText('Rock pools')
  await expect(page.getByTestId('active')).toContainText('Gulls & salt.')
  await page.keyboard.type('Gulls & salt.')
  await expect(page.locator('h3.active')).toContainText('Rock pools')
  await expect(page.locator('.page')).not.toContainText('pwned')
  expect(await page.title()).not.toBe('pwned')
  const id = page.url().split('/').pop()!
  const retained = await page.request.get(`/api/books/${id}/original`)
  expect(retained.status()).toBe(200)
  expect(await retained.body()).toEqual(original)
  const content = await (await page.request.get(`/api/books/${id}/content`)).json()
  expect(content.chapters[0]).toMatchObject({ titleLevel: 1, headings: { 1: 3 } })
})

test('a file that is not a book is refused with a reason', async ({ page }) => {
  await page.goto('/add')
  await page.locator('input[type=file]').setInputFiles({ name: 'broken.epub', mimeType: 'application/epub+zip', buffer: Buffer.from('not a zip at all') })
  await expect(page.locator('.jobs .err')).toContainText(/not a valid EPUB/)
})

test('a batch shows the waiting file and reports results for each file', async ({ page }) => {
  let releaseUpload!: () => void
  const uploadGate = new Promise<void>((resolve) => { releaseUpload = resolve })
  await page.route('**/api/books', async (route) => {
    await uploadGate
    await route.continue()
  }, { times: 1 })
  await page.goto('/add')
  await page.locator('input[type=file]').setInputFiles([
    { name: 'shoreline.epub', mimeType: 'application/epub+zip', buffer: epub(`Batch ${Date.now()}`) },
    { name: 'broken.epub', mimeType: 'application/epub+zip', buffer: Buffer.from('not an EPUB') },
  ])
  try {
    await expect(page.locator('.jobs .saving')).toContainText(/Saving to shelf|正在儲存到書架/)
    await expect(page.locator('.jobs .queued')).toContainText('broken.epub')
  } finally {
    releaseUpload()
  }
  await expect(page.locator('.jobs .done')).toContainText(/Text and original file saved|已儲存文字和原始檔案/)
  await expect(page.locator('.jobs .failed')).toContainText('broken.epub')
})

test('the server refuses text that did not come through the parser', async ({ request }) => {
  const post = (paragraphs: unknown[]) =>
    request.post('/api/books', { multipart: { meta: JSON.stringify({ title: 'Forged', source: 'epub' }), content: JSON.stringify({ chapters: [{ title: 'x', paragraphs }] }) } })
  expect((await post(['line one\nline two'])).status()).toBe(400)
  expect((await post(['x'.repeat(5001)])).status()).toBe(400)
  expect((await post([{ html: '<b>' }])).status()).toBe(400)
  expect((await post([])).status()).toBe(400)
})

test('an incomplete upload is rejected before a book is created', async ({ request }) => {
  const content = JSON.stringify({ chapters: [{ title: 'Test', paragraphs: ['Synthetic text.'] }] })
  const before = await (await request.get('/api/books')).json()
  const incompleteForms: Record<string, string>[] = [{ content }, { content, meta: 'null' }, { meta: '{"title":"Incomplete"}' }]
  for (const multipart of incompleteForms) {
    const response = await request.post('/api/books', { multipart })
    expect(response.status()).toBe(400)
    expect((await response.json()).error).toMatch(/upload was incomplete/i)
  }
  expect(await (await request.get('/api/books')).json()).toEqual(before)
})

test('pasted text remains available to retry after a failed upload', async ({ page }) => {
  const title = `Retry paste ${Date.now()}`
  const text = 'Storage test. 測試文字。'
  await page.route('**/api/books', (route) => route.fulfill({ status: 503, json: { error: 'Temporary upload failure.' } }), { times: 1 })
  await page.goto('/add')
  const file = page.getByRole('tab', { name: /^File$|^檔案$/ })
  const paste = page.getByRole('tab', { name: /Pasted text|貼上文字/ })
  await file.focus()
  await file.press('ArrowRight')
  await expect(paste).toBeFocused()
  await expect(paste).toHaveAttribute('aria-selected', 'true')
  await page.getByLabel(/^Title|標題/).fill(title)
  await page.getByLabel(/^Text|內文/).fill(text)
  await file.click()
  await paste.click()
  await expect(page.getByLabel(/^Text|內文/)).toHaveValue(text)
  const add = page.getByRole('button', { name: /Add to shelf|加入書架/ })
  await add.click()
  await expect(page.locator('.jobs .err')).toHaveText('Temporary upload failure.')
  await expect(page.getByLabel(/^Title|標題/)).toHaveValue(title)
  await expect(page.getByLabel(/^Text|內文/)).toHaveValue(text)
  await add.click()
  await expect(page.getByRole('link', { name: /Start typing|開始打字/ })).toBeVisible()
  await expect(page.getByLabel(/^Text|內文/)).toHaveValue('')
})

test('Gutenberg book links resolve without waiting for the title catalog', async ({ page }) => {
  await page.goto('/add')
  await page.getByRole('tab', { name: /Project Gutenberg|古騰堡計畫/ }).click()
  const search = page.getByRole('searchbox', { name: /Search Project Gutenberg|搜尋古騰堡計畫/ })
  await search.fill('https://www.gutenberg.org/ebooks/11')
  await search.press('Enter')
  await expect(page.locator('.hits li')).toHaveCount(1)
  await expect(page.locator('.hits li')).toContainText("Alice's Adventures in Wonderland")
})

test('opening a shared book adds it to the visitor shelf while it is shared', async ({ request, browser }) => {
  const title = `Shared catalog ${Date.now()}`
  const uploaded = await request.post('/api/books', {
    multipart: { meta: JSON.stringify({ title, source: 'paste' }), content: JSON.stringify({ chapters: [{ title, paragraphs: ['A shared typing paragraph.'] }] }) },
  })
  expect(uploaded.status()).toBe(201)
  const { id } = await uploaded.json()
  const visitor = await browser.newContext({ baseURL: 'http://127.0.0.1:5173', extraHTTPHeaders: { 'x-dev-user': 'shared-shelf-check@localhost' } })
  try {
    expect((await request.patch(`/api/books/${id}`, { data: { shared: true } })).ok()).toBeTruthy()
    const page = await visitor.newPage()
    await page.goto('/add')
    await page.getByRole('tab', { name: /Shared shelf|共享書架/ }).click()
    await page.getByRole('link', { name: new RegExp(title) }).click()
    await expect(page.getByTestId('active')).toContainText('A shared typing paragraph.')
    const onShelf = async () => (await (await visitor.request.get('/api/books')).json()).some((book: { id: string }) => book.id === id)
    await expect.poll(onShelf).toBe(true)
    expect((await request.patch(`/api/books/${id}`, { data: { shared: false } })).ok()).toBeTruthy()
    await expect.poll(onShelf).toBe(false)
  } finally {
    await visitor.close()
    await request.delete(`/api/books/${id}`)
  }
})

test('a word test is cut from the pages being typed and marked', async ({ page }) => {
  await page.goto('/add')
  await page.getByRole('tab', { name: /Pasted text|貼上文字/ }).click()
  await page.getByLabel(/^Title|標題/).fill(`Tide pools ${Date.now()}`)
  await page.getByLabel(/^Text|內文/).fill(PASSAGE)
  await page.getByRole('button', { name: /Add to shelf|加入書架/ }).click()
  await page.getByRole('link', { name: /Start typing|開始打字/ }).click()
  await page.getByRole('button', { name: /Word test|單字測驗/ }).click()

  const dialog = page.getByRole('dialog')
  const gaps = dialog.locator('.gap input')
  await expect(gaps).toHaveCount(10)
  await expect(dialog.locator('.cloze-text')).toContainText('Tidal pools form where the sea retreats from uneven rock.')
  // First gap is "po__" (pool). Filling a gap moves focus to the next one.
  await gaps.nth(0).fill('ol')
  await expect(gaps.nth(1)).toBeFocused()
  await page.keyboard.type('zzz')
  await dialog.getByRole('button', { name: /Check answers|對答案/ }).click()
  await expect(dialog.locator('.cloze-score')).toHaveText('1 / 10')
  await expect(dialog.locator('.gap.wrong ins').first()).toHaveText('all')

  await expect.poll(async () => (await (await page.request.get('/api/stats')).json()).cloze.tests).toBeGreaterThanOrEqual(1)
})
