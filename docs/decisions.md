# Decision Record

Consequential design decisions, newest last. Each says what was decided, why, and what would change it. Agents: read this before changing a boundary (see [`AGENTS.md`](../AGENTS.md)).

| ID | Decision | Status |
| --- | --- | --- |
| D0 | PostgreSQL + object storage; per-reviewer `paragraph_edit` | Accepted (Week 6) |
| D1 | Simulated dev-token identity | Local development only; the hosted demo uses D12 |
| D2 | Only UTF-8 `.txt` is parsed into a book | PDFs become text first (D15); `.docx` still open |
| D3 | Originals on local disk behind `BlobStore` | Local development only; the hosted demo uses D13 |
| D4 | Fake translation provider behind `TranslationProvider` | Used without an API key; Claude with one (D14) |
| D5 | Paragraph count stands in for the page limit | Temporary |
| D6 | In-process, non-durable translation runs | Temporary; restart gap closed by D11 |
| D7 | R2 is a service step inside R1's transaction, not an HTTP route | Accepted (Week 7) |
| D8 | TypeScript + Fastify for the backend | Accepted (Week 7) |
| D9 | No token cache in the authenticator | Accepted (Week 7) |
| D10 | Owner-only delete and rename; 403 for assigned non-owners | Accepted (Week 8) |
| D11 | Interrupted translation runs resume at startup | Accepted |
| D12 | Private 24-hour demo sessions instead of accounts | Accepted |
| D13 | Hosted mode: finish drafts before replying, keep originals in PostgreSQL | Accepted |
| D14 | Claude as the translation engine, optional | Accepted |
| D15 | Claude reads PDF pages into text that a person checks | Accepted |

## D0. PostgreSQL, object storage, per-reviewer edits (Week 6)

See [`architecture/proposal.md`](architecture/proposal.md). Source and machine text live on `paragraph`; each reviewer's correction lives in their own `paragraph_edit` row, so multiple reviewers (the crowdsourcing direction) is an additive change. Alex raised the crowdsourcing requirement; it changed the first draft.

## D1. Simulated identity

`Authorization: Bearer dev-alex` maps to a seeded user by email (`backend/src/auth/devAuth.ts`). It is not secure, and `loadConfig` refuses to start when `NODE_ENV=production`. **Changes when** an auth provider is chosen (open decision in the proposal): replace `DevTokenAuthenticator` with a verifier for that provider. Services only see a `Caller`, so nothing else changes.

## D2. Only UTF-8 .txt is parsed into a book

The proposal accepts .docx, PDF and .txt. Week 7's brief says not to build a universal parser, so only `.txt` is implemented: paragraphs are separated by blank lines. `.docx` and `.pdf` return `415 format_not_implemented`, not a silent failure. **Changes when** real sample files are available to test a parser against.

**Updated by D15:** PDF pages can now be turned into text, but that text goes into the Arabic box to be checked, not straight into a book. So a `.pdf` sent to `POST /books` is still refused, and a book is still made only from UTF-8 text.

## D3. Originals on local disk

The proposal puts originals in object storage. `FsBlobStore` writes under `BLOB_DIR` for development; `MemoryBlobStore` is used in tests. Both implement `BlobStore` (`put`, `delete`). **Changes when** a host is chosen: add an S3-compatible adapter.

## D4. Fake translation provider

The engine is undecided, and so is whether the texts may be sent to a third party. `FakeTranslationProvider` returns fixture drafts or `[draft] <source>`. It fails a paragraph once when it contains `[fail-once]`, so retry can be exercised. **Changes when** the engine and the data-sharing question are settled. **Not proven:** anything about real engine latency, errors, or quality.

## D5. Paragraph limit instead of page limit

"30 pages" has no agreed unit. `MAX_PARAGRAPHS` (default 1500) and `MAX_UPLOAD_BYTES` (default 2 MB) are enforced instead. These numbers are placeholders, not measurements.

## D6. In-process translation runs

Uploads start translation through `BackgroundTasks` in the same process. A crash or restart mid-run leaves the book in `translating` with some paragraphs still `pending`; there is no recovery job. Acceptable for a single-process dev MVP. **Changes when** the app is deployed with more than one instance or restarts matter: add a durable job table or queue.

## D7. R2 folded into R1

The proposal defined R2 (`POST /books/{id}/paragraphs`) as an internal route called by the upload pipeline. Implemented instead as part of the same database transaction that creates the book (`PgReviewStore.createBook`). Reason: two separate calls could leave a book with no paragraphs if the second failed, and an internal-only HTTP route would need service-to-service auth that doesn't exist yet. Observable behavior is the same: paragraphs exist, in order, as soon as R1 returns.

## D8. TypeScript + Fastify

Alex chose TypeScript, so frontend and backend share one language and the wireframe can become the client. The classroom reference uses C#/.NET; the boundaries (book, review, and draft services; storage and provider ports) follow the same shape. Fastify 4 and Vitest 2 are pinned because they still support Node 18, matching the wireframe's pinned toolchain.

## D9. No token cache

The first version cached token → user id. The HTTP component tests found that the cache kept pointing at user rows that had been deleted and re-created. Removed; the lookup is one indexed query per request.

## D10. Delete and rename are owner-only (Week 8)

