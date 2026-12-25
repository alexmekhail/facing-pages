import type { FastifyInstance } from 'fastify'
import type { Config } from './config.js'
import { createDb, type Db } from './storage/db.js'
import { PgReviewStore } from './storage/reviewStore.js'
import { FsBlobStore, PgBlobStore, type BlobStore } from './blob/blobStore.js'
import { FakeTranslationProvider, type TranslationProvider } from './providers/translationProvider.js'
import { BackgroundTasks } from './services/background.js'
import { DraftService } from './services/draftService.js'
import { BookService } from './services/bookService.js'
import { ReviewService } from './services/reviewService.js'
import { DevTokenAuthenticator, SessionAuthenticator } from './auth/devAuth.js'
import { buildApp } from './http/app.js'
import { FIXTURE_DICTIONARY } from './demo/fixtureDictionary.js'
import { ClaudeTranslationProvider } from './providers/claudeProvider.js'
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
  const reviews = new ReviewService(store)
  const auth = new SessionAuthenticator(
    demo,
    config.hosted ? null : new DevTokenAuthenticator(config.devTokens, (email) => store.findUserIdByEmail(email)),
  )
  const app = await buildApp({
    books,
    reviews,
    auth,
    demo,
    demoInfo: { real_engine: provider instanceof ClaudeTranslationProvider, max_paragraphs: config.maxParagraphs },
    corsOrigins: config.corsOrigins,
    maxUploadBytes: config.maxUploadBytes,
    logger: overrides.logger,
  })
  app.addHook('onClose', async () => {
    await background.drain()
    await db.close()
  })
  return { app, db, store, background, books, provider, blobs }
}
