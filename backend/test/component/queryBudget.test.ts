import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import type { Db } from '../../src/storage/db.js'
import { PgReviewStore } from '../../src/storage/reviewStore.js'
import { freshSchema, seedUsers, truncateAll } from '../helpers.js'

/**
 * Reads must not issue more SQL statements as a book or a list grows (Week 9 incident,
 * docs/incidents/week-09-query-count.md). Counts statements, not time, so it is not flaky.
 */
describe('Query budget (component, real PostgreSQL)', () => {
  let db: Db
  let store: PgReviewStore
  let userId: string
  let statements = 0

  beforeAll(async () => {
    db = await freshSchema()
    store = new PgReviewStore({
      ...db,
      query: (text, values) => {
        statements++
        return db.query(text, values)
      },
    })
  })
  afterAll(() => db.close())
  beforeEach(async () => {
    await truncateAll(db)
    userId = (await seedUsers(db)).alex
  })

  const addBook = async (paragraphs: number) => {
    const id = randomUUID()
    await store.createBook({ id, ownerId: userId, title: 'T', fileKey: 'k', fileType: 'txt', paragraphs: Array(paragraphs).fill('نص') })
    return id
  }
  const count = async (fn: () => Promise<unknown>) => {
    statements = 0
    await fn()
    return statements
  }

  it('reading a book issues the same number of statements for 3 and 60 paragraphs', async () => {
    const small = await addBook(3)
    const large = await addBook(60)
    const forSmall = await count(() => store.getBook(small, userId))
    expect(forSmall).toBeGreaterThan(0) // the counter really sees the reads
    expect(await count(() => store.getBook(large, userId))).toBe(forSmall)
  })

  it('listing books issues the same number of statements for 1 and 10 books', async () => {
    await addBook(2)
    const forOne = await count(() => store.listBooks(userId))
    expect(forOne).toBeGreaterThan(0)
    for (let i = 0; i < 9; i++) await addBook(2)
    expect(await count(() => store.listBooks(userId))).toBe(forOne)
  })
})
