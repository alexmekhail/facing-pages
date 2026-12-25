import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import type { Db } from './db.js'
import { createDb } from './db.js'

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations')

/**
 * Applies each migrations/*.sql file once, in name order, recording it in schema_migration.
 * One transaction under a lock, so instances starting together don't apply the same file twice.
 */
export async function migrate(db: Db): Promise<string[]> {
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort()
  return db.transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock(727001)')
    await tx.query(`CREATE TABLE IF NOT EXISTS schema_migration (
      name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`)
    const applied = new Set((await tx.query<{ name: string }>('SELECT name FROM schema_migration')).rows.map((r) => r.name))
    const ran: string[] = []
    for (const file of files) {
      if (applied.has(file)) continue
      await tx.query(await readFile(path.join(MIGRATIONS_DIR, file), 'utf8'))
      await tx.query('INSERT INTO schema_migration (name) VALUES ($1)', [file])
      ran.push(file)
    }
    return ran
  })
}

// CLI: npm run db:migrate
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is required')
  const db = createDb(url)
  migrate(db)
    .then((ran) => console.log(ran.length ? `Applied: ${ran.join(', ')}` : 'Schema is up to date.'))
    .finally(() => db.close())
}
