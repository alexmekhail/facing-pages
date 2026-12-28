# Translation Review Backend

TypeScript + Fastify API over PostgreSQL for the reviewer MVP. Implements routes R1 and R3–R7 from the [Week 6 proposal](../docs/architecture/proposal.md), plus owner-only rename (R8) and delete (R9) added in Week 8. R2 runs inside R1 ([D7](../docs/decisions.md#d7-r2-folded-into-r1)).

## Boundary status

| Boundary | Status | Notes |
| --- | --- | --- |
| HTTP routes (`src/http/app.ts`) | **Real** | Fastify; tested in-process (`inject`) and over a real socket (`scripts/smoke.sh`) |
| Services (`src/services`) | **Real** | Book, draft, review |
| Storage (`src/storage`) | **Real** | PostgreSQL 16 via `pg`; tested against a real server |
| Original-file storage (`src/blob`) | **Real** | PostgreSQL when hosted ([D13](../docs/decisions.md#d13-hosted-mode)), local disk in development |
| Translation provider (`src/providers`) | **Real with a key; tests use a stub, checked by hand on the live site** | Claude ([D14](../docs/decisions.md#d14-claude-as-the-translation-engine)); prepared sample drafts without a key |
| PDF page reading (`src/providers/claudePageTranscriber.ts`) | **Real with a key; tests use a stub** | Off without a key ([D15](../docs/decisions.md#d15-claude-reads-pdf-pages)) |
| Identity (`src/auth`, `src/demo`) | **Real, temporary** | Private 24-hour sessions ([D12](../docs/decisions.md#d12-private-demo-sessions)). Dev tokens `dev-alex`, `dev-sam` work only outside hosted mode |
| Input parsing (`src/ingest`) | **Partial** | Books are made from UTF-8 `.txt` only; `.docx`/`.pdf` → 415 ([D2](../docs/decisions.md#d2-only-utf-8-txt-is-parsed-into-a-book)). PDF pages are turned into text first, through `/pdf-pages` |
| Restart recovery for translation runs | **Real** | Resumed at startup ([D11](../docs/decisions.md#d11-interrupted-runs-resume-at-startup)) |

## Prerequisites

- Node 20+ (tested on Node 22)
- PostgreSQL 13+ (tested on 16). Either a local install, or `docker compose up -d db` from the repo root after setting `POSTGRES_PASSWORD` (in your shell or a git-ignored root `.env`) (the compose file was written but **not run** in the environment where this was built: no Docker daemon there).

## Setup and run

```bash
cd backend
npm install
cp .env.example .env            # then edit if your Postgres differs
export $(grep -v '^#' .env | xargs)
npm run db:migrate              # applies src/storage/migrations/*.sql once each
npm run db:seed                 # creates the dev users for dev-alex / dev-sam
npm run dev                     # http://127.0.0.1:3000/api/v1
```

Try it:

```bash
curl -H 'Authorization: Bearer dev-alex' -F file=@test/fixtures/merchant.txt http://127.0.0.1:3000/api/v1/books
curl -H 'Authorization: Bearer dev-alex' http://127.0.0.1:3000/api/v1/books
./scripts/smoke.sh              # full scripted check against the running server
```

A paragraph containing `[fail-once]` fails its first (fake) translation, so you can try retry: upload `test/fixtures/merchant-fail-once.txt`.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | (required) | PostgreSQL connection string |
| `PORT`, `HOST` | `3000`, `127.0.0.1` | Listen address |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed browser origins (the Vite dev server) |
| `BLOB_DIR` | `.data/blobs` | Where original uploads are written |
| `MAX_UPLOAD_BYTES` | `2097152` | Upload cap (413 above) |
| `MAX_PARAGRAPHS` | `1500` | Placeholder for the unresolved page limit ([D5](../docs/decisions.md#d5-paragraph-limit-instead-of-page-limit)) |
| `TRANSCRIPTION_MODEL` | `claude-sonnet-5-6` | Reads PDF pages; used only with `ANTHROPIC_API_KEY` |
| `PDF_MAX_PAGES` | `10` | Pages a reader may choose at a time (applied by the app; each page is its own request). The hosted demo never offers more than `DEMO_PDF_PAGES_PER_DAY` |
| `PDF_MAX_PAGE_BYTES` | `4000000` | Size cap of one page (413 above). Separate from `MAX_UPLOAD_BYTES` |
| `DEMO_PDF_PAGES_PER_DAY` | `5` | PDF pages a day across all demo visitors; `0` turns reading off for them |
| `DEV_TOKENS` | `{"dev-alex":"alex@example.test","dev-sam":"sam@example.test"}` | Simulated identity map |
| `FAKE_FAIL_ONCE_MARKER` | `[fail-once]` | Fake-provider failure trigger |
| `LOG_LEVEL` | `info` | Request logs include a `reqId`, also returned as `x-request-id` |

`NODE_ENV=production` needs `APP_MODE=demo`, which turns off dev tokens, lowers the limits and stores originals in PostgreSQL. Demo and translation variables are listed in [Deploying and demoing](../docs/release.md).

## API contract (as implemented)

All under `/api/v1`. All except `/health` and `/demo` need `Authorization: Bearer <token>`. Errors are `{ "error": { "code", "message", ... } }`.

| Route | Method + path | Success | Failure cases |
| --- | --- | --- | --- |
| Demo info | `GET /demo` | 200 `{real_engine, max_paragraphs, max_upload_bytes, pdf: {max_pages, max_page_bytes} \| null}`, no token needed. `pdf` is null without an API key | |
| Demo session | `POST /demo/sessions` | 201 `{token, expires_at}`, no token needed | 429 `demo_busy` |
| Health | `GET /health` | 200 `{status:"ok"}` | Startup check only; proves nothing about the workflow |
| R1 create | `POST /books` (multipart: `file`, optional `title`) | 201 `{id,title,pipeline_status,page_count,paragraph_count,created_at}`; translation starts in the background | 400 no file; 413 `file_too_large`; 415 `unsupported_type` / `format_not_implemented` / non-multipart; 422 `empty` / `no_arabic_text` / `invalid_encoding` / `over_limit` |
| Read a PDF page | `POST /pdf-pages` (body: a one-page PDF, `Content-Type: application/pdf`) | 200 `{paragraphs, footnotes, starts_mid_paragraph, ends_mid_paragraph}`; empty lists when the page has no Arabic. Nothing is stored | 413 `page_too_large`; 415 `not_a_pdf`; 422 `pdf_password` / `pdf_damaged` / `too_many_pages`; 429 `pdf_daily_limit`; 502 `page_incomplete` / `page_refused` / `engine_failed`; 503 `engine_busy` / `pdf_unavailable`; 504 `engine_slow` |
| R3 list | `GET /books` | 200 `{books:[{id,title,created_at,pipeline_status,completed_at,is_owner,paragraph_count,translated_count,done_count}]}`, newest first | Only books assigned to the caller |
| R4 read | `GET /books/:bookId` | 200 `{id,title,pipeline_status,completed_at,is_owner,created_at,paragraphs:[{id,position,source_ar,machine_en,translation_status,my_edit|null}]}`, `ORDER BY position` | 400 `invalid_id`; 404 not found or unassigned |
| R5 retry | `POST /books/:bookId/translations/retry` | 202 `{retried_count}` | 404; 409 `nothing_to_retry` unless the book is `failed` |
| R6 save | `PATCH /books/:bookId/paragraphs/:paragraphId/edits/me` body `{base_version, text_en?, is_done?}` | 200 `{text_en,is_done,version,updated_at}` | 400 validation; 404 paragraph not in this book or unassigned; 409 `not_translated`; 409 `version_conflict` with `current` |
| R7 complete | `PATCH /books/:bookId/assignments/me` body `{completed}` | 200 `{completed_at}` | 400; 404 |
| R8 rename | `PATCH /books/:bookId` body `{title}` (1–200 chars after trimming) | 200 `{id,title}` | 400 validation; 403 assigned but not the owner; 404 unassigned or unknown |
| R9 delete | `DELETE /books/:bookId` | 204, no body. Paragraphs, all reviewers' edits and assignments are removed (`ON DELETE CASCADE`), then the original file | 400 `invalid_id` (incl. empty id); 403 not the owner; 404 unassigned, unknown, or already deleted |

`PATCH` is partial: send only what changed. Rename and delete are owner-only ([D10](../docs/decisions.md#d10-delete-and-rename-are-owner-only-week-8)). If removing the original file fails after a delete, the delete still stands and the leftover key is logged. A book deleted while its drafts are running is handled: the run finishes without recreating anything. `base_version: 0` means "I have no edit yet"; a mismatch returns the stored edit so the client can reconcile.

## Tests

```bash
export TEST_DATABASE_URL=postgres://postgres@localhost:5432/translation_review_test   # disposable!
npm run check            # type-check (src + tests), then every test
npm test                 # tests only
npm run test:unit        # no database needed
npm run test:component   # real PostgreSQL
npm run test:coverage
```

| Suite | Uses | Establishes | Does not establish |
| --- | --- | --- | --- |
| `test/unit` | Fakes only | Parsing, validation, draft orchestration, auth parsing | Anything about SQL or HTTP |
| `test/component/store` | Real PostgreSQL | Constraints, explicit ordering, rollback, access joins, per-reviewer rows | Service rules |
| `test/component/services` | Real PostgreSQL, memory blobs, fake provider | Save/re-read, conflicts, 404 rules, retry keeps edits, no orphaned blobs | Real object storage or engine |
| `test/component/http` | Fastify inject + real PostgreSQL | Status codes, bodies, multipart parsing, auth | Network, CORS in a browser |
| `test/component/crudJourney` | Fastify inject + real PostgreSQL | Create → read → update → read → delete with row and blob checks; 403/404 access; delete during translation | Network, browser |
| `test/component/recovery` | Fastify inject + real PostgreSQL, fake provider | Interrupted books finish at startup; corrections kept; ready/failed books untouched | A real mid-write crash; several instances |
| `test/component/queryBudget` | Real PostgreSQL, counted statements | Reads don't issue more SQL as data grows | Absolute speed |
| `scripts/smoke.sh` | Running server over a socket | The same CRUD journey end to end over real HTTP, including the file on disk | Browser behavior |
| `test/component/demo` | Hosted mode, real PostgreSQL | Visitors can't reach each other's books; expiry and cleanup; limits under parallel requests; no dev tokens | The hosting platform |
| `test/unit/claudeProvider` | Local stub of the API | Request shape, incomplete replies, busy and slow engine | The real API; translation quality |
| `test/unit/claudePageTranscriber` | Local stub of the API | Request shape, copying rules sent, cut-off, refused, busy and slow replies | How accurately Claude reads Arabic |
| `test/component/pdfPages` | Hosted mode, real PostgreSQL, stub transcriber | Bad files refused before any paid call; daily limit under parallel requests; separate size limits; nothing stored | The real API |
| `../e2e/pdf.spec.ts` (Playwright) | Browser, PostgreSQL, stub Claude | PDF to checked text to translated book; retry of one page; each error; joining across pages | Real scans; the real API |
| `../e2e/app.spec.ts` (Playwright) | Browser, production build, PostgreSQL | The whole app: upload to download, autosave under slow saves, two tabs, separate visitors, failures, phone width | The hosting platform |

To judge accuracy on real pages, `npm run compare-pdf -- ../private-samples/book.pdf 1-3` calls the **real, paid API** (needs `ANTHROPIC_API_KEY`; up to 5 pages) and writes `private-samples/comparison/index.html`, which shows each page beside its Arabic and the cost.

Fixtures are synthetic: invented Arabic sentences from the wireframe's mock data with deliberately rough English. They are not reviewed by a qualified translator, so they say nothing about translation quality.
