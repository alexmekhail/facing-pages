import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Container } from '../../src/container.js'
import { createContainer } from '../../src/container.js'
import { MemoryBlobStore } from '../../src/blob/blobStore.js'
import { FakeTranslationProvider } from '../../src/providers/translationProvider.js'
import { fixture, freshSchema, multipartBody, seedUsers, testConfig, truncateAll } from '../helpers.js'

/**
 * A server that stops mid-translation must not strand the book (docs/decisions.md D11).
 * Real PostgreSQL. The crash is simulated by writing the state a killed process leaves behind.
 */
describe('Interrupted translation runs are resumed at startup (component)', () => {
  let c: Container
  let provider: FakeTranslationProvider
  const alex = { authorization: 'Bearer dev-alex' }

  beforeAll(async () => {
    await (await freshSchema()).close()
    provider = new FakeTranslationProvider()
    c = await createContainer(testConfig(), { blobs: new MemoryBlobStore(), provider })
  })
  afterAll(() => c.app.close())
  beforeEach(async () => {
    await truncateAll(c.db)
    await seedUsers(c.db)
  })

  async function readyBook(): Promise<string> {
    const body = multipartBody({}, { name: 'merchant.txt', data: fixture('merchant.txt') })
    const res = await c.app.inject({ method: 'POST', url: '/api/v1/books', headers: { ...alex, ...body.headers }, payload: body.payload })
    await c.background.drain()
    return res.json().id
  }
  const read = async (id: string) =>
    (await c.app.inject({ method: 'GET', url: `/api/v1/books/${id}`, headers: alex })).json()

  /** The process died after drafting positions 1–3 of 5. */
  async function killAfterThree(id: string) {
    await c.db.query(`UPDATE paragraph SET translation_status = 'pending', machine_en = NULL WHERE book_id = $1 AND position > 3`, [id])
    await c.db.query(`UPDATE book SET pipeline_status = 'translating' WHERE id = $1`, [id])
  }

  it('finishes a half-translated book, translating only what is missing and keeping saved corrections', async () => {
    const id = await readyBook()
    const p1 = (await read(id)).paragraphs[0]
    await c.app.inject({
      method: 'PATCH', url: `/api/v1/books/${id}/paragraphs/${p1.id}/edits/me`, headers: alex,
      payload: { base_version: 0, text_en: 'My correction.' },
    })
    await killAfterThree(id)
    const callsBefore = provider.calls.length

    expect(await c.books.resumeInterrupted()).toBe(1)
    await c.background.drain()

    const book = await read(id)
    expect(book.pipeline_status).toBe('ready')
    expect(book.paragraphs.every((p: { translation_status: string }) => p.translation_status === 'translated')).toBe(true)
    expect(provider.calls.length - callsBefore).toBe(2)
    expect(book.paragraphs[0].my_edit).toMatchObject({ text_en: 'My correction.', version: 1 })
  })

  it('starts a book that was stored but never claimed', async () => {
    const id = await readyBook()
    await c.db.query(`UPDATE paragraph SET translation_status = 'pending', machine_en = NULL WHERE book_id = $1`, [id])
    await c.db.query(`UPDATE book SET pipeline_status = 'uploaded' WHERE id = $1`, [id])

    expect(await c.books.resumeInterrupted()).toBe(1)
    await c.background.drain()
    expect((await read(id)).pipeline_status).toBe('ready')
  })

  it('leaves ready and failed books alone', async () => {
    await readyBook()
    const failed = await readyBook()
    await c.db.query(`UPDATE paragraph SET translation_status = 'failed', machine_en = NULL WHERE book_id = $1 AND position = 1`, [failed])
    await c.db.query(`UPDATE book SET pipeline_status = 'failed' WHERE id = $1`, [failed])
    const callsBefore = provider.calls.length

    expect(await c.books.resumeInterrupted()).toBe(0)
    await c.background.drain()
    expect(provider.calls.length).toBe(callsBefore)
    expect((await read(failed)).pipeline_status).toBe('failed')
  })
})
