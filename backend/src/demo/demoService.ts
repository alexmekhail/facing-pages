import { createHash, randomBytes } from 'node:crypto'
import { AppError } from '../domain/errors.js'
import type { Caller } from '../domain/types.js'
import type { PgDemoStore } from './demoStore.js'
import { SAMPLE_BOOKS } from './samples.js'

export interface DemoLimits {
  sessionHours: number
  sessionsPerDay: number
  paragraphsPerDay: number
  booksPerSession: number
  pdfPagesPerDay: number
}

const PREFIX = 'demo_'
const hash = (token: string) => createHash('sha256').update(token).digest('hex')

/** Private, temporary accounts so anyone can try the app without signing up (docs/decisions.md D12). */
export class DemoService {
  constructor(
    private readonly store: PgDemoStore,
    private readonly limits: DemoLimits,
    private readonly onCleanupError: (err: unknown) => void = (err) => console.error('demo cleanup failed', err),
  ) {}

  async start(): Promise<{ token: string; expires_at: string }> {
    await this.store.deleteExpired().catch(this.onCleanupError)
    if (!(await this.store.consume('sessions', 1, this.limits.sessionsPerDay))) {
      throw new AppError(429, 'demo_busy', 'The demo has reached its limit for today. Try again tomorrow.')
    }
    const token = PREFIX + randomBytes(32).toString('base64url')
    const expires = new Date(Date.now() + this.limits.sessionHours * 3_600_000)
    await this.store.createSession(hash(token), expires, SAMPLE_BOOKS)
    return { token, expires_at: expires.toISOString() }
  }

  isDemoToken(token: string): boolean {
    return token.startsWith(PREFIX)
  }

  async resolve(token: string): Promise<Caller | null> {
    const userId = await this.store.findSessionUser(hash(token))
    return userId ? { userId, demo: true } : null
  }

  /** Called before a demo visitor's PDF page is sent to Claude. A page that then fails still counts: it may have cost money. */
  async assertCanReadPage(caller: Caller): Promise<void> {
    if (!caller.demo) return
    if (!(await this.store.consume('pdf_pages', 1, this.limits.pdfPagesPerDay))) {
      throw new AppError(429, 'pdf_daily_limit', 'The demo has read as many PDF pages as it can today. Try again tomorrow, or paste the Arabic text.')
    }
  }

  /** Called before a demo account stores a new book. */
  async assertCanCreate(caller: Caller, paragraphs: number): Promise<void> {
    if (!caller.demo) return
    if ((await this.store.countBooks(caller.userId)) >= this.limits.booksPerSession) {
      throw new AppError(429, 'demo_book_limit', `A demo holds up to ${this.limits.booksPerSession} books. Delete one to add another.`)
    }
    if (!(await this.store.consume('paragraphs', paragraphs, this.limits.paragraphsPerDay))) {
      throw new AppError(429, 'demo_busy', 'The demo has translated as much as it can today. The sample books still work.')
    }
  }
}
