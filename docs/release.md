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
| `ANTHROPIC_API_KEY` | No | Lets visitors translate their own text. Without it only the sample can be translated |
| `TRANSLATION_MODEL` | No | Default `claude-haiku-5-5` |
| `DEMO_SESSIONS_PER_DAY`, `DEMO_PARAGRAPHS_PER_DAY` | No | Defaults 500 and 1000, across all visitors |
| `DEMO_BOOKS_PER_SESSION`, `DEMO_SESSION_HOURS` | No | Defaults 8 and 24 |

`NODE_ENV` and `APP_MODE` are set in [`backend/Dockerfile`](../backend/Dockerfile). If you add an API key, also set a spending limit in the Anthropic Console: the daily paragraph limit caps volume, not dollars.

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
| "The demo has reached its limit for today" | Raise the limit, or wait until tomorrow (UTC on Neon) |

## Known limits

- No accounts: work disappears after 24 hours, so download it.
- `.txt` or pasted text only, 40 paragraphs per book in the hosted demo.
- One reviewer per book. The database supports several; there is no screen for it.
- Draft quality has not been checked by a qualified translator.
