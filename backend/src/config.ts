import type { DemoLimits } from './demo/demoService.js'

export interface PdfLimits {
  /** Pages a reader may choose at a time. Each page is its own request. */
  maxPages: number
  /** Size cap of one page. Vercel's documented request limit is 4.5 MB, so stay under it. */
  maxPageBytes: number
}

export interface Config {
  port: number
  host: string
  databaseUrl: string
  blobDir: string
  corsOrigins: string[]
  /** Upload size cap in bytes (413 above this). */
  maxUploadBytes: number
  /** Stand-in for the unresolved "30 pages" limit; see docs/decisions.md D5. */
  maxParagraphs: number
  /** Simulated identity: token → email. Disabled when NODE_ENV=production. */
  devTokens: Record<string, string>
  /** Fake provider: paragraphs containing this marker fail their first translation attempt. */
  fakeFailOnceMarker: string
  /** Hosted demo: no dev tokens, originals in PostgreSQL, drafts finished before each response (D12, D13). */
  hosted: boolean
  anthropicApiKey: string | null
  anthropicBaseUrl: string
  translationModel: string
  /** Reads PDF pages (D15). Only used with an API key. */
  transcriptionModel: string
  pdf: PdfLimits
  demo: DemoLimits
}

const DEFAULT_DEV_TOKENS = { 'dev-alex': 'alex@example.test', 'dev-sam': 'sam@example.test' }

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL
  if (!databaseUrl) throw new Error('DATABASE_URL is required (see backend/README.md).')
  const hosted = env.APP_MODE === 'demo'
  if (env.NODE_ENV === 'production' && !hosted) {
    throw new Error('There are no real user accounts yet. Set APP_MODE=demo to host the demo; it uses private temporary sessions.')
  }
  return {
    port: Number(env.PORT ?? 3000),
    host: env.HOST ?? (hosted ? '0.0.0.0' : '127.0.0.1'),
    databaseUrl,
    blobDir: env.BLOB_DIR ?? '.data/blobs',
    corsOrigins: (env.CORS_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173').split(','),
    maxUploadBytes: Number(env.MAX_UPLOAD_BYTES ?? (hosted ? 64 * 1024 : 2 * 1024 * 1024)),
    maxParagraphs: Number(env.MAX_PARAGRAPHS ?? (hosted ? 40 : 1500)),
    devTokens: env.DEV_TOKENS ? (JSON.parse(env.DEV_TOKENS) as Record<string, string>) : DEFAULT_DEV_TOKENS,
    fakeFailOnceMarker: env.FAKE_FAIL_ONCE_MARKER ?? '[fail-once]',
    hosted,
    anthropicApiKey: env.ANTHROPIC_API_KEY || null,
    anthropicBaseUrl: env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com',
    translationModel: env.TRANSLATION_MODEL ?? 'claude-haiku-5-5',
    transcriptionModel: env.TRANSCRIPTION_MODEL ?? 'claude-sonnet-5-6',
    pdf: {
      maxPages: Number(env.PDF_MAX_PAGES ?? 10),
      maxPageBytes: Number(env.PDF_MAX_PAGE_BYTES ?? 4_000_000),
    },
    demo: {
      sessionHours: Number(env.DEMO_SESSION_HOURS ?? 24),
      sessionsPerDay: Number(env.DEMO_SESSIONS_PER_DAY ?? 500),
      paragraphsPerDay: Number(env.DEMO_PARAGRAPHS_PER_DAY ?? 1000),
      booksPerSession: Number(env.DEMO_BOOKS_PER_SESSION ?? 8),
      pdfPagesPerDay: Number(env.DEMO_PDF_PAGES_PER_DAY ?? 5),
    },
  }
}
