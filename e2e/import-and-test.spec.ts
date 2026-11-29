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
      'c1.xhtml': strToU8(xhtml('<h1>Low Tide</h1><p>Gulls &amp; salt.</p><script>document.title = "pwned"</script><p>Second line.</p>')),
    }),
  )
}

const PASSAGE =
  'Tidal pools form where the sea retreats from uneven rock. Each pool holds a small community that must survive hours of exposure before the water returns. Temperatures inside can rise quickly on a sunny afternoon, and the salt becomes more concentrated as moisture evaporates. Animals such as limpets clamp tightly against the stone to keep from drying out, while small fish hide beneath loose weed. When the tide comes back, it brings food and cooler water, and the residents resume feeding almost at once.'

test('an EPUB is parsed in a Web Worker, uploaded, and opens ready to type', async ({ page }) => {
  const title = `Shoreline ${Date.now()}`
  await page.goto('/add')
  await page.locator('input[type=file]').setInputFiles({ name: 'shoreline.epub', mimeType: 'application/epub+zip', buffer: epub(title) })
  await page.getByRole('link', { name: /Start typing|開始打字/ }).click()
  await expect(page.locator('.where-book')).toHaveText(title)
  await expect(page.locator('.where-chapter')).toHaveText('Low Tide')
  await expect(page.getByTestId('active')).toContainText('Gulls & salt.')
  await expect(page.locator('.page')).not.toContainText('pwned')
  expect(await page.title()).not.toBe('pwned')
})

test('a file that is not a book is refused with a reason', async ({ page }) => {
  await page.goto('/add')
  await page.locator('input[type=file]').setInputFiles({ name: 'broken.epub', mimeType: 'application/epub+zip', buffer: Buffer.from('not a zip at all') })
  await expect(page.locator('.jobs .err')).toContainText(/not a valid EPUB/)
})

test('the server refuses text that did not come through the parser', async ({ request }) => {
  const post = (paragraphs: unknown[]) =>
    request.post('/api/books', { multipart: { meta: JSON.stringify({ title: 'Forged', source: 'epub' }), content: JSON.stringify({ chapters: [{ title: 'x', paragraphs }] }) } })
  expect((await post(['line one\nline two'])).status()).toBe(400)
  expect((await post(['x'.repeat(5001)])).status()).toBe(400)
  expect((await post([{ html: '<b>' }])).status()).toBe(400)
  expect((await post([])).status()).toBe(400)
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
