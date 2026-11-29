import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { parseEpub } from './epub'

const xhtml = (body: string) =>
  `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title><style>p{}</style></head><body>${body}</body></html>`

function makeEpub(extra: Record<string, string> = {}) {
  return zipSync({
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(
      '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    ),
    'OEBPS/content.opf': strToU8(
      `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Kettle Days</dc:title><dc:creator>A. Tester</dc:creator><dc:language>en</dc:language></metadata>
      <manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="cover" href="text/cover.xhtml" media-type="application/xhtml+xml"/><item id="c1" href="text/c1.xhtml" media-type="application/xhtml+xml"/><item id="c1b" href="text/c1b.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="text/c2.xhtml" media-type="application/xhtml+xml"/></manifest>
      <spine><itemref idref="cover"/><itemref idref="c1"/><itemref idref="c1b"/><itemref idref="c2"/></spine></package>`,
    ),
    'OEBPS/nav.xhtml': strToU8(xhtml('<nav><ol><li><a href="text/c1.xhtml">Morning</a></li><li><a href="text/c2.xhtml#top">Evening</a></li></ol></nav>')),
    'OEBPS/text/cover.xhtml': strToU8(xhtml('<div><img src="cover.jpg" alt=""/></div>')),
    'OEBPS/text/c1.xhtml': strToU8(xhtml('<h1>One</h1><p>The kettle was <em>already</em>\n whistling.</p><div><p>She ignored&#160;it.</p></div>')),
    'OEBPS/text/c1b.xhtml': strToU8(xhtml('<p>Still morning.</p>')),
    'OEBPS/text/c2.xhtml': strToU8(xhtml('<h2>Two</h2><blockquote>Rain<br/>again.</blockquote><ul><li>Tea</li></ul>')),
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, strToU8(v)])),
  })
}

describe('parseEpub', () => {
  it('reads metadata, names chapters from the nav, and extracts leaf blocks in order', () => {
    const book = parseEpub(makeEpub())
    expect(book.title).toBe('Kettle Days')
    expect(book.author).toBe('A. Tester')
    expect(book.language).toBe('en')
    expect(book.content.chapters).toEqual([
      { title: 'Morning', paragraphs: ['The kettle was already whistling.', 'She ignored it.', 'Still morning.'] },
      { title: 'Evening', paragraphs: ['Rain again.', 'Tea'] },
    ])
  })
  it('rejects files that are not EPUBs with a useful message', () => {
    expect(() => parseEpub(new Uint8Array([1, 2, 3]))).toThrow(/not a valid EPUB/)
  })
})
