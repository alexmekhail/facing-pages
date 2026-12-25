# Agent Instructions

Facing Pages, an Arabic → English translation review app: a React client (repo root, `src/`) and a TypeScript backend (`backend/`). One reviewer per book today; the schema is built so more reviewers can be added later.

## Read first

- Product and design: [`docs/architecture/proposal.md`](docs/architecture/proposal.md) (schema, routes R1–R7).
- Why things are the way they are: [`docs/decisions.md`](docs/decisions.md). Don't silently reverse a decision there; propose a change instead.
- Plan and status: [`docs/course/work-plan.md`](docs/course/work-plan.md).

## Commands

```bash
# frontend (repo root)
npm install && npm run dev          # http://localhost:5173
npm run build                       # type-check + build

# backend
cd backend && npm install
export DATABASE_URL=postgres://postgres@localhost:5432/translation_review
npm run dev                         # http://127.0.0.1:3000/api/v1 (creates its tables)
TEST_DATABASE_URL=postgres://postgres@localhost:5432/translation_review_test npm run check   # type-check + tests
```

`TEST_DATABASE_URL` must point at a disposable database: tests drop and recreate its schema.

Before every commit, from the repo root:

```bash
npm run verify       # frontend build + backend type-check + all backend tests (needs TEST_DATABASE_URL)
npm run e2e          # also required if you touched src/, e2e/ or an API route (needs DATABASE_URL)
```

`npm test` alone is not enough: it missed 5 of 8 seeded defects that these two commands catch ([Week 10](docs/ai-workflow-sop.md)).

## Rules

- Don't query inside a loop on a read path. `queryBudget.test.ts` must pass ([Week 9](docs/incidents/week-09-query-count.md)).
- Keep boundaries: HTTP (`backend/src/http`) → services (`backend/src/services`) → ports (`storage`, `blob`, `providers`). No SQL or business rules in routes; no HTTP types in services.
- Every query that reads or writes a book's content joins `book_assignment` for the caller. Unassigned → 404 (never reveal that the book exists). Assigned but not the owner, on an owner-only action (rename, delete) → 403 (D10).
- Reading paragraphs always uses `ORDER BY position`.
- Never overwrite `paragraph.machine_en` from a reviewer action; reviewer text goes in `paragraph_edit`.
- Saves are compare-and-set on `version`; don't add a write path that skips it.
- Schema changes go in a new `backend/src/storage/migrations/NNN_*.sql`; never edit an applied migration.
- Don't promise visitors anything the server can't do: the app reads `GET /api/v1/demo` to know if a real engine is connected.
- Dev tokens must never work in hosted mode (`APP_MODE=demo`), and demo limits must be checked before any paid translation.
- When a check fails, fix the code or record why the expectation changed. Don't weaken a test to make it pass.
- Every commit adds an entry to the changelog at the end of `README.md`.
