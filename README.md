# Facing Pages

[![CI](https://github.com/alexmekhail/facing-pages/actions/workflows/ci.yml/badge.svg)](https://github.com/alexmekhail/facing-pages/actions/workflows/ci.yml)

**[Try the live demo](https://facing-pages.vercel.app)** (no account needed)

Review Arabic to English translations beside their source. Start from Arabic text or a PDF, even a scan, get an English draft from Claude, and correct it paragraph by paragraph, with every change to the draft marked.

![Review screen: English on the left page, Arabic on the right, corrections marked](docs/images/review.png)

## What it does

- **Private demo, no account.** Each visitor gets their own copy of the sample books for 24 hours.
- **Facing pages.** Arabic and English side by side; stacked on a phone.
- **Autosave that doesn't lose work.** Typing during a slow save is kept. If the same paragraph changes in another tab, you choose which version wins.
- **Fast review.** <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Enter</kbd> marks a paragraph reviewed and moves to the next.
- **PDFs, scans included.** Choose a PDF and a page range, and Claude copies the Arabic into the text box for you to check before anything is translated. Paragraphs that run over a page break are joined, and a page that fails can be read again on its own.
- **Drafts by Claude.** Paste Arabic or upload a `.txt` file, and the Claude API drafts the English. Failed paragraphs can be retried on their own.
- **Downloads** as English only, or Arabic and English.

<img src="docs/images/pdf.png" width="420" alt="Adding a book from a PDF: pages 1 to 3 have been read, and the Arabic is in the text box to be checked">

**Limits of the live demo:** 5 PDF pages a day, shared by all visitors, and 40 paragraphs per book. PDF pages and pasted text are sent to Anthropic's Claude, so don't use anything private. The PDF itself is not stored. Claude's copy can contain mistakes, so check it against the page.

## How it is built

```mermaid
flowchart LR
  UI["React + TypeScript"] -->|"/api/v1"| API["Fastify API"]
  API --> S["Services: books, PDF pages, drafts, reviews, demo"]
  S --> DB[("PostgreSQL")]
  S -->|"drafts, PDF pages"| C["Claude API"]
```

Points worth a look:

- Each reviewer's correction is its own row, with a version number checked on every save, so nothing is silently overwritten: [`reviewStore.ts`](backend/src/storage/reviewStore.ts), [`useParagraph.ts`](src/useParagraph.ts)
- The browser cuts a PDF into single pages, so each can be read, counted against the daily limit and retried alone; a cut-off reply is an error, never partial text: [`pdf.ts`](src/pdf.ts), [`pageService.ts`](backend/src/services/pageService.ts)
- The model that reads PDFs was chosen by checking its output against real scanned pages: [decision D15](docs/decisions.md#d15-claude-reads-pdf-pages)
- Access is checked in the same query that reads the data, and someone else's book looks like it doesn't exist
- Tests run against a real PostgreSQL database, and the browser tests run against the production build

## Run it

Needs Node 20+ and PostgreSQL.

```bash
npm ci && npm --prefix backend ci
export DATABASE_URL=postgres://postgres@localhost:5432/facing_pages   # an empty database; tables are created at startup
npm run dev:api        # terminal 1
npm run dev            # terminal 2: http://localhost:5173
```

Set `ANTHROPIC_API_KEY` to translate your own text and read PDFs; without it, only the sample text can be translated. To host it, see [Deploying and demoing](docs/release.md).

## Test it

```bash
export TEST_DATABASE_URL=postgres://postgres@localhost:5432/facing_pages_test   # wiped by the tests
npm run verify             # frontend build, type check, backend tests
E2E_HOSTED=1 npm run e2e   # browser tests on the production build (first: npx playwright install chromium)
```

The tests never call the paid API: Claude is replaced by a local stub. To judge how well real pages are read, this command does call it (up to 5 pages, about $0.02 each) and puts the Arabic beside each page:

```bash
npm --prefix backend run compare-pdf -- ../private-samples/book.pdf 1-3   # needs ANTHROPIC_API_KEY
```

## More

[Deploying and demoing](docs/release.md), [API](backend/README.md), [design decisions](docs/decisions.md), [original architecture proposal](docs/architecture/proposal.md), [a bug fixed: interrupted translations](docs/case-study-interrupted-translations.md), [a slow query caught](docs/incidents/week-09-query-count.md), [how AI agents were used and checked](docs/ai-workflow-sop.md), [course records](docs/course/README.md).

Built with AI coding agents during the Career Advancement Program (CAP) 2.0. The sample texts are invented.

## Changelog

Every commit adds an entry here, newest first.

### 2026-12-28: Bring the README up to date with PDF support
- Introduction, design notes and test instructions cover PDFs; added a screenshot and the live demo's limits

### 2026-12-28: Read PDFs with Sonnet, 5 pages a day
- Claude Sonnet 5.6 now reads PDF pages: on six real pages Haiku 5.5 got more words wrong and missed a paragraph join (D15)
- The hosted demo allows 5 PDF pages a day across all visitors, down from 30, and never offers more than that at a time

### 2026-12-28: Check PDF reading against real pages
- `npm --prefix backend run compare-pdf` reads up to 5 pages with the real, paid API and puts the Arabic beside each page, with the actual cost. Results stay in the git-ignored `private-samples/`

### 2026-12-28: Read PDFs, scans included
- Choose a PDF and up to 10 pages; Claude copies the Arabic into the text box to be checked before translating (D15, D2 updated). Pages are cut out in the browser, sent four at a time, and not stored
- Failed or cut-off pages are named and can be read again alone; paragraphs are joined across page breaks; text already in the box is replaced only on request
- New route `POST /api/v1/pdf-pages` with its own size limit, and a daily page limit across demo visitors (migration `003_pdf_pages.sql`)
- The paragraph count is shown beside the text box, with what to do when the text is too long for one book
- Browser tests run against a local stand-in for Claude, and always start their own API server so a real key is never used

### 2026-12-28: Keep private sample PDFs out of the repository
- `private-samples/` is git-ignored

### 2026-12-25: Tidy the file structure
- Work plan, prompt logs and evidence moved to `docs/course/`, with a short index; links updated
- Sample sentences moved to `backend/src/demo/`; removed an unused screenshot and corrected an outdated comment about the translation engine

### 2026-12-25: README cleanup
- Removed the last mention of the old demo address

### 2026-12-25: Claude translation is live
- The live demo now translates visitors' own Arabic text through the Claude API; docs updated and the live check recorded

### 2026-12-25: Rename the repository to facing-pages
- Links in the app and docs point to the new address; the old one redirects
- Demo moved to https://facing-pages.vercel.app; the old address redirects

### 2026-12-25: Fix a flaky browser test
- The ended-session test reloaded the page while the message could already be showing, so it sometimes failed in CI; it now loads the page once

### 2026-12-25: Live demo
- Deployed on Vercel; README links to the demo and shows the CI status
- Deployment guide: corrected Root Directory step, and what was checked on the live site

### 2026-12-25: Complete demo app
- New interface on the real backend: welcome page, library, facing-page review with autosave, marked changes, keyboard review, downloads. The mock wireframe is gone ([browse the original](https://github.com/alexmekhail/facing-pages/tree/079ac85))
- Private 24-hour demo sessions, daily limits and cleanup (D12)
- Hosted mode, API Dockerfile and `vercel.json` (D13); optional Claude translation (D14)
- Fixes: a dropped idle database connection no longer stops the server; instances starting together no longer race on migrations; Fastify 5
- Removed the interview kit and other course leftovers

### 2026-12-25: Weeks 9–12
- Week 9: controlled query-count incident on an isolated branch, report, and `queryBudget.test.ts` (94 backend tests total)
- Week 10: measured comparison of two check commands, `docs/ai-workflow-sop.md`; `AGENTS.md` now requires `npm run verify`
- Week 12: release/runbook/demo, case study, README overview and diagram
- Browser tests write screenshots to `test-results/` unless `SAVE_EVIDENCE=1`

### 2026-12-25: Resume interrupted translations; CI
- Fix: a book whose translation was cut off by a restart stayed in `translating` forever and could not be retried. The backend now resumes it at startup (D11); 3 component tests
- `npm run verify` at the root: frontend build + backend type check + all backend tests
- `.github/workflows/ci.yml`: runs `verify` and the browser tests on pull requests and `main`
- Stop tracking `test-results/`

### 2026-11-05: Remove hardcoded database password
- `docker-compose.yml` reads `POSTGRES_PASSWORD` from the environment or a git-ignored `.env` instead of a literal (flagged by GitGuardian; it was only a local default, but no password belongs in the repo)
- `backend/.env.example` uses a `CHANGE_ME` placeholder

### 2026-11-05: Week 8 CRUD journey and live frontend
- Backend: owner-only rename (`PATCH /books/:id`) and delete (`DELETE /books/:id`, cascades, removes the original file); a book deleted mid-translation no longer crashes the run
- Tests: CRUD journey component test checking rows and blobs at every step (89 backend tests total); `backend/scripts/smoke.sh` now covers the whole journey over real HTTP
- Frontend: `#/live` and `#/live/:id` screens wired to the real API, with backend address, request log, loading/empty/error states, save conflicts handled without losing text
- `e2e/live.spec.ts`: Playwright run against the real backend; screenshots in `docs/course/evidence/week-08/`
- `docs/course/prompt-logs/week-08.md`; decisions D10 (owner-only delete/rename) and work plan updated; Azure connection blocked (no access)

### 2026-11-05: Fix type errors in backend tests
- Three `rows[0]` possibly-undefined errors in `backend/test/component/store.test.ts` (Vitest does not type-check)
- `npm run check` in `backend/` runs the type check and tests together

### 2026-11-05: Week 7 reviewer backend
- `backend/`: TypeScript + Fastify API on PostgreSQL implementing routes R1, R3–R7 (create from .txt upload, list, read in order, retry drafts, save correction with version check, mark done)
- Simulated boundaries, labeled as such: dev-token identity, fake translation provider, local-disk original storage
- 79 unit and component tests (component tests run against real PostgreSQL), plus `backend/scripts/smoke.sh` for a running server
- `AGENTS.md`, `docs/decisions.md`, `docs/course/work-plan.md`, `docs/course/prompt-logs/week-07.md`, `docker-compose.yml` for local Postgres

### 2026-11-05: Week 6 architecture proposal
- `docs/architecture/proposal.md`: PostgreSQL vs. Firestore comparison, full schema, data-flow and ER sketches, book/paragraph API routes, one traced operation, revision log
- `docs/course/prompt-logs/week-06.md`: evidence log for the design work

### 2026-10-22: Initial commit
- Clickable wireframe with all six screen areas: sign in, document list, upload, translating, review, and empty/error states
- Mock data covering every document status
- Dev panel for previewing the empty list, autosave failure, and upload errors
- Responsive review screen, checked at 375px and desktop widths
