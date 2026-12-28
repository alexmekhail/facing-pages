import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createContainer, type Container } from '../../src/container.js'
import type { Config } from '../../src/config.js'
import { SAMPLE_UPLOAD } from '../../src/demo/samples.js'
import { fixture, freshSchema, multipartBody, seedUsers, testConfig, truncateAll } from '../helpers.js'

/** Hosted demo mode against REAL PostgreSQL, including originals stored in the database. */
describe('Demo sessions and hosted mode (component)', () => {
  let c: Container
  const start = async (overrides: Partial<Config> = {}) => {
    c = await createContainer(testConfig({ hosted: true, ...overrides }))
  }
  beforeAll(async () => (await freshSchema()).close())
  beforeEach(async () => {
    await start()
    await truncateAll(c.db)
  })
  afterEach(() => c.app.close())

  const session = async () => {
    const res = await c.app.inject({ method: 'POST', url: '/api/v1/demo/sessions' })
    return { status: res.statusCode, body: res.json(), headers: { authorization: `Bearer ${res.json().token}` } }
  }
  const list = async (headers: Record<string, string>) => (await c.app.inject({ method: 'GET', url: '/api/v1/books', headers })).json().books
  const upload = (headers: Record<string, string>, data: Buffer = fixture('merchant.txt')) => {
    const body = multipartBody({}, { name: 'x.txt', data })
    return c.app.inject({ method: 'POST', url: '/api/v1/books', headers: { ...headers, ...body.headers }, payload: body.payload })
  }

  it('gives a new visitor two ready books, one partly reviewed', async () => {
    const s = await session()
    expect(s.status).toBe(201)
    const books = await list(s.headers)
    expect(books.map((b: { title: string }) => b.title)).toEqual(['The Merchant and His Sons', 'Letters from Abroad'])
    expect(books[0]).toMatchObject({ pipeline_status: 'ready', paragraph_count: 8, done_count: 2, is_owner: true })
    const book = (await c.app.inject({ method: 'GET', url: `/api/v1/books/${books[0].id}`, headers: s.headers })).json()
    expect(book.paragraphs[0].my_edit).toMatchObject({ is_done: true, text_en: 'Long ago, there was a merchant who traveled between cities.' })
    expect(book.paragraphs[2].my_edit).toBeNull()
  })

  it('keeps visitors apart: no reading, editing or deleting another visitor’s book', async () => {
    const [a, b] = [await session(), await session()]
    const id = (await list(a.headers))[0].id
    const p = (await c.app.inject({ method: 'GET', url: `/api/v1/books/${id}`, headers: a.headers })).json().paragraphs[2].id
    const attempts = [
      { method: 'GET' as const, url: `/api/v1/books/${id}` },
      { method: 'DELETE' as const, url: `/api/v1/books/${id}` },
      { method: 'PATCH' as const, url: `/api/v1/books/${id}/paragraphs/${p}/edits/me`, payload: { base_version: 0, text_en: 'x' } },
    ]
    for (const req of attempts) expect((await c.app.inject({ ...req, headers: b.headers })).statusCode).toBe(404)
    expect(await list(a.headers)).toHaveLength(2)
  })

  it('answers an upload only once its drafts are finished, and stores the original in the database', async () => {
    const s = await session()
    const res = await upload(s.headers, Buffer.from(SAMPLE_UPLOAD.map(([ar]) => ar).join('\n\n')))
    expect(res.statusCode).toBe(201)
    const book = (await c.app.inject({ method: 'GET', url: `/api/v1/books/${res.json().id}`, headers: s.headers })).json()
    expect(book.pipeline_status).toBe('ready') // no drain() here: the response already waited
    expect(book.paragraphs.map((x: { machine_en: string }) => x.machine_en)).toEqual(SAMPLE_UPLOAD.map(([, en]) => en))
    expect((await c.db.query('SELECT count(*)::int AS n FROM source_file')).rows[0]!.n).toBe(1)
    await c.app.inject({ method: 'DELETE', url: `/api/v1/books/${book.id}`, headers: s.headers })
    expect((await c.db.query('SELECT count(*)::int AS n FROM source_file')).rows[0]!.n).toBe(0)
  })

  it('does not accept dev tokens, unknown tokens or expired sessions', async () => {
    await seedUsers(c.db)
    const s = await session()
    for (const t of ['dev-alex', 'demo_nope', '']) {
      expect((await c.app.inject({ method: 'GET', url: '/api/v1/books', headers: { authorization: `Bearer ${t}` } })).statusCode).toBe(401)
    }
    await c.db.query(`UPDATE demo_session SET expires_at = now() - interval '1 minute'`)
    expect((await c.app.inject({ method: 'GET', url: '/api/v1/books', headers: s.headers })).statusCode).toBe(401)
  })

  it('stores only a hash of the token', async () => {
    const s = await session()
    const row = (await c.db.query('SELECT token_hash FROM demo_session')).rows[0]!
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(row.token_hash).not.toContain(s.body.token)
  })

  it('removes expired accounts and their files when the next visitor arrives, and nothing else', async () => {
    const old = await session()
    await upload(old.headers)
    await c.db.query(`UPDATE demo_session SET expires_at = now() - interval '1 minute'`)
    const real = await seedUsers(c.db)
    const fresh = await session()
    expect(await list(fresh.headers)).toHaveLength(2)
    expect((await c.db.query('SELECT count(*)::int AS n FROM book')).rows[0]!.n).toBe(2)
    expect((await c.db.query('SELECT count(*)::int AS n FROM source_file')).rows[0]!.n).toBe(0)
    expect((await c.db.query('SELECT count(*)::int AS n FROM app_user WHERE id = $1', [real.alex])).rows[0]!.n).toBe(1)
  })

  it('limits sessions per day, books per visitor and paragraphs per day, even for parallel requests', async () => {
    await c.app.close()
    await start({ demo: { sessionHours: 1, sessionsPerDay: 3, paragraphsPerDay: 7, booksPerSession: 4, pdfPagesPerDay: 100 } })
    const results = await Promise.all(Array.from({ length: 6 }, session))
    expect(results.filter((r) => r.status === 201)).toHaveLength(3)
    expect(results.find((r) => r.status !== 201)).toMatchObject({ status: 429, body: { error: { code: 'demo_busy' } } })

    const h = results.find((r) => r.status === 201)!.headers
    expect((await upload(h)).statusCode).toBe(201) // 5 of 7 paragraphs
    expect((await upload(h)).json().error.code).toBe('demo_busy')
    expect((await upload(h, Buffer.from('نص'))).statusCode).toBe(201) // 6 of 7, fourth book
    expect((await upload(h, Buffer.from('نص'))).json().error.code).toBe('demo_book_limit')
  })

  it('leaves a book alone at startup if another instance may still be translating it', async () => {
    const s = await session()
    const id = (await list(s.headers))[0].id
    await c.db.query(`UPDATE book SET pipeline_status = 'translating', updated_at = now() WHERE id = $1`, [id])
    expect(await c.books.resumeInterrupted(180)).toBe(0)
    await c.db.query(`UPDATE book SET updated_at = now() - interval '10 minutes' WHERE id = $1`, [id])
    expect(await c.books.resumeInterrupted(180)).toBe(1)
  })
})
