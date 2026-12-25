/**
 * Measures R4 (read one book) at several book sizes: SQL statements issued and median time.
 * Usage (disposable database; it adds and removes its own books):
 *   DATABASE_URL=... npx tsx scripts/measure-read.ts
 */
import { randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { createDb, type Db } from '../src/storage/db.js'
import { PgReviewStore } from '../src/storage/reviewStore.js'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is required.')
const db = createDb(url)
let queries = 0
const counted: Db = { ...db, query: (text, values) => (queries++, db.query(text, values)) }
const setup = new PgReviewStore(db)
const store = new PgReviewStore(counted)
const user = await setup.upsertUser('measure@example.test', 'Measure')

console.log('paragraphs | queries | median ms | payload KB')
for (const n of [5, 100, 500, 1500]) {
  const id = randomUUID()
  await setup.createBook({ id, ownerId: user, title: `measure ${n}`, fileKey: 'none', fileType: 'txt', paragraphs: Array(n).fill('كان في قديم الزمان تاجر يسافر بين المدن.') })
  await store.getBook(id, user) // warm up
  const times: number[] = []
  let used = 0
  let bytes = 0
  for (let i = 0; i < 9; i++) {
    queries = 0
    const t = performance.now()
    const book = await store.getBook(id, user)
    times.push(performance.now() - t)
    used = queries
    bytes = JSON.stringify(book).length
  }
  times.sort((a, b) => a - b)
  console.log(`${String(n).padStart(10)} | ${String(used).padStart(7)} | ${times[4]!.toFixed(1).padStart(9)} | ${(bytes / 1024).toFixed(0)}`)
  await setup.deleteBook(id, user)
}
await db.close()