Delete removes the book for everyone, including other reviewers' edits, so only the uploader (`book.owner_id`) may delete or rename. An assigned reviewer who is not the owner gets `403`: they already know the book exists, so hiding it adds nothing. A user with no assignment still gets `404`. This separates access to one book (assignment) from authority over the book itself (ownership). There is still no admin access to every book.

## D11. Interrupted runs resume at startup

D6 left a book stuck in `translating` if the process stopped mid-run, and the retry route refused it (`409 nothing_to_retry`), so a reviewer had no way out. Now `server.ts` calls `BookService.resumeInterrupted()` before listening: books in `translating` go back to `uploaded`, and every waiting book is run again. Only `pending` paragraphs are translated, so finished drafts and saved corrections are untouched.

With several instances (hosted mode), only books untouched for three minutes are released, so a book another instance is still translating is left alone. **Rejected for now:** a durable job queue, which is new infrastructure for small texts that translate in seconds. **Still open:** a book cut off mid-run waits until the next startup.

## D12. Private demo sessions

Anyone can try the app without signing up. **Open the demo** creates a temporary account with its own copy of the sample books. The browser holds a random token; the database keeps only its hash. Sessions last 24 hours, and expired accounts are deleted when the next visitor arrives. Every existing access rule applies unchanged, because a demo visitor is just another user.

Dev tokens (D1) are refused in hosted mode. Daily limits on sessions and translated paragraphs cap cost and abuse. They are global, so one heavy visitor can use up the day; that was accepted instead of tracking IP addresses. **Rejected:** one shared demo account, where visitors would overwrite each other. **Changes when** people need to keep their work: add real sign-in.

## D13. Hosted mode

The API runs in a container that may pause after each response and loses its disk. So with `APP_MODE=demo` an upload is answered only once its drafts are finished, and originals go into PostgreSQL (`PgBlobStore`). Demo texts are capped at 40 paragraphs and 64 KB to keep that wait short. **Changes when** longer texts are allowed: use a job queue and object storage.

## D14. Claude as the translation engine

With `ANTHROPIC_API_KEY` set, drafts come from the Anthropic API, four paragraphs at a time; a cut-off reply counts as a failure, never as a short draft. Without a key, the app offers only its prepared sample text and says so. The upload form tells visitors their text is sent to Anthropic. The automated tests use a stub; the real API was checked by hand on the live site (2026-12-25, six paragraphs). **Not proven:** draft quality has not been assessed by a qualified translator.

## D15. Claude reads PDF pages

Many Arabic texts exist only as PDFs, some of them scans. The text layer inside a PDF is often scrambled for Arabic, and scans have none, so pages are read by Claude's PDF support instead of a text-extraction library. The result goes into the existing Arabic box for a person to correct; nothing is translated until they press Translate. PDFs are not stored.

- **The browser cuts the pages out** and sends each as its own one-page PDF, four at a time. Large files are never uploaded whole, ten scanned pages don't share one request's size limit, progress is real, and one page can be retried alone. The library is `@cantoo/pdf-lib`, a maintained fork: the original `pdf-lib` has had no release since 2021. It loads only when a PDF is chosen.
- **The server trusts none of that.** It checks that the upload is a readable PDF of exactly one page, then counts it against the daily limit, then calls Claude. The limit on pages per selection (`PDF_MAX_PAGES`) is applied in the browser; the daily limit is what caps cost.
- **No partial text.** A cut-off, malformed or refused reply is a failure of that page. The box is filled only when every page was read, unless the reader chooses to go on without a page, which leaves a visible note.
- **No automatic retry,** because each call is paid. A failed page counts against the daily limit for the same reason.
- **Paragraphs are joined across a page break** only when Claude marks both sides as continuing. Main text and footnotes are returned separately, so footnotes don't end up inside a joined paragraph.

**Model.** `TRANSCRIPTION_MODEL` defaults to `claude-sonnet-5-6`. On 2026-12-28 six pages of one printed book (three title pages, three of prose) were read by both Haiku 5.5 and Sonnet 5.6. The book is a clean scan with no Arabic text layer. The prose pages were then checked against the originals. Haiku got several words wrong with no sign of doubt, changed a psalm number (50 to 51), dropped printed diacritics, changed the book's spelling (هى to هي) and missed a paragraph running over a page break. No wrong words were found in Sonnet's copy; its differences were in the spacing around punctuation. The title pages were only compared between models: there Haiku misspelled a title word twice, and Sonnet copied decorative lettering literally.

**Cost.** Measured on the prose pages: Sonnet $0.0155 a page, Haiku $0.0008. The hosted demo allows 5 pages a day, about $2.35 a month if used up every day. A dense page can cost more, up to about $0.085 (a reply is capped at 8,000 tokens), so the spending limit in the Anthropic Console is the real ceiling. The demo never offers more pages at a time than the daily limit.

**Rejected:** text extraction or OCR libraries (scrambled Arabic, poor on scans); one PDF with all chosen pages per request (size limit, no progress, all-or-nothing retries).

**Not proven:** accuracy beyond that one book, including poor scans, footnotes and fully vowelled text. The automated tests use a stub. Claude also receives the PDF's own text layer along with the page image and is told to go by the image; whether a scrambled layer still misleads it needs checking on real pages. **Known gap:** a paragraph that runs from one selection into the next (page 10 to page 11) is not joined. **Changes when** texts longer than a few pages are common: use a background job.
