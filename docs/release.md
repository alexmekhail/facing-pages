# Release, Runbook and Demo

**Deployment status: not deployed.** Everything here runs locally and in CI. There is no hosted URL. Sign-in is simulated with dev tokens, so the backend refuses to start with `NODE_ENV=production`, and it must not be put on the public internet until real sign-in exists.

## Course criteria for the final package

| Week 12 criterion | Status | Evidence |
| --- | --- | --- |
| Reproducible setup, architecture, API contract, migrations | Met | [README](../README.md), [contract](../backend/README.md#api-contract-as-implemented), below |
| Working demonstration, honest deployment status | Partial | Demo below runs locally; nothing is hosted and no recording exists |
| Success and failure paths backed by checks | Met | `npm run verify`, `npm run e2e` |
| Before/after case study | Met | [Interrupted translations](case-study-interrupted-translations.md) |
| AI responsibilities and human review | **Partial** | AI's part is recorded; Alex's own review notes are still to be written |
| Limitations, operation, cleanup, narrative, practice plan | Partial | Below; the narrative is a draft for Alex to confirm |

**Earlier gaps still open:** Azure connection and cloud telemetry (Week 8, no access), and the peer interview rounds ([Week 11](interview/README.md)).

## Run it

Needs Node 18.18+ and PostgreSQL. Full setup is in [`backend/README.md`](../backend/README.md#setup-and-run).

```bash
npm ci && npm --prefix backend ci
export DATABASE_URL=postgres://postgres@localhost:5432/translation_review
export TEST_DATABASE_URL=postgres://postgres@localhost:5432/translation_review_test   # disposable
npm --prefix backend run db:migrate && npm --prefix backend run db:seed
npm --prefix backend run dev      # terminal 1
npm run dev                       # terminal 2, then open http://localhost:5173/#/live
```

**Migrations** are the numbered files in `backend/src/storage/migrations/`, each applied once and also run at startup. Add a new file for a change; never edit an applied one. There are no down-migrations, so back up with `pg_dump` first.

## Demo (about 4 minutes)

1. **Success:** upload `backend/test/fixtures/merchant.txt`. Five Arabic paragraphs appear beside rough English. Correct one, save, reload: the correction is there and the diff shows the change.
2. **Failure, conflicting edits:** open the same book in two tabs and save in both. The second is refused and keeps its text instead of overwriting.
3. **Failure, permission:** `curl -H 'Authorization: Bearer dev-sam' http://127.0.0.1:3000/api/v1/books` returns no books, because Sam isn't assigned to any.
4. **Failure, bad input:** upload a `.docx`. It is rejected with a reason and nothing is created.

Say out loud that translation and sign-in are simulated.

## When something is wrong

| Symptom | Check | Action |
| --- | --- | --- |
| Backend won't start | `DATABASE_URL` set? PostgreSQL running? | Fix and restart |
| Every request is 401 | Were users seeded? | `npm --prefix backend run db:seed` |
| Book stays in `translating` | Logs for a storage error | Restart; it resumes at startup (D11) |
| Book is `failed` | — | **Retry failed** in the app |
| A request returned 500 | Match the page's request id to `reqId` in the server log | — |
| Opening a book is slow | `npx tsx scripts/measure-read.ts` in `backend/` | Queries should stay at 2 |

**Cleanup:** stop both processes, drop both databases, delete `backend/.data/`. No cloud resources were created.

## Known limitations

- Simulated sign-in, translation engine and file storage (D1, D3, D4). Translation quality has never been assessed.
- Only `.txt` uploads (D2). One backend process (D11). No admin role.
- The original wireframe screens still use mock data; only `#/live` uses the backend.
- `docker-compose.yml` has still not been run: no Docker daemon was available here.

## Who did what

AI (Claude) drafted the documents and wrote most of the code and tests, ran the checks, and carried out Weeks 9, 10 and 12 in one session on 2026-12-25, after the course ended. Alex set the product direction, chose TypeScript, and raised the crowdsourcing requirement that changed the data model. `wordDiff`, `StatusBadge` and `ProgressBar` are reused from the wireframe.

**Alex's review:** *To complete.* What you read, ran, changed or disagreed with.

## Project narrative (draft for Alex to confirm or rewrite)

> I built a tool for reviewing Arabic-to-English translations, using AI coding agents. The decision I'd point to is storing each reviewer's correction separately instead of one final text per paragraph, because the goal is crowdsourced review. Saves carry a version number, so two open tabs can't silently overwrite each other, and there's a test for that. It runs locally; translation and sign-in are simulated.

## Next-step practice plan

1. Explain the save path from memory, then check it against `reviewStore.ts`.
2. Do both interview rounds with a peer.
3. Remove the version check in `saveEdit`, predict which tests fail, then run them.
4. Replace one simulated part. Real sign-in comes first, because hosting depends on it.
