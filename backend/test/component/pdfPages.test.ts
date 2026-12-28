import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createContainer, type Container } from '../../src/container.js'
import type { Config } from '../../src/config.js'
import { PageTranscriberError, type PageText, type PageTranscriber, type TranscriptionFailure } from '../../src/providers/pageTranscriber.js'
import { freshSchema, multipartBody, pdf, testConfig, truncateAll } from '../helpers.js'

/** The PDF page route in hosted mode against REAL PostgreSQL. Claude is a stub: no test here can cost money. */
class StubTranscriber implements PageTranscriber {
  readonly name = 'stub'
  calls = 0
  page: Partial<PageText> = {}
  failNext: TranscriptionFailure | null = null
  async transcribe(): Promise<PageText> {
    this.calls++
    const reason = this.failNext
    this.failNext = null
    if (reason) throw new PageTranscriberError(reason, reason)
    return { paragraphs: ['نص الصفحة.'], footnotes: [], startsMidParagraph: false, endsMidParagraph: false, ...this.page }
  }
}

describe('Reading PDF pages (component)', () => {
  let c: Container
  let stub: StubTranscriber
  let headers: Record<string, string>
  const start = async (overrides: Partial<Config> = {}, withStub = true) => {
    stub = new StubTranscriber()
    c = await createContainer(testConfig({ hosted: true, ...overrides }), { onBackgroundError: () => undefined, ...(withStub ? { transcriber: stub } : {}) })
    await truncateAll(c.db)
    headers = { authorization: `Bearer ${(await c.app.inject({ method: 'POST', url: '/api/v1/demo/sessions' })).json().token}` }
  }
  const restart = async (...args: Parameters<typeof start>) => {
    await c.app.close()
    await start(...args)
  }
  beforeAll(async () => (await freshSchema()).close())
  beforeEach(() => start())
  afterEach(() => c.app.close())

  const send = async (payload: Buffer, more: Record<string, string> = {}) => {
    const res = await c.app.inject({ method: 'POST', url: '/api/v1/pdf-pages', headers: { ...headers, 'content-type': 'application/pdf', ...more }, payload })
    return { status: res.statusCode, body: res.json(), code: res.json().error?.code }
  }
  const used = async () => (await c.db.query<{ pdf_pages: number }>('SELECT pdf_pages FROM demo_usage')).rows[0]!.pdf_pages

  it('returns the text of one page, one entry per paragraph, and stores nothing', async () => {
    stub.page = { paragraphs: [' أول\nسطر ', 'ثانٍ\n\nثالث', ''], footnotes: ['(١) حاشية'], endsMidParagraph: true }
    expect(await send(await pdf())).toMatchObject({
      status: 200,
      body: { paragraphs: ['أول سطر', 'ثانٍ', 'ثالث'], footnotes: ['(١) حاشية'], starts_mid_paragraph: false, ends_mid_paragraph: true },
    })
    const { rows } = await c.db.query('SELECT (SELECT count(*)::int FROM source_file) AS files, (SELECT count(*)::int FROM book WHERE source_file_key <> \'sample\') AS books')
    expect(rows[0]).toEqual({ files: 0, books: 0 })
  })

  it.each([
    ['blank', []],
    ['not in Arabic', ['English only.']],
    ['entirely unreadable', ['[غير واضح] [غير واضح]']],
  ])('returns no text for a page that is %s', async (_name, paragraphs) => {
    stub.page = { paragraphs, endsMidParagraph: true }
    expect(await send(await pdf())).toMatchObject({ status: 200, body: { paragraphs: [], footnotes: [], ends_mid_paragraph: false } })
  })

  it('refuses bad files before counting or paying for them', async () => {
    const cases: [Buffer, number, string][] = [
      [Buffer.from('hello'), 415, 'not_a_pdf'],
      [Buffer.from('%PDF-1.7\nnonsense'), 422, 'pdf_damaged'],
      [await pdf(1, 'secret'), 422, 'pdf_password'],
      [await pdf(2), 422, 'too_many_pages'],
      [Buffer.alloc(200_001, 0x20), 413, 'page_too_large'],
    ]
    for (const [file, status, code] of cases) expect(await send(file)).toMatchObject({ status, code })
    expect(await send(await pdf(), { 'content-type': 'application/json' })).toMatchObject({ status: 400 })
    expect(stub.calls).toBe(0)
    expect(await used()).toBe(0)
  })

  it('has its own size limit: a page may be larger than a .txt upload, which keeps its limit', async () => {
    const page = Buffer.concat([await pdf(), Buffer.alloc(100_000, 0x20)])
    expect((await send(page)).status).toBe(200)
    const body = multipartBody({}, { name: 'x.txt', data: page })
    const res = await c.app.inject({ method: 'POST', url: '/api/v1/books', headers: { ...headers, ...body.headers }, payload: body.payload })
    expect([res.statusCode, res.json().error.code]).toEqual([413, 'file_too_large'])
  })

  it('needs a session', async () => {
    expect((await send(await pdf(), { authorization: 'Bearer demo_nope' })).status).toBe(401)
    expect(stub.calls).toBe(0)
  })

  it.each([
    ['busy', 503, 'engine_busy'],
    ['slow', 504, 'engine_slow'],
    ['incomplete', 502, 'page_incomplete'],
    ['refused', 502, 'page_refused'],
    ['failed', 502, 'engine_failed'],
  ] as const)('reports a %s engine with no text, and the same page can be sent again', async (reason, status, code) => {
    stub.failNext = reason
    const failed = await send(await pdf())
    expect(failed).toMatchObject({ status, code })
    expect(failed.body).not.toHaveProperty('paragraphs')
    expect((await send(await pdf())).status).toBe(200)
    expect(await used()).toBe(2) // a failed read may have cost money, so it counts
  })

  it('stops at the daily limit across all visitors, even for parallel requests, before any paid call', async () => {
    await restart({ demo: { sessionHours: 1, sessionsPerDay: 10, paragraphsPerDay: 10, booksPerSession: 4, pdfPagesPerDay: 3 } })
    const page = await pdf()
    const other = (await c.app.inject({ method: 'POST', url: '/api/v1/demo/sessions' })).json().token as string
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => send(page, i % 2 ? { authorization: `Bearer ${other}` } : {})))
    expect(results.filter((r) => r.status === 200)).toHaveLength(3)
    expect(results.filter((r) => r.code === 'pdf_daily_limit' && r.status === 429)).toHaveLength(5)
    expect(stub.calls).toBe(3)
  })

  it('tells the app its limits, and that PDFs are off without an API key', async () => {
    const info = async () => (await c.app.inject({ method: 'GET', url: '/api/v1/demo' })).json()
    expect((await info()).pdf).toEqual({ max_pages: 10, max_page_bytes: 200_000 })
    const demo = { sessionHours: 1, sessionsPerDay: 10, paragraphsPerDay: 10, booksPerSession: 4 }
    await restart({ demo: { ...demo, pdfPagesPerDay: 5 } }) // never offers more than a day's pages at a time
    expect((await info()).pdf.max_pages).toBe(5)
    await restart({ demo: { ...demo, pdfPagesPerDay: 0 } })
    expect((await info()).pdf).toBeNull()
    await restart({}, false)
    expect((await info()).pdf).toBeNull()
    expect(await send(await pdf())).toMatchObject({ status: 503, code: 'pdf_unavailable' })
  })
})
