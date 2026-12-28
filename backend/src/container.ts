import type { FastifyInstance } from 'fastify'
import type { Config } from './config.js'
import { createDb, type Db } from './storage/db.js'
import { PgReviewStore } from './storage/reviewStore.js'
import { FsBlobStore, PgBlobStore, type BlobStore } from './blob/blobStore.js'
import { FakeTranslationProvider, type TranslationProvider } from './providers/translationProvider.js'
import { BackgroundTasks } from './services/background.js'
import { DraftService } from './services/draftService.js'
import { BookService } from './services/bookService.js'
import { PageService } from './services/pageService.js'
import { ReviewService } from './services/reviewService.js'
import { DevTokenAuthenticator, SessionAuthenticator } from './auth/devAuth.js'
import { buildApp } from './http/app.js'
import { FIXTURE_DICTIONARY } from './demo/fixtureDictionary.js'
import { ClaudeTranslationProvider } from './providers/claudeProvider.js'
import { ClaudePageTranscriber } from './providers/claudePageTranscriber.js'
import type { PageTranscriber } from './providers/pageTranscriber.js'
import { PgDemoStore } from './demo/demoStore.js'
import { DemoService } from './demo/demoService.js'
import { SAMPLE_UPLOAD } from './demo/samples.js'

export interface Container {
  app: FastifyInstance
  db: Db
  store: PgReviewStore
  background: BackgroundTasks
  books: BookService
  provider: TranslationProvider
  blobs: BlobStore
}

/** Wires real PostgreSQL + the chosen adapters. Tests pass their own blob store / provider. */
export async function createContainer(
  config: Config,
  overrides: {
    blobs?: BlobStore
    provider?: TranslationProvider
    transcriber?: PageTranscriber
    logger?: boolean | object
    onBackgroundError?: (err: unknown) => void
  } = {},
): Promise<Container> {
  const db = createDb(config.databaseUrl)
  const store = new PgReviewStore(db)
  const blobs = overrides.blobs ?? (config.hosted ? new PgBlobStore(db) : new FsBlobStore(config.blobDir))
  const known = { ...FIXTURE_DICTIONARY, ...Object.fromEntries(SAMPLE_UPLOAD) }
  const provider =
    overrides.provider ??
    (config.anthropicApiKey
      ? new ClaudeTranslationProvider(config.anthropicApiKey, config.translationModel, known, config.anthropicBaseUrl)
      : new FakeTranslationProvider(known, config.fakeFailOnceMarker))
  const demo = new DemoService(new PgDemoStore(db), config.demo)
  const background = new BackgroundTasks(overrides.onBackgroundError)
  const drafts = new DraftService(store, provider)
  const books = new BookService(store, blobs, background, drafts, {
    maxBytes: config.maxUploadBytes,
    maxParagraphs: config.maxParagraphs,
  }, {
    awaitDrafts: config.hosted,
    beforeCreate: (caller, paragraphs) => demo.assertCanCreate(caller, paragraphs),
  })
  const transcriber =
    overrides.transcriber ??
    (config.anthropicApiKey ? new ClaudePageTranscriber(config.anthropicApiKey, config.transcriptionModel, config.anthropicBaseUrl) : null)
  const pages = new PageService(transcriber, (caller) => demo.assertCanReadPage(caller), overrides.onBackgroundError)
  const reviews = new ReviewService(store)
  const auth = new SessionAuthenticator(
    demo,
    config.hosted ? null : new DevTokenAuthenticator(config.devTokens, (email) => store.findUserIdByEmail(email)),
  )
  // Don't offer visitors more pages at a time than they could read in a day.
  const maxPdfPages = config.hosted ? Math.min(config.pdf.maxPages, config.demo.pdfPagesPerDay) : config.pdf.maxPages
  const app = await buildApp({
    books,
    pages,
    reviews,
    auth,
    demo,
    demoInfo: {
      real_engine: provider instanceof ClaudeTranslationProvider,
      max_paragraphs: config.maxParagraphs,
      max_upload_bytes: config.maxUploadBytes,
      pdf: transcriber && maxPdfPages > 0 ? { max_pages: maxPdfPages, max_page_bytes: config.pdf.maxPageBytes } : null,
    },
    corsOrigins: config.corsOrigins,
    maxUploadBytes: config.maxUploadBytes,
    maxPdfPageBytes: config.pdf.maxPageBytes,
    logger: overrides.logger,
  })
  app.addHook('onClose', async () => {
    await background.drain()
    await db.close()
  })
  return { app, db, store, background, books, provider, blobs }
}
