# Deploying and Demoing

Live at **https://facing-pages.vercel.app** (Vercel).

## Deploy to Vercel and Neon

[`vercel.json`](../vercel.json) puts the frontend and the API container on one domain.

1. Create a PostgreSQL database on Neon and copy its **pooled** connection string.
2. Import the repository in Vercel. **Root Directory must be the repository root,** not `backend`. With `backend`, Vercel ignores `vercel.json` and fails with "No entrypoint found which imports fastify".
3. Set the environment variables below, then deploy. Tables are created at first start.
4. Open the site, choose **Open the demo**, and translate the sample. With an API key, also translate a text of your own.

| Variable | Needed | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon pooled connection string |
| `ANTHROPIC_API_KEY` | No | Lets visitors translate their own text and read PDFs. Without it only the sample can be translated |
| `TRANSLATION_MODEL` | No | Default `claude-haiku-5-5` |
| `DEMO_SESSIONS_PER_DAY`, `DEMO_PARAGRAPHS_PER_DAY` | No | Defaults 500 and 1000, across all visitors |
| `TRANSCRIPTION_MODEL` | No | Reads PDF pages. Default `claude-sonnet-5-6`; Haiku is about 20 times cheaper but made more mistakes ([D15](decisions.md#d15-claude-reads-pdf-pages)) |
| `DEMO_PDF_PAGES_PER_DAY` | No | Default 5, across all visitors: about $2.35 a month if used up every day. `0` hides the PDF option |
| `PDF_MAX_PAGES`, `PDF_MAX_PAGE_BYTES` | No | Defaults 10 pages at a time (never more than the daily limit) and 4 MB a page. Keep the size under Vercel's 4.5 MB request limit |
| `DEMO_BOOKS_PER_SESSION`, `DEMO_SESSION_HOURS` | No | Defaults 8 and 24 |

`NODE_ENV` and `APP_MODE` are set in [`backend/Dockerfile`](../backend/Dockerfile). If you add an API key, also set a spending limit in the Anthropic Console: the daily limits cap volume, not dollars. On a budget of about $5 a month, also lower `DEMO_PARAGRAPHS_PER_DAY` to about 300: at the default 1000, translation alone could cost roughly $9 a month if used up every day (an estimate).

Only the project's main domain is public by default. Generated addresses ending in the team name ask visitors to log in to Vercel.

**Checked on the live site (2026-12-25):** opening a demo, translating the sample, saving a correction and reading it back after a reload, the two-tab conflict, and refusal without a session. With the API key set, six new paragraphs (dialogue, a proverb, an idiom, numbers, and one written as an instruction to the translator) all came back translated. Separate visitors and phone width are covered by the browser tests, which run against the same production build.

## Three-minute demo

1. **Welcome page.** Edit the sentence. The corrections update as you type.
2. **The Merchant and His Sons.** Already partly reviewed. Fix paragraph 3, then press Ctrl/⌘ + Enter to mark it reviewed and jump to the next.
3. **Two tabs.** Open the same book twice and edit the same paragraph in both. The second tab is told and offers both versions.
4. **Your books.** Translate *The Old Well*, or paste your own Arabic text.
5. **Download** the Arabic and English version.

## When something is wrong

| Symptom | Do |
| --- | --- |
| "The server can't be reached" | Check the API's logs and `DATABASE_URL`; `/api/v1/health` should answer |
| Some paragraphs couldn't be translated | Choose **Translate them again**. If it repeats, check the API key and its limits |
| "Claude is busy" or "took too long" on a PDF page | Choose **Read page … again**. If it repeats, check the API key, its limits and the API's logs |
| "The demo has read as many PDF pages as it can today" | Raise `DEMO_PDF_PAGES_PER_DAY`, or wait until tomorrow (UTC on Neon) |
| "The demo has reached its limit for today" | Raise the limit, or wait until tomorrow (UTC on Neon) |

## Known limits

- No accounts: work disappears after 24 hours, so download it.
- `.txt`, pasted text or PDF pages (5 a day across all visitors); 40 paragraphs and 64 KB of text per book in the hosted demo. No `.docx`.
- PDF text is a machine copy: words can be wrong or missing, so check it against the page. A paragraph that runs from one selection of pages into the next has to be joined by hand.
- PDF reading has not been checked on the live site. Vercel documents a 4.5 MB request limit for functions; whether it applies to container services was not confirmed, so pages are kept under it.
- One reviewer per book. The database supports several; there is no screen for it.
- Draft quality has not been checked by a qualified translator.
