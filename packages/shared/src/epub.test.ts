import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { blocksOf, EPUB_LIMITS, parseEpub } from './epub'
import { checkContent, normalizeContent, splitLong } from './text'

const xhtml = (body: string) =>
  `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>x</title><style>p{}</style></head><body>${body}</body></html>`

export function makeEpub(chapters: Record<string, string>, extra: Record<string, Uint8Array> = {}, toc: 'nav' | 'ncx' = 'nav') {
  const ids = Object.keys(chapters)
  const tocItem =
    toc === 'nav'
      ? '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>'
      : '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>'
  return zipSync({
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(
      '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    ),
    'OEBPS/content.opf': strToU8(
      `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Kettle &amp; Days</dc:title><dc:creator>A. Tester</dc:creator><dc:language>en</dc:language></metadata>
      <manifest>${tocItem}${ids.map((id) => `<item id="${id}" href="text/${id}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest>
      <spine>${ids.map((id) => `<itemref idref="${id}"/>`).join('')}</spine></package>`,
    ),
    'OEBPS/nav.xhtml': strToU8(xhtml('<nav><ol><li><a href="text/c1.xhtml">Morning</a></li><li><a href="text/c2.xhtml#top">Evening</a></li></ol></nav>')),
    'OEBPS/toc.ncx': strToU8(
      '<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap><navPoint id="a"><navLabel><text>Dawn</text></navLabel><content src="text/c1.xhtml"/></navPoint><navPoint id="b"><navLabel><text>Dusk</text></navLabel><content src="text/c2.xhtml"/></navPoint></navMap></ncx>',
    ),
    ...Object.fromEntries(Object.entries(chapters).map(([id, body]) => [`OEBPS/text/${id}.xhtml`, strToU8(xhtml(body))])),
    ...extra,
  })
}

const BOOK = {
  cover: '<div><img src="cover.jpg" alt=""/></div>',
  c1: '<h1>One</h1><p>The kettle was <em>already</em>\n whistling.</p><div><p>She ignored&#160;it &mdash; mostly.</p></div>',
  c1b: '<p>Still morning.</p>',
  c2: '<h2>Two</h2><blockquote>Rain<br/>again.</blockquote><ul><li>Tea</li></ul>',
}

describe('parseEpub', () => {
  it('reads metadata, names chapters from the nav, and extracts leaf blocks in order', () => {
    const book = parseEpub(makeEpub(BOOK))
    expect(book.title).toBe('Kettle & Days')
    expect(book.author).toBe('A. Tester')
    expect(book.language).toBe('en')
    expect(book.content.chapters).toEqual([
      { title: 'Morning', titleLevel: 1, paragraphs: ['The kettle was already whistling.', 'She ignored it — mostly.', 'Still morning.'] },
      { title: 'Evening', titleLevel: 2, paragraphs: ['Rain again.', 'Tea'] },
    ])
    expect(checkContent(book.content)).toBeNull()
  })
  it('falls back to the EPUB 2 NCX for chapter names', () => {
    expect(parseEpub(makeEpub(BOOK, {}, 'ncx')).content.chapters.map((c) => c.title)).toEqual(['Dawn', 'Dusk'])
  })
  it('preserves nested heading levels in both a chapter and its continuation', () => {
    const { content } = parseEpub(makeEpub({ c1: '<h1>One</h1><h2>First section</h2><p>First line.</p><h3>Detail</h3>', c1b: '<p>More text.</p><h6>Last detail</h6>' }))
    expect(content.chapters).toEqual([
      { title: 'Morning', titleLevel: 1, paragraphs: ['First section', 'First line.', 'Detail', 'More text.', 'Last detail'], headings: { 0: 2, 2: 3, 4: 6 } },
    ])
    expect(checkContent(content)).toBeNull()
  })
  it('keeps only text: scripts, styles, footnotes and hidden content never reach the book', () => {
    const blocks = blocksOf(
      xhtml('<p onclick="x()">Seen<script>alert(1)</script>.</p><style>p{color:red}</style><aside epub:type="footnote"><p>Note</p></aside><p hidden="hidden">Ghost</p><p>&lt;b&gt;literal&lt;/b&gt;</p><p>ruby <ruby>字<rt>zi</rt></ruby></p>'),
    )
    expect(blocks.map((b) => b.text)).toEqual(['Seen.', '<b>literal</b>', 'ruby 字'])
  })
  it('survives markup that is not well-formed', () => {
    expect(blocksOf('<p>One<p>Two <b>bold</p><div>Three').map((b) => b.text)).toEqual(['One', 'Two bold', 'Three'])
  })
  it('rejects files that are not EPUBs with a useful message', () => {
    expect(() => parseEpub(new Uint8Array([1, 2, 3]))).toThrow(/not a valid EPUB/)
  })
  it('refuses a zip bomb before unpacking it', () => {
    const bomb = makeEpub(BOOK, { 'OEBPS/text/big.xhtml': new Uint8Array(EPUB_LIMITS.fileBytes + 1) })
    expect(bomb.length).toBeLessThan(200_000) // tiny on disk, enormous unpacked
    expect(() => parseEpub(bomb)).toThrow(/more text than any book/)
  })
  it('never unpacks images or fonts, whatever their size', () => {
    const book = parseEpub(makeEpub(BOOK, { 'OEBPS/huge.png': new Uint8Array(EPUB_LIMITS.fileBytes * 2) }))
    expect(book.content.chapters).toHaveLength(2)
  })
  it('refuses DRM-protected books', () => {
    const drm = strToU8('<encryption><EncryptedData><CipherData><CipherReference URI="OEBPS/text/c1.xhtml"/></CipherData></EncryptedData></encryption>')
    expect(() => parseEpub(makeEpub(BOOK, { 'META-INF/encryption.xml': drm }))).toThrow(/DRM/)
  })
})

describe('content limits', () => {
  it('splits an overlong paragraph at sentence ends', () => {
    const long = Array.from({ length: 300 }, (_, i) => `Sentence number ${i} ends here.`).join(' ')
    const parts = splitLong(long)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.every((p) => p.length <= 2000 && /\.$/.test(p))).toBe(true)
    expect(parts.join(' ')).toBe(long)
  })
  it('hard-cuts text with no sentence ends, including unspaced scripts', () => {
    expect(splitLong('字'.repeat(4500)).map((p) => p.length)).toEqual([2000, 2000, 500])
  })
  it('normalises whatever a parser produced into something the server accepts', () => {
    const messy = { chapters: [{ title: ' A\u0000 ', paragraphs: ['  ok\u0007 ', '', 'x'.repeat(9000)] }, { title: 'empty', paragraphs: [' '] }] }
    expect(checkContent(messy)).not.toBeNull()
    const clean = normalizeContent(messy)
    expect(clean.chapters).toHaveLength(1)
    expect(clean.chapters[0]!.paragraphs[0]).toBe('ok')
    expect(checkContent(clean)).toBeNull()
  })
  it('names what is wrong with content it rejects', () => {
    expect(checkContent(null)).toMatch(/No readable text/)
    expect(checkContent({ chapters: [{ title: 't', paragraphs: ['a\nb'] }] })).toMatch(/paragraph/)
    expect(checkContent({ chapters: [{ title: 't', paragraphs: ['x'.repeat(5001)] }] })).toMatch(/paragraph/)
    expect(checkContent({ chapters: [{ title: 't', paragraphs: [42] }] })).toMatch(/paragraph/)
    expect(checkContent({ chapters: [{ title: 't', titleLevel: 7, paragraphs: ['text'] }] })).toMatch(/title/)
    expect(checkContent({ chapters: [{ title: 't', headings: { 1: 2 }, paragraphs: ['text'] }] })).toMatch(/heading/)
  })
})
