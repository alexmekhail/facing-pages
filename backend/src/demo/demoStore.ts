import type { Db } from '../storage/db.js'
import type { SampleBook } from './samples.js'

/** Demo accounts, sessions, daily limits and cleanup. Book content still goes through PgReviewStore. */
export class PgDemoStore {
  constructor(private readonly db: Db) {}

  /** Adds to today's counter unless that would pass the limit. One statement, so parallel requests can't overshoot. */
  async consume(kind: 'sessions' | 'paragraphs' | 'pdf_pages', amount: number, limit: number): Promise<boolean> {
    if (amount > limit) return false
    const r = await this.db.query(
      `INSERT INTO demo_usage (day, ${kind}) VALUES (current_date, $1)
       ON CONFLICT (day) DO UPDATE SET ${kind} = demo_usage.${kind} + $1 WHERE demo_usage.${kind} + $1 <= $2
       RETURNING day`,
      [amount, limit],
    )
    return r.rowCount === 1
  }

  /** A new private account with its own copy of the sample books, in one transaction. */
  async createSession(tokenHash: string, expiresAt: Date, books: SampleBook[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      const u = await tx.query<{ id: string }>(
        `INSERT INTO app_user (email, display_name, is_demo) VALUES ('demo-' || gen_random_uuid() || '@demo.invalid', 'Demo reviewer', true) RETURNING id`,
      )
      const userId = u.rows[0]!.id
      await tx.query('INSERT INTO demo_session (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [tokenHash, userId, expiresAt])
      for (const [i, book] of books.entries()) {
        const b = await tx.query<{ id: string }>(
          `INSERT INTO book (owner_id, title, source_file_key, source_file_type, pipeline_status, translation_engine, created_at)
           VALUES ($1, $2, 'sample', 'txt', 'ready', 'sample', now() - $3 * interval '1 second') RETURNING id`,
          [userId, book.title, i],
        )
        const bookId = b.rows[0]!.id
        await tx.query(`INSERT INTO book_assignment (book_id, user_id, role) VALUES ($1, $2, 'reviewer')`, [bookId, userId])
        await tx.query(
          `INSERT INTO paragraph (book_id, position, source_ar, machine_en, translation_status)
           SELECT $1, t.ord, t.ar, t.en, 'translated' FROM unnest($2::text[], $3::text[]) WITH ORDINALITY AS t(ar, en, ord)`,
          [bookId, book.paragraphs.map((p) => p.ar), book.paragraphs.map((p) => p.draft)],
        )
        const reviewed = book.paragraphs.flatMap((p, n) => (p.reviewed ? [{ position: n + 1, text: p.reviewed.text ?? p.draft, done: p.reviewed.done }] : []))
        await tx.query(
          `INSERT INTO paragraph_edit (paragraph_id, reviewer_id, text_en, is_done)
           SELECT p.id, $2, t.txt, t.done
           FROM unnest($3::int[], $4::text[], $5::boolean[]) AS t(pos, txt, done)
           JOIN paragraph p ON p.book_id = $1 AND p.position = t.pos`,
          [bookId, userId, reviewed.map((r) => r.position), reviewed.map((r) => r.text), reviewed.map((r) => r.done)],
        )
      }
    })
  }

  async findSessionUser(tokenHash: string): Promise<string | null> {
    const r = await this.db.query<{ user_id: string }>('SELECT user_id FROM demo_session WHERE token_hash = $1 AND expires_at > now()', [tokenHash])
    return r.rows[0]?.user_id ?? null
  }

  async countBooks(ownerId: string): Promise<number> {
    const r = await this.db.query<{ n: number }>('SELECT count(*)::int AS n FROM book WHERE owner_id = $1', [ownerId])
    return r.rows[0]!.n
  }

  /** Removes a batch of expired demo accounts with everything they own. */
  async deleteExpired(batch = 50): Promise<number> {
    return this.db.transaction(async (tx) => {
      const r = await tx.query<{ user_id: string }>(
        'SELECT user_id FROM demo_session WHERE expires_at <= now() ORDER BY expires_at LIMIT $1 FOR UPDATE SKIP LOCKED',
        [batch],
      )
      const ids = r.rows.map((x) => x.user_id)
      if (ids.length === 0) return 0
      await tx.query('DELETE FROM source_file WHERE key IN (SELECT source_file_key FROM book WHERE owner_id = ANY($1))', [ids])
      await tx.query('DELETE FROM book WHERE owner_id = ANY($1)', [ids])
      await tx.query('DELETE FROM app_user WHERE id = ANY($1) AND is_demo', [ids])
      return ids.length
    })
  }
}
