# Case Study: a restart could strand a book forever

**Before.** Uploading starts translation inside the server process. If the process stopped partway, the book stayed in `translating`. The reviewer couldn't review it, and retry refused because it only accepts failed books. The gap had been written down since Week 7 (D6) but not what it did to a reviewer.

**Reproduced** on a running server: upload a five-paragraph book, stop the server, set the database to the state a crash after paragraph 3 leaves, start it again.

| After restart | Before the fix | After the fix |
| --- | --- | --- |
| Status | `translating`, 3 of 5 | `ready`, 5 of 5 |
| Retry | `409 nothing_to_retry` | Not needed |
| Server log | Nothing | `resumed: 1` |

Outputs: [before](course/evidence/week-12/recovery-before.txt), [after](course/evidence/week-12/recovery-after.txt).

**Change.** At startup, before accepting requests, the backend releases books left in `translating` and runs every waiting book again. Only missing paragraphs are translated.

**Why not a job queue?** It is the right design for several servers, but it adds infrastructure to a single-process MVP. With several instances, one starting up must not take over a book another is still translating, so hosted mode only picks up books untouched for three minutes ([D11](decisions.md#d11-interrupted-runs-resume-at-startup)).

**Proof** ([tests](../backend/test/component/recovery.test.ts), real PostgreSQL): a half-translated book finishes with exactly two provider calls and the saved correction intact; a book that was never started gets started; ready and failed books are left alone.

**Limit.** The crash is simulated by writing its database state, not by killing the process mid-write. The provider is a fake, so real engine timeouts are untested.
